"use client";

/**
 * 「获取图标」子模块（R1 / R3 / R4 / R5 / R6 的 UI 部分）
 *
 * - 新建 / 编辑书签表单的 url 输入框下方使用，三个弹窗共用；
 * - 点击「获取图标」：解析 url（补协议、去 www.），失败则按钮置灰并提示，
 *   零网络请求；成功则串行探测（lib/favicon.ts）并展示候选九宫格；
 * - 候选按 w 从大到小排序、按 url 去重；每格 ≥84×84px，中性浅底保证
 *   深浅色模式下图标可见；点击选中 → 边框主色 + 右上角打勾 + 回填表单 icon；
 * - 全部源失败 → 本地 SVG 字母兜底图标放九宫格第一位（来源 fallback）+ 轻提示；
 * - localStorage 缓存 7 天，命中不发请求；再次点击按钮 = 强制刷新绕过缓存；
 * - 所有异步回调都做过期判空（cancelled 标记），组件卸载后不 setState。
 */

import { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";
import { Loader2, Check, RotateCw, Eraser } from "lucide-react";
import {
  parseDomain,
  collectCandidates,
  createFallbackIcon,
  readCache,
  writeCache,
  type FaviconCandidate,
} from "@/lib/favicon";

export interface FaviconPickerHandle {
  /** 供 url 输入框回车触发，等同点击按钮 */
  fetch: () => void;
}

interface FaviconPickerProps {
  /** 表单里的 url 原文（未处理） */
  url: string;
  /** 当前表单 icon 值，用于选中态回显 */
  currentIcon?: string;
  /** 选中候选时回填表单 icon 字段（不自动提交表单） */
  onPick: (iconUrl: string) => void;
}

const FALLBACK_HINT = "未获取到原站图标，已生成本地字母图标";

const SOURCE_LABEL: Record<string, string> = {
  im: "favicon.im",
  google: "google",
  ddg: "ddg",
  kit: "faviconkit",
  clearbit: "clearbit",
  site: "site",
  api: "api",
  fallback: "fallback",
};

export const FaviconPicker = forwardRef<FaviconPickerHandle, FaviconPickerProps>(
  function FaviconPicker({ url, currentIcon, onPick }, ref) {
    const [domain, setDomain] = useState<string | null>(null);
    const [invalid, setInvalid] = useState(false);
    const [loading, setLoading] = useState(false);
    const [candidates, setCandidates] = useState<FaviconCandidate[]>([]);
    const [fromCache, setFromCache] = useState(false);
    const [hint, setHint] = useState("");
    const [selected, setSelected] = useState<string>("");
    // 只保留「最新一轮探测」，旧轮回调直接丢弃（组件卸载 / 重新探测）
    const seqRef = useRef(0);

    // url 变化：实时解析，失败置灰按钮，不发起任何请求
    useEffect(() => {
      const parsed = parseDomain(url);
      setDomain(parsed);
      setInvalid(!!url.trim() && !parsed);
    }, [url]);

    // 表单 icon 变化（用户手填 / 其他途径回填）时同步选中态回显
    useEffect(() => {
      setSelected(currentIcon || "");
    }, [currentIcon]);

    const runProbe = useCallback(
      async (targetDomain: string, forceRefresh: boolean) => {
        // 强制刷新：清空旧候选绕过缓存重探（R3 / R6）
        setCandidates([]);
        setHint("");
        setFromCache(false);
        setLoading(true);
        const seq = ++seqRef.current;

        try {
          if (!forceRefresh) {
            const cached = readCache(targetDomain);
            if (cached && cached.length) {
              if (seqRef.current !== seq) return;
              setCandidates(cached);
              setSelected((prevSelected) => prevSelected || cached[0].url);
              setFromCache(true);
              setLoading(false);
              return;
            }
          }

          const found = await collectCandidates(targetDomain);
          if (seqRef.current !== seq) return; // 已被新一轮取代 / 组件卸载

          let list = found;
          if (!list.length) {
            // R5 兜底：永不失败，本地字母图标放九宫格第一位
            const fallback = createFallbackIcon(targetDomain);
            if (fallback) {
              list = [{ url: fallback, w: 128, h: 128, source: "fallback" }];
              setHint(FALLBACK_HINT);
            } else {
              setHint("未能获取图标，可手动粘贴图标地址");
            }
          } else {
            setHint("");
          }

          setCandidates(list);
          if (list.length) {
            setSelected(list[0].url);
            onPick(list[0].url); // 默认选中第一个候选并回填，用户可改选
            writeCache(targetDomain, list);
          }
        } catch {
          if (seqRef.current !== seq) return;
          // 全部失败路径必须有可见反馈：进入兜底而不是静默
          const fallback = createFallbackIcon(targetDomain);
          if (fallback) {
            setCandidates([{ url: fallback, w: 128, h: 128, source: "fallback" }]);
            setSelected(fallback);
            onPick(fallback);
            setHint(FALLBACK_HINT);
          } else {
            setHint("获取图标失败，请检查网络后重试");
          }
        } finally {
          if (seqRef.current === seq) setLoading(false);
        }
      },
      [onPick]
    );

    const handleFetch = useCallback(() => {
      if (loading) return; // 禁止重复点击
      const target = parseDomain(url);
      if (!target) {
        setInvalid(!!url.trim());
        return;
      }
      // 已存在候选 → 再点一次按钮 = 清空旧候选重新探测（R3）；有缓存时即为强制刷新
      const hasCache = !!readCache(target);
      const force = candidates.length > 0 || hasCache;
      runProbe(target, force);
    }, [loading, url, candidates.length, runProbe]);

    // 回车触发等同点击（弹窗在 url 输入框 onKeyDown 里调用）
    useImperativeHandle(ref, () => ({ fetch: handleFetch }), [handleFetch]);

    const pick = (candidate: FaviconCandidate) => {
      setSelected(candidate.url);
      onPick(candidate.url); // 只回填表单 state，提交仍由用户点击「创建 / 保存」
    };

    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleFetch}
            disabled={loading || invalid || !domain}
            className={`
              inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors
              ${invalid || !domain
                ? "cursor-not-allowed border-border/50 text-muted-foreground/60"
                : "border-border hover:bg-accent hover:text-foreground"
              }
            `}
            title={invalid ? "网址格式不正确" : "按探测顺序自动获取图标候选"}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                获取中…
              </>
            ) : (
              <>
                <RotateCw className="h-4 w-4" />
                {fromCache ? "强制刷新图标" : "获取图标"}
              </>
            )}
          </button>

          {invalid && (
            <span className="text-sm text-red-500">网址格式不正确</span>
          )}

          {/* R4：选中图标 48×48 预览 + 清除图标 */}
          {selected && (
            <div className="flex items-center gap-2">
              <img
                src={selected}
                alt="已选图标预览"
                width={48}
                height={48}
                className="h-12 w-12 rounded-lg border border-border bg-[#f8fafc] object-contain p-1"
                onError={(e) => {
                  e.currentTarget.style.visibility = "hidden";
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setSelected("");
                  onPick("");
                }}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-border px-2.5 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                title="清空表单图标字段"
              >
                <Eraser className="h-4 w-4" />
                清除图标
              </button>
            </div>
          )}
        </div>

        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {fromCache && !loading && (
          <p className="text-xs text-muted-foreground/70">已使用 7 天内缓存结果，点击「强制刷新图标」重新探测</p>
        )}

        {/* R3：候选九宫格（横向 flex-wrap，每格 ≥84×84px） */}
        {candidates.length > 0 && (
          <div className="flex flex-wrap gap-3 pt-1">
            {candidates.map((candidate) => {
              const isSelected = selected === candidate.url;
              return (
                <button
                  key={candidate.url}
                  type="button"
                  onClick={() => pick(candidate)}
                  className={`
                    relative flex min-h-[84px] min-w-[84px] flex-col items-center justify-center gap-1 rounded-lg border-2 p-2 transition-colors
                    ${isSelected ? "border-primary" : "border-border/60 hover:border-border"}
                  `}
                  title={`${SOURCE_LABEL[candidate.source] || candidate.source} · ${candidate.w}×${candidate.h}`}
                >
                  {isSelected && (
                    <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                  {/* 中性浅底：深浅色模式下图标都可见 */}
                  <span className="flex h-14 w-14 items-center justify-center rounded bg-[#f8fafc]">
                    <img
                      src={candidate.url}
                      alt={`候选图标（${SOURCE_LABEL[candidate.source] || candidate.source}）`}
                      width={56}
                      height={56}
                      loading="lazy"
                      className="max-h-full max-w-full object-contain"
                      onError={(e) => {
                        const cell = e.currentTarget.closest("button");
                        if (cell) (cell as HTMLElement).style.display = "none";
                      }}
                    />
                  </span>
                  <span className="text-[11px] leading-none text-muted-foreground">
                    {candidate.w}×{candidate.h}
                  </span>
                  <span className="text-[11px] leading-none text-muted-foreground/70">
                    {SOURCE_LABEL[candidate.source] || candidate.source}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }
);
