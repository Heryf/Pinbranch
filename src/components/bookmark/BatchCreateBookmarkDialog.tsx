"use client";

/**
 * 任务 H2：批量添加书签
 *
 * 与「文件导入」ImportCollectionDialog 并列、互不替代：
 * - 顶部合集/文件夹用与单条弹窗同套 Command+Popover 可搜索直选；
 * - 录入支持「多行粘贴」与「行表单」两种方式，粘贴按
 *   纯 URL / `标题 | URL` / Markdown `[标题](url)` 三种格式解析；
 * - 完全相同的 URL 由服务端自动跳过；URL 相同但元信息不同的条目
 *   进入左右对比清单，用户逐条选「保留 / 跳过」后才二次补写；
 * - 成功后复用 publishUpdate 广播 + 父组件刷新。
 */
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Check, ChevronsUpDown, Folder, Plus, Trash2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUrlInfo } from "@/hooks/use-url-info";
import { publishUpdate } from "@/lib/client/data-sync";
import {
  parseDomain,
  probeImage,
  readCache,
  writeCache,
  createFallbackIcon,
} from "@/lib/favicon";

interface Collection {
  id: string;
  name: string;
}

interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  displayName?: string;
}

interface Item {
  title: string;
  url: string;
  description: string;
  icon: string;
}

interface RowItem extends Item {
  id: string;
}

type RowState = Item;

interface AmbiguousItem {
  index: number;
  existing: { title: string; url: string; description: string | null };
  incoming: { title: string; url: string; description: string | null };
}

interface BatchResult {
  created: number;
  skippedExact: number;
  ambiguous: AmbiguousItem[];
  failed: { index: number; reason: string }[];
}

interface BatchCreateBookmarkDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCollectionId?: string;
  defaultFolderId?: string;
  onSuccess?: () => void;
}

/** 多行粘贴解析：纯 URL / 标题 | URL / Markdown [标题](url) */
function parseLine(line: string): Item | null {
  const s = line.trim();
  if (!s) return null;
  const md = s.match(/^\[([^\]]*)\]\(([^)]+)\)\s*$/);
  if (md) return { title: md[1].trim(), url: md[2].trim(), description: "", icon: "" };
  const pipe = s.indexOf("|");
  if (pipe >= 0) {
    return {
      title: s.slice(0, pipe).trim(),
      url: s.slice(pipe + 1).trim(),
      description: "",
      icon: "",
    };
  }
  return { title: "", url: s, description: "", icon: "" };
}

function parsePaste(text: string): Item[] {
  return text
    .split(/\r?\n/)
    .map(parseLine)
    .filter((x): x is Item => x !== null);
}

/* ==========================================================================
   12-10：批量自动识别（标题 / 描述 / 图标）
   三层节流，把「不增加大量 Vercel 请求量」落实：
   ① 图标走纯前端 new Image() 探测（读 7 天缓存 + 单一第三方源），
      完全不调用本站 /api/favicon，图标识别 0 个 Vercel 服务端请求；
   ② 标题 / 描述只对「标题为空」的行调 /api/url-info，已有标题的行 0 请求；
   ③ 同域名只识别一次（结果共享），并发 2，单批最多 15 个不同域名。
   任何环节失败都回退「域名标题 + 字母 SVG 图标」，绝不阻塞提交。
   ========================================================================== */
const ENRICH_DOMAIN_LIMIT = 15;
const ENRICH_CONCURRENCY = 2;
const ENRICH_TIMEOUT_MS = 2500;

interface EnrichedMeta {
  title: string;
  description: string;
  icon: string;
}

/** 图标：命中 localStorage 缓存直接复用；否则单源 new Image()，失败给字母 SVG */
async function pickIcon(domain: string): Promise<string> {
  const cached = readCache(domain);
  const usable = cached?.find((c) => /^https?:\/\//i.test(c.url));
  if (usable) return usable.url;

  const url = `https://favicon.im/${encodeURIComponent(domain)}?larger=true`;
  try {
    const probe = await probeImage(url, ENRICH_TIMEOUT_MS);
    if (probe) {
      writeCache(domain, [{ url, w: probe.w, h: probe.h, source: "im" }]);
      return url;
    }
  } catch {
    // 探测失败继续走兜底
  }
  return createFallbackIcon(domain);
}

/** 元数据：独立 AbortController 硬超时，失败返回 null（不弹提示、不阻塞） */
async function fetchMeta(rawUrl: string): Promise<EnrichedMeta | null> {
  const normalized = /^https?:\/\//i.test(rawUrl.trim())
    ? rawUrl.trim()
    : `https://${rawUrl.trim()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ENRICH_TIMEOUT_MS);
  try {
    const res = await fetch("/api/url-info", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: normalized }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: typeof data?.title === "string" ? data.title : "",
      description: typeof data?.description === "string" ? data.description : "",
      icon: typeof data?.icon === "string" ? data.icon : "",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** 单域名：图标与元数据并行发起，单域名最多等 2.5s */
async function enrichDomain(sample: Item, domain: string): Promise<EnrichedMeta> {
  const [icon, meta] = await Promise.all([
    pickIcon(domain),
    sample.title.trim() ? Promise.resolve(null) : fetchMeta(sample.url),
  ]);
  // 服务端返回的图标也做协议白名单，只接受 http(s) 与图片 data URI，
  // 避免 javascript: / 非图片 data: 之类被写进书签图标字段
  const rawIcon = meta?.icon || icon;
  const safeIcon = /^(https?:\/\/|data:image\/)/i.test(rawIcon) ? rawIcon : icon;
  return {
    title: meta?.title || sample.title || domain,
    description: meta?.description || sample.description || "",
    icon: safeIcon,
  };
}

/** 同域名去重 + 并发 2 + 单批 15 域名；超出部分只给域名兜底，不再发请求 */
async function enrichItems(
  items: Item[],
  onProgress?: (done: number, total: number) => void
): Promise<Item[]> {
  const sampleByDomain = new Map<string, Item>();
  for (const it of items) {
    const domain = parseDomain(it.url);
    if (domain && !sampleByDomain.has(domain)) sampleByDomain.set(domain, it);
  }

  const domains = Array.from(sampleByDomain.keys()).slice(0, ENRICH_DOMAIN_LIMIT);
  const results = new Map<string, EnrichedMeta>();
  let cursor = 0;
  let done = 0;

  const worker = async () => {
    for (;;) {
      const index = cursor++;
      if (index >= domains.length) return;
      const domain = domains[index];
      const sample = sampleByDomain.get(domain)!;
      try {
        results.set(domain, await enrichDomain(sample, domain));
      } catch {
        results.set(domain, {
          title: sample.title || domain,
          description: sample.description || "",
          icon: createFallbackIcon(domain),
        });
      }
      done += 1;
      onProgress?.(done, domains.length);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(ENRICH_CONCURRENCY, domains.length) }, () => worker())
  );

  return items.map((it) => {
    const domain = parseDomain(it.url);
    // 非法 URL 原样交给服务端校验；合法但超出上限的给域名兜底，不空标题 / 空图标
    if (!domain) return it;
    const hit = results.get(domain) ?? {
      title: domain,
      description: "",
      icon: createFallbackIcon(domain),
    };
    return {
      ...it,
      title: it.title || hit.title,
      description: it.description || hit.description,
      icon: it.icon || hit.icon,
    };
  });
}

/** 单行表单：内部复用 use-url-info 钩子回填标题/描述/图标 */
function BatchRow({
  row,
  onChange,
  onRemove,
}: {
  row: RowItem;
  onChange: (next: RowItem) => void;
  onRemove: () => void;
}) {
  const [state, setState] = useState<RowState>({
    title: row.title,
    url: row.url,
    description: row.description,
    icon: row.icon,
  });
  const { fetching, fetchInfo } = useUrlInfo<RowState>(setState);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const idRef = useRef(row.id);

  // 只依赖内部 state：父组件回写 rows 不会触发本 effect，避免循环
  useEffect(() => {
    onChangeRef.current({
      id: idRef.current,
      title: state.title,
      url: state.url,
      description: state.description,
      icon: state.icon,
    });
  }, [state]);

  const setField = (key: keyof RowState, value: string) =>
    setState((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="rounded-lg border border-border/60 p-3 space-y-2">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 space-y-2">
          <Input
            value={state.url}
            onChange={(e) => setField("url", e.target.value)}
            placeholder="网址（必填），如 https://example.com"
            aria-label="网址"
          />
          <div className="flex gap-2">
            <Input
              value={state.title}
              onChange={(e) => setField("title", e.target.value)}
              placeholder="标题（选填）"
              aria-label="标题"
            />
            <Input
              value={state.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="描述（选填）"
              aria-label="描述"
            />
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={fetching || !state.url.trim()}
            onClick={() => void fetchInfo(state.url.trim())}
          >
            {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : "获取信息"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label="删除此行">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function BatchCreateBookmarkDialog({
  open,
  onOpenChange,
  defaultCollectionId,
  defaultFolderId,
  onSuccess,
}: BatchCreateBookmarkDialogProps) {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [collectionId, setCollectionId] = useState(defaultCollectionId || "");
  const [folderId, setFolderId] = useState(defaultFolderId || "");
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [folderOpen, setFolderOpen] = useState(false);
  const [mode, setMode] = useState<"paste" | "rows">("paste");
  const [pasteText, setPasteText] = useState("");
  const [rows, setRows] = useState<RowItem[]>([
    { id: "row-1", title: "", url: "", description: "", icon: "" },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [phase, setPhase] = useState<"input" | "confirm" | "done">("input");
  const [ambiguous, setAmbiguous] = useState<AmbiguousItem[]>([]);
  const [decisions, setDecisions] = useState<Record<number, "keep" | "skip">>({});
  const [totalCreated, setTotalCreated] = useState(0);
  const [totalSkippedExact, setTotalSkippedExact] = useState(0);
  const [totalUserSkipped, setTotalUserSkipped] = useState(0);
  const [failed, setFailed] = useState<{ index: number; reason: string }[]>([]);
  const [showFailed, setShowFailed] = useState(false);
  // 12-10：自动识别进度（仅本次提交期间有值）
  const [enriching, setEnriching] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<{ done: number; total: number } | null>(null);

  const reset = useCallback(() => {
    setCollectionId(defaultCollectionId || "");
    setFolderId(defaultFolderId || "");
    setMode("paste");
    setPasteText("");
    setRows([{ id: "row-1", title: "", url: "", description: "", icon: "" }]);
    setPhase("input");
    setAmbiguous([]);
    setDecisions({});
    setTotalCreated(0);
    setTotalSkippedExact(0);
    setTotalUserSkipped(0);
    setFailed([]);
    setShowFailed(false);
    setEnriching(false);
    setEnrichProgress(null);
  }, [defaultCollectionId, defaultFolderId]);

  useEffect(() => {
    if (!open) return;
    reset();
    fetch("/api/collections")
      .then((r) => r.json())
      .then((d) => setCollections(Array.isArray(d) ? d : []))
      .catch(() => setCollections([]));
  }, [open, reset]);

  useEffect(() => {
    if (!open || !collectionId) {
      setFolders([]);
      return;
    }
    fetch(`/api/collections/${collectionId}/folders?all=true`)
      .then((r) => r.json())
      .then((data: FolderItem[]) => {
        const map = new Map(data.map((f) => [f.id, f]));
        setFolders(
          data.map((f) => {
            const parts: string[] = [];
            const seen = new Set<string>();
            let cur: FolderItem | undefined = f;
            while (cur && !seen.has(cur.id)) {
              seen.add(cur.id);
              parts.unshift(cur.name);
              cur = cur.parentId ? map.get(cur.parentId) : undefined;
            }
            return { ...f, displayName: parts.join(" / ") };
          })
        );
      })
      .catch(() => setFolders([]));
  }, [open, collectionId]);

  const parsedItems = useMemo(() => parsePaste(pasteText), [pasteText]);
  const currentItems: Item[] = mode === "paste" ? parsedItems : rows;
  const invalidCount = currentItems.filter((it) => !it.url.trim()).length;
  const validItems = currentItems.filter((it) => it.url.trim());

  const post = async (items: Item[], force: boolean): Promise<BatchResult> => {
    const response = await fetch("/api/bookmarks/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        collectionId,
        folderId: folderId || null,
        items: items.map((it) => ({
          title: it.title,
          url: it.url,
          description: it.description,
          icon: it.icon,
        })),
        force,
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "批量添加失败");
    return data as BatchResult;
  };

  const handleSubmit = async () => {
    if (!collectionId) {
      toast.error("请先选择合集");
      return;
    }
    if (validItems.length === 0) {
      toast.error("没有可提交的网址");
      return;
    }
    setSubmitting(true);
    setEnriching(true);
    setEnrichProgress({ done: 0, total: 0 });
    try {
      // 12-10：提交前自动补全标题 / 描述 / 图标，避免入库后只剩空白或仅网址
      const enriched = await enrichItems(validItems, (done, total) =>
        setEnrichProgress({ done, total })
      );
      const result = await post(enriched, false);
      setTotalCreated(result.created);
      setTotalSkippedExact(result.skippedExact);
      setFailed(result.failed);
      if (result.ambiguous.length > 0) {
        setAmbiguous(result.ambiguous);
        setDecisions({});
        setPhase("confirm");
      } else {
        setPhase("done");
        void publishUpdate('content');
        onSuccess?.();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "批量添加失败");
    } finally {
      setEnriching(false);
      setEnrichProgress(null);
      setSubmitting(false);
    }
  };

  const handleConfirm = async () => {
    const keep = ambiguous.filter((_, i) => decisions[i] !== "skip");
    const skipped = ambiguous.length - keep.length;
    setTotalUserSkipped(skipped);
    if (keep.length === 0) {
      setPhase("done");
      void publishUpdate('content');
      onSuccess?.();
      return;
    }
    setSubmitting(true);
    try {
      const result = await post(
        keep.map((a) => ({
          title: a.incoming.title,
          url: a.incoming.url,
          description: a.incoming.description || "",
          icon: "",
        })),
        true
      );
      setTotalCreated((n) => n + result.created);
      setFailed((prev) => [...prev, ...result.failed]);
      setPhase("done");
      void publishUpdate('content');
      onSuccess?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "补写失败");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCollectionName = collections.find((c) => c.id === collectionId)?.name || "";
  const selectedFolderName = folders.find((f) => f.id === folderId)?.displayName || "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(88vh,900px)] w-[min(720px,calc(100vw-32px))] flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>批量添加书签</DialogTitle>
        </DialogHeader>

        {phase === "input" && (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
            {/* 归属：与单条弹窗同套可搜索直选 */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>合集</Label>
                <Popover open={collectionOpen} onOpenChange={setCollectionOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="w-full min-w-0 justify-between">
                      <span className="min-w-0 flex-1 truncate text-left">
                        {selectedCollectionName || "选择合集"}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-full p-0">
                    <Command>
                      <CommandInput placeholder="搜索合集..." />
                      <CommandList>
                        <CommandEmpty>未找到合集</CommandEmpty>
                        <CommandGroup>
                          {collections.map((c) => (
                            <CommandItem
                              key={c.id}
                              value={c.name}
                              onSelect={() => {
                                setCollectionId(c.id);
                                setFolderId("");
                                setCollectionOpen(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", collectionId === c.id ? "opacity-100" : "opacity-0")} />
                              <span className="truncate">{c.name}</span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="space-y-2">
                <Label>文件夹</Label>
                <Popover open={folderOpen} onOpenChange={setFolderOpen}>
                  <PopoverTrigger asChild>
                    <Button variant="outline" role="combobox" className="w-full min-w-0 justify-between">
                      <span className="min-w-0 flex-1 truncate text-left">
                        {selectedFolderName || "根目录"}
                      </span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-full p-0">
                    <Command>
                      <CommandInput placeholder="搜索文件夹名称或路径..." />
                      <CommandList>
                        <CommandEmpty>{collectionId ? "未找到文件夹" : "请先选择合集"}</CommandEmpty>
                        <CommandGroup>
                          {collectionId && (
                            <CommandItem
                              onSelect={() => {
                                setFolderId("");
                                setFolderOpen(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", !folderId ? "opacity-100" : "opacity-0")} />
                              <span>根目录</span>
                            </CommandItem>
                          )}
                          {folders.map((f) => (
                            <CommandItem
                              key={f.id}
                              value={`${f.name} ${f.displayName || f.name}`}
                              onSelect={() => {
                                setFolderId(f.id);
                                setFolderOpen(false);
                              }}
                            >
                              <Check className={cn("mr-2 h-4 w-4", folderId === f.id ? "opacity-100" : "opacity-0")} />
                              <Folder className="mr-2 h-4 w-4 shrink-0" />
                              <span className="min-w-0 flex-1 truncate">{f.displayName}</span>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* 录入方式切换 */}
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant={mode === "paste" ? "default" : "outline"} onClick={() => setMode("paste")}>
                多行粘贴
              </Button>
              <Button type="button" size="sm" variant={mode === "rows" ? "default" : "outline"} onClick={() => setMode("rows")}>
                行表单
              </Button>
              <span className="ml-auto text-xs text-muted-foreground">已解析 {currentItems.length} 条</span>
            </div>

            <p className="text-xs text-muted-foreground">
              提交时自动识别标题 / 描述 / 图标：已有标题的行不发服务端请求，同域名只识别一次，
              单批最多 15 个域名；识别失败会自动回退到域名标题与字母图标。
            </p>

            {mode === "paste" ? (
              <div className="space-y-2">
                <Label>一行一条，支持 纯 URL / 标题 | URL / Markdown [标题](url)</Label>
                <Textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={"https://example.com\n示例站点 | https://example.org\n[标题](https://example.net)"}
                  className="min-h-[160px] font-mono text-sm"
                />
                {parsedItems.length > 0 && (
                  <div className="max-h-[160px] overflow-y-auto rounded-lg border border-border/60">
                    {parsedItems.map((it, i) => (
                      <div key={i} className="flex items-center gap-2 border-b border-border/40 px-3 py-1.5 text-xs last:border-0">
                        <span className="w-6 shrink-0 text-muted-foreground">{i + 1}</span>
                        <span className="min-w-0 flex-1 truncate font-medium">{it.title || "（未填标题）"}</span>
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{it.url}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {rows.map((row) => (
                  <BatchRow
                    key={row.id}
                    row={row}
                    onChange={(next) =>
                      setRows((prev) => prev.map((r) => (r.id === next.id ? next : r)))
                    }
                    onRemove={() => setRows((prev) => prev.filter((r) => r.id !== row.id))}
                  />
                ))}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setRows((prev) => [
                      ...prev,
                      { id: `row-${Date.now()}-${prev.length}`, title: "", url: "", description: "", icon: "" },
                    ])
                  }
                >
                  <Plus className="mr-2 h-4 w-4" />
                  添加一行
                </Button>
              </div>
            )}

            {invalidCount > 0 && (
              <p className="text-sm text-destructive">有 {invalidCount} 条网址为空，已标红项不会提交</p>
            )}
            {enriching && (
              <p className="text-xs text-muted-foreground">
                正在自动识别网站信息与图标…
                {enrichProgress && enrichProgress.total > 0
                  ? ` ${enrichProgress.done}/${enrichProgress.total} 个域名`
                  : ""}
              </p>
            )}
            <div className="sticky bottom-0 flex items-center gap-2 border-t bg-background pt-3">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                取消
              </Button>
              <Button
                type="button"
                className="ml-auto"
                disabled={submitting || validItems.length === 0 || !collectionId}
                onClick={() => void handleSubmit()}
              >
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {enriching ? "自动识别中…" : `提交 ${validItems.length} 条`}
              </Button>
            </div>
          </div>
        )}

        {phase === "confirm" && (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
            <p className="text-sm text-muted-foreground">
              以下 {ambiguous.length} 条网址已在库内，但标题或描述不同。请逐条决定，确认前不会写入。
            </p>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setDecisions({})}>
                全部保留
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDecisions(Object.fromEntries(ambiguous.map((_, i) => [i, "skip" as const])))
                }
              >
                全部跳过
              </Button>
            </div>
            <div className="space-y-2">
              {ambiguous.map((a, i) => (
                <div key={i} className="rounded-lg border border-border/60 p-3 text-xs">
                  <div className="mb-2 truncate font-medium text-foreground">{a.incoming.url}</div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded bg-muted/50 p-2">
                      <div className="mb-1 font-semibold text-muted-foreground">库内已有</div>
                      <div className="truncate">{a.existing.title}</div>
                      <div className="truncate text-muted-foreground">{a.existing.description || "（无描述）"}</div>
                    </div>
                    <div className="rounded bg-primary/5 p-2">
                      <div className="mb-1 font-semibold text-primary">待入库</div>
                      <div className="truncate">{a.incoming.title}</div>
                      <div className="truncate text-muted-foreground">{a.incoming.description || "（无描述）"}</div>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={decisions[i] !== "skip" ? "default" : "outline"}
                      onClick={() => setDecisions((d) => ({ ...d, [i]: "keep" }))}
                    >
                      保留
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={decisions[i] === "skip" ? "default" : "outline"}
                      onClick={() => setDecisions((d) => ({ ...d, [i]: "skip" }))}
                    >
                      跳过
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="sticky bottom-0 flex gap-2 border-t bg-background pt-3">
              <Button type="button" variant="ghost" onClick={() => setPhase("input")}>
                返回修改
              </Button>
              <Button type="button" className="ml-auto" disabled={submitting} onClick={() => void handleConfirm()}>
                {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                确认写入
              </Button>
            </div>
          </div>
        )}

        {phase === "done" && (
          <div className="flex flex-col gap-4">
            <div className="rounded-lg border border-border/60 p-4 text-sm">
              <p className="mb-2 font-semibold">批量添加完成</p>
              <p>成功 {totalCreated} 条 · 自动跳过 {totalSkippedExact} 条（完全相同）· 用户跳过 {totalUserSkipped} 条 · 失败 {failed.length} 条</p>
              {failed.length > 0 && (
                <div className="mt-2">
                  <button type="button" className="text-xs text-primary underline" onClick={() => setShowFailed((v) => !v)}>
                    {showFailed ? "收起" : "展开"}失败原因
                  </button>
                  {showFailed && (
                    <ul className="mt-1 list-inside list-disc text-xs text-muted-foreground">
                      {failed.map((f, i) => (
                        <li key={i}>第 {f.index + 1} 条：{f.reason}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={reset}>
                继续添加
              </Button>
              <Button type="button" className="ml-auto" onClick={() => onOpenChange(false)}>
                关闭
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
