"use client";
import { toast } from "sonner";
import { useUrlInfo } from "@/hooks/use-url-info";
import { FaviconPicker, type FaviconPickerHandle } from "./FaviconPicker";

import { useState, useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";
import { Switch } from "@/components/ui/switch";
import { Check, ChevronsUpDown, Folder } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"

interface Collection {
  id: string;
  name: string;
}

interface Folder {
  id: string;
  name: string;
  parentId: string | null;  // 添加 parentId
  displayName?: string;     // 添加 displayName
}

interface CreateBookmarkDialogGlobalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCollectionId?: string;
  defaultFolderId?: string;
  onSuccess?: (folderId?: string) => void;
}

export default function CreateBookmarkDialogGlobal({
  open,
  onOpenChange,
  defaultCollectionId,
  defaultFolderId,
  onSuccess
}: CreateBookmarkDialogGlobalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");  // 添加错误状态
  const [collections, setCollections] = useState<Collection[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [formData, setFormData] = useState({
    title: "",
    url: "",
    description: "",
    icon: "",
    collectionId: defaultCollectionId || "",
    folderId: defaultFolderId || "none",
    folderName: "", // 新增
    isFeatured: false,
    sortOrder: 0
  });

    const { fetching, hasFetched, hasLoadedInfo, fetchInfo, reset } = useUrlInfo(setFormData);
  // 「获取图标」子模块句柄：url 输入框回车直接触发，等同点击按钮
  const faviconPickerRef = useRef<FaviconPickerHandle>(null);

  // 修改 useEffect，当对话框关闭时重置所有状态
  useEffect(() => {
    if (!open) {
      reset();
      setError("");
      setFormData({
        title: "",
        url: "",
        description: "",
        icon: "",
        collectionId: defaultCollectionId || "",
        folderId: defaultFolderId || "none",
        folderName: "",
        isFeatured: false,
        sortOrder: 0
      });
    }
  }, [open, defaultCollectionId, defaultFolderId, reset]);

  // 初始化时获取集合列表
  useEffect(() => {
    fetchCollections();
  }, []);

  // 当 collectionId 变化时获取文件夹列表
  useEffect(() => {
    if (formData.collectionId) {
      fetchFolders(formData.collectionId);
    }
  }, [formData.collectionId]);

  // 当默认值改变时更新表单
  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      collectionId: defaultCollectionId || "",
      folderId: defaultFolderId || "none"
    }));
  }, [defaultCollectionId, defaultFolderId]);

  // 在 useEffect 中设置默认文件夹名称
  useEffect(() => {
    if (defaultFolderId) {
      const folder = folders.find(f => f.id === defaultFolderId);
      if (folder) {
        setFormData(prev => ({
          ...prev,
          folderName: folder.name
        }));
      }
    }
  }, [defaultFolderId, folders]);

  // 在组件内部，我们将使用 props 中的 open 和 onOpenChange，而不是创建新的状态
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [collectionPopoverOpen, setCollectionPopoverOpen] = useState(false);

  // 抓取只做「立即回填默认值 → 后台静默替换」，失败仅轻提示，不阻塞手填与保存
  const handleGetInfo = async () => {
    if (!formData.url) {
      setError("请输入网址");
      return;
    }
    try {
      const parsed = new URL(formData.url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
    } catch {
      setError("请输入有效的网址，例如 https://example.com");
      return;
    }
    setError("");
    const info = await fetchInfo(formData.url);
    if (info === null) { // undefined = 已取消/被取代的请求，静默不提示
      toast.info("获取超时或失败，已填入域名与默认图标，可手动修改后保存");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");  // 重置错误信息

    try {
      const response = await fetch("/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          folderId: formData.folderId === "none" ? null : formData.folderId
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Create failed");
        return;
      }

      onOpenChange(false);
      onSuccess?.(formData.folderId === "none" ? undefined : formData.folderId);
      
      // 重置表单
      setFormData({
        title: "",
        url: "",
        description: "",
        icon: "",
        collectionId: defaultCollectionId || "",
        folderId: defaultFolderId || "none",
        folderName: "", // 新增
        isFeatured: false,
        sortOrder: 0
      });
    } catch (error) {
      console.error("Create bookmark failed:", error);
      setError("Create bookmark failed, please try again");
    } finally {
      setLoading(false);
    }
  };

  const fetchCollections = async () => {
    try {
      const response = await fetch("/api/collections");
      const data = await response.json();
      setCollections(data);
    } catch (error) {
      console.error("Failed to fetch collections:", error);
    }
  };

  const fetchFolders = async (collectionId: string) => {
    try {
      const response = await fetch(`/api/collections/${collectionId}/folders?all=true`);
      const data = await response.json();
      
      // 指定 Map 的类型
      const folderMap = new Map<string, Folder>(data.map((folder: Folder) => [folder.id, folder]));
      
      // 处理文件夹数据，添加完整路径显示
      const processedFolders = data.map((folder: Folder) => {
        const path: string[] = [];
        let current: Folder | null = folder;
        
        // 递归构建完整路径
        while (current) {
          path.unshift(current.name);
          current = current.parentId ? folderMap.get(current.parentId) || null : null;
        }
        
        return {
          ...folder,
          displayName: path.join(" / ")
        };
      });
      
      setFolders(processedFolders);
    } catch (error) {
      console.error("Failed to fetch folders:", error);
    }
  };

  // 添加 URL 验证函数
  // 如果没有书签集合,显示提示信息
  if (collections.length === 0) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>添加书签</DialogTitle>
          </DialogHeader>
          
          <Alert>
            <AlertDescription>
              请先创建一个书签合集。
              <Link href="/admin/collections" className="ml-2 text-blue-600 hover:underline">
                去创建
              </Link>
            </AlertDescription>
          </Alert>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(560px,calc(100vw-32px))]">
        <DialogHeader className="shrink-0">
          <DialogTitle>新建书签</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          {error && (
            <div className="shrink-0 text-sm text-red-500 p-2 bg-red-50 rounded">
              {error}
            </div>
          )}

          {/* 字段滚动区：唯一滚动上下文，footer 常驻可见 */}
          <div className="flex min-h-0 flex-1 flex-col space-y-4 overflow-y-auto overscroll-contain pr-1">

          <div className="space-y-2">
            <Label>合集</Label>
            {/* D1：普通 Select 改为可搜索 Combobox，复用文件夹下拉同套 Command+Popover */}
            <Popover open={collectionPopoverOpen} onOpenChange={setCollectionPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={collectionPopoverOpen}
                  className="w-full min-w-0 justify-between"
                >
                  <span className="min-w-0 flex-1 truncate text-left">
                    {collections.find(c => c.id === formData.collectionId)?.name || "选择合集"}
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
                      {collections.map((collection) => (
                        <CommandItem
                          key={collection.id}
                          value={collection.name}
                          onSelect={() => {
                            // 切换合集清空已选文件夹，避免错挂
                            setFormData(prev => ({ ...prev, collectionId: collection.id, folderId: "" }));
                            setCollectionPopoverOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              formData.collectionId === collection.id ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <span className="min-w-0 flex-1 truncate">{collection.name}</span>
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
            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-expanded={popoverOpen}
                  className="w-full min-w-0 justify-between"
                >
                  <span className="min-w-0 flex-1 truncate text-left">
                    {folders.find(f => f.id === formData.folderId)?.displayName || "选择文件夹"}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-full p-0">
                <Command>
                  <CommandInput placeholder="搜索文件夹名称或路径..." />
                  <CommandList>
                    {/* D1：未选合集时给出明确提示，不报错、不展示空列表 */}
                    <CommandEmpty>{formData.collectionId ? "未找到文件夹" : "请先选择合集"}</CommandEmpty>
                    <CommandGroup>
                      {formData.collectionId && (
                        <CommandItem
                          onSelect={() => {
                            setFormData(prev => ({ ...prev, folderId: "" }));
                            setPopoverOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              !formData.folderId ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <span>根目录</span>
                        </CommandItem>
                      )}
                      {folders.map((folder) => (
                        <CommandItem
                          key={folder.id}
                          value={`${folder.name} ${folder.displayName || folder.name}`}
                          onSelect={() => {
                            setFormData(prev => ({ ...prev, folderId: folder.id }));
                            setPopoverOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              formData.folderId === folder.id ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <Folder className="mr-2 h-4 w-4 shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{folder.displayName}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>网址</Label>
            <Input
              type="url"
              value={formData.url}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, url: e.target.value }))
              }
              onKeyDown={(e) => {
                // 回车直接触发「获取图标」，等同点击按钮（不提交表单）
                if (e.key === "Enter") {
                  e.preventDefault();
                  faviconPickerRef.current?.fetch();
                }
              }}
              placeholder="https://example.com"
              required
            />
            {/* 获取图标子模块：解析失败按钮置灰并提示，零请求；成功展示候选九宫格 */}
            <FaviconPicker
              ref={faviconPickerRef}
              url={formData.url}
              currentIcon={formData.icon}
              onPick={(iconUrl) =>
                setFormData((prev) => ({ ...prev, icon: iconUrl }))
              }
            />
          </div>

          {/* 仅在获取信息后显示这些字段 */}
          {hasLoadedInfo && (
            <>
              <div className="space-y-2">
                <Label>标题</Label>
                <Input
                  value={formData.title}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, title: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>描述</Label>
                <AutoTextarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, description: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label>图标地址</Label>
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <Input
                      type="url"
                      value={formData.icon}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, icon: e.target.value }))
                      }
                    />
                  </div>
                  {formData.icon && (
                    <div className="flex shrink-0 items-center">
                      <img
                        src={formData.icon}
                        alt="Icon preview"
                        className="w-8 h-8 object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          </div>

                    <div className="flex shrink-0 justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError("");
                onOpenChange(false);
              }}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleGetInfo}
              disabled={fetching}
            >
              {fetching ? "获取中..." : (hasFetched ? "重新获取" : "获取信息")}
            </Button>
            <Button
              type="submit"
              disabled={loading}
              onClick={(e) => {
                e.preventDefault();
                handleSubmit(e);
              }}
            >
              {loading ? "保存中..." : "创建"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
