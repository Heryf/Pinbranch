"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Plus, FolderPlus, ChevronRight, ChevronLeft, Search, ListPlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { BookmarkDataTable } from "@/components/bookmark/BookmarkDataTable";
import { CreateBookmarkDialog } from "@/components/bookmark/CreateBookmarkDialog";
import BatchCreateBookmarkDialog from "@/components/bookmark/BatchCreateBookmarkDialog";
import { CreateFolderDialog } from "@/components/folder/CreateFolderDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import Link from "next/link";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AdminHeader } from "@/components/admin/header";
import { Fragment } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { publishUpdate } from "@/lib/client/data-sync";

interface Collection {
  id: string;
  name: string;
  slug: string;
}

interface Bookmark {
  id: string;
  title: string;
  url: string;
  description?: string;
  icon?: string;
  isFeatured: boolean;
  sortOrder: number;
  viewCount: number;
  collectionId: string;
  folderId?: string;
  folder?: {
    name: string;
  };
  createdAt: string;
  updatedAt: string;
}

interface Folder {
  id: string;
  name: string;
  icon?: string;
  isPublic: boolean;
  sortOrder: number;
  parentId: string | null;  // 添加这一行
  createdAt: string;
  updatedAt: string;
}

export default function BookmarksPage() {
  // 后台记住上次选中的集合（localStorage），刷新后仍停留同一集合
  const LAST_COLLECTION_KEY = "pinbranch_admin_last_collection";
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isBatchDialogOpen, setIsBatchDialogOpen] = useState(false);
  const [isCreateFolderDialogOpen, setIsCreateFolderDialogOpen] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("");
  const [bookmarks, setBookmarks] = useState<{
    currentBookmarks: Bookmark[];
    subfolders: any[];
  }>({
    currentBookmarks: [],
    subfolders: []
  });
  const [loading, setLoading] = useState(true);
  const [sortField, setSortField] = useState<"createdAt" | "updatedAt">("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [currentFolderId, setCurrentFolderId] = useState<string | undefined>();
  const [folderPath, setFolderPath] = useState<Array<{ id: string; name: string; parentId: string | null }>>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [allFolders, setAllFolders] = useState<Folder[]>([]);
  // D2：面包屑旁的文件夹搜索直达
  const [folderSearchQuery, setFolderSearchQuery] = useState("");
  const [folderSearchOpen, setFolderSearchOpen] = useState(false);
  const [isNavigating, setIsNavigating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    fetchCollections();
  }, []);

  const fetchCollections = async () => {
    try {
      const response = await fetch("/api/collections", { cache: 'no-store' });
      const data = await response.json();
      setCollections(data);

      // 默认选中集合三级回退（不再无条件落到 data[0]）：
      // 1) URL ?collection=（需存在于返回列表中，防伪造/已删集合）
      // 2) localStorage 记住的上次选择
      // 3) API 稳定排序（sortOrder asc + createdAt asc）后的第一条
      const urlCollectionId = searchParams.get("collection");
      let targetId: string | undefined;

      if (urlCollectionId && data.some((c: Collection) => c.id === urlCollectionId)) {
        targetId = urlCollectionId;
      } else {
        try {
          const lastId = localStorage.getItem(LAST_COLLECTION_KEY);
          if (lastId && data.some((c: Collection) => c.id === lastId)) {
            targetId = lastId;
          }
        } catch {
          // ignore
        }
      }
      if (!targetId && data.length > 0) {
        targetId = data[0].id;
      }

      if (targetId) {
        setSelectedCollectionId(targetId);
        try {
          localStorage.setItem(LAST_COLLECTION_KEY, targetId);
        } catch {
          // ignore
        }
        // URL 缺参时用 replace 补齐，不产生多余历史记录
        if (searchParams.get("collection") !== targetId) {
          router.replace(`/admin/bookmarks?collection=${targetId}`);
        }
        Promise.all([
          fetchBookmarks(targetId),
          fetchFolders(targetId),
          fetchAllFolders(targetId)
        ]);
      }
    } catch (error) {
      console.error("Get collections failed:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchBookmarks = async (collectionId: string) => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams({
        sortField,
        sortOrder,
        ...(currentFolderId ? { folderId: currentFolderId } : {})
      });
      
      const response = await fetch(
        `/api/admin/collections/${collectionId}/bookmarks?${queryParams}`,
        { cache: 'no-store' }
      );
      const data = await response.json();
      
      // 确保设置正确的数据结构
      setBookmarks({
        currentBookmarks: data.currentBookmarks || [],
        subfolders: data.subfolders || []
      });
    } catch (error) {
      console.error("获取书签失败:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchFolders = async (collectionId: string = selectedCollectionId) => {
    try {
      const response = await fetch(
        `/api/collections/${collectionId}/folders?` +
        (currentFolderId ? `parentId=${currentFolderId}` : ''),
        { cache: 'no-store' }
      );
      const data = await response.json();
      setFolders(data);
    } catch (error) {
      console.error("Get folders failed:", error);
    }
  };

  const fetchAllFolders = async (collectionId: string = selectedCollectionId) => {
    try {
      const response = await fetch(`/api/collections/${collectionId}/folders?all=true`, { cache: 'no-store' });
      const data = await response.json();
      setAllFolders(data);
    } catch (error) {
      console.error("Get all folders failed:", error);
    }
  };

  // D2：文件夹路径映射与搜索结果（复用已有 allFolders，纯前端过滤，不新增请求）
  const folderPathMap = useMemo(
    () => new Map(allFolders.map((f) => [f.id, f])),
    [allFolders]
  );
  const folderPathText = useCallback((id: string) => {
    const parts: string[] = [];
    const seen = new Set<string>();
    let cur: Folder | undefined = folderPathMap.get(id);
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      parts.unshift(cur.name);
      cur = cur.parentId ? folderPathMap.get(cur.parentId) : undefined;
    }
    return parts.join(" / ");
  }, [folderPathMap]);
  const folderSearchResults = useMemo(() => {
    const q = folderSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return allFolders
      .map((f) => ({ ...f, pathText: folderPathText(f.id) }))
      .filter((f) => f.name.toLowerCase().includes(q) || f.pathText.toLowerCase().includes(q))
      .slice(0, 10);
  }, [allFolders, folderSearchQuery, folderPathText]);

  const handleSortChange = async (field: "createdAt" | "updatedAt", order: "asc" | "desc") => {
    setSortField(field);
    setSortOrder(order);
    
    if (selectedCollectionId) {
      await fetchBookmarks(selectedCollectionId);
    }
  };

  // 处理文件夹点击
  const handleFolderClick = async (folderId: string) => {
    try {
      setIsNavigating(true);
      setError(null);

      // 路径、书签、子文件夹三者互不依赖，并行请求以节省往返耗时
      const [pathResponse, bookmarksResponse, foldersResponse] = await Promise.all([
        fetch(
          `/api/collections/${selectedCollectionId}/folders/${folderId}/path`,
          { cache: 'no-store' }
        ),
        fetch(
          `/api/collections/${selectedCollectionId}/bookmarks?` +
          `sortField=${sortField}&sortOrder=${sortOrder}&folderId=${folderId}`,
          { cache: 'no-store' }
        ),
        fetch(
          `/api/collections/${selectedCollectionId}/folders?parentId=${folderId}`,
          { cache: 'no-store' }
        ),
      ]);

      const [pathData, bookmarksData, foldersData] = await Promise.all([
        pathResponse.json(),
        bookmarksResponse.json(),
        foldersResponse.json(),
      ]);

      // 更新状态
      setCurrentFolderId(folderId);
      setFolderPath(pathData);
      setBookmarks(bookmarksData);
      setFolders(foldersData);
    } catch (error) {
      setError("导航到文件夹失败");
      console.error(error);
    } finally {
      setIsNavigating(false);
    }
  };

  // 处理文件夹导航
  const handleFolderBack = async (index: number) => {
    try {
      setIsNavigating(true);
      setError(null);

      let targetFolderId: string | undefined;
      let newPath: Array<{ id: string; name: string; parentId: string | null }>;

      if (index === -1) {
        // 返回根目录
        targetFolderId = undefined;
        newPath = [];
      } else {
        // 回到指定层级
        newPath = folderPath.slice(0, index + 1);
        targetFolderId = newPath[newPath.length - 1]?.id;
      }

      // 更新状态
      setCurrentFolderId(targetFolderId);
      setFolderPath(newPath);

      // 直接使用 targetFolderId 获取内容，而不是依赖于状态
      const [bookmarksResponse, foldersResponse] = await Promise.all([
        fetch(
          `/api/collections/${selectedCollectionId}/bookmarks?` +
          `sortField=${sortField}&sortOrder=${sortOrder}` +
          (targetFolderId ? `&folderId=${targetFolderId}` : ''),
          { cache: 'no-store' }
        ),
        fetch(
          `/api/collections/${selectedCollectionId}/folders?` +
          (targetFolderId ? `parentId=${targetFolderId}` : ''),
          { cache: 'no-store' }
        )
      ]);

      const [bookmarksData, foldersData] = await Promise.all([
        bookmarksResponse.json(),
        foldersResponse.json()
      ]);

      setBookmarks(bookmarksData);
      setFolders(foldersData);
    } catch (error) {
      setError("导航文件夹失败");
      console.error(error);
    } finally {
      setIsNavigating(false);
    }
  };

  const handleBookmarksChange = async () => {
    if (selectedCollectionId) {
      try {
        setLoading(true);
        await Promise.all([
          fetchBookmarks(selectedCollectionId),
          fetchFolders(selectedCollectionId),
          fetchAllFolders(selectedCollectionId)
        ]);
      } catch (error) {
        console.error("Failed to refresh data:", error);
      } finally {
        setLoading(false);
      }
    }
  };

  // 修改 LoadingSkeleton 组件
  const LoadingSkeleton = () => {
    return (
      <div className="space-y-6">
        {/* 顶部操作区域骨架屏 */}
        <div className="flex items-center justify-between mb-6">
          <Skeleton className="h-10 w-[200px]" />
          <div className="flex gap-2">
            <Skeleton className="h-10 w-[120px]" />
            <Skeleton className="h-10 w-[120px]" />
          </div>
        </div>

        {/* 文件夹导航路径骨架屏 */}
        <div className="flex items-center gap-2 mb-4">
          <Skeleton className="h-9 w-[60px]" />
          <Skeleton className="h-4 w-4" /> {/* 箭头图标 */}
          <Skeleton className="h-9 w-[100px]" />
        </div>

        {/* 表格骨架屏 */}
        <div className="rounded-lg border border-border">
          {/* 表头 */}
          <div className="border-b border-border bg-muted/40">
            <Skeleton className="h-12 w-full" />
          </div>

          {/* 表格内容 */}
          <div className="divide-y divide-border">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center p-4 gap-4">
                <Skeleton className="h-8 w-8 rounded-full" /> {/* 图标 */}
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-[200px]" /> {/* 标题 */}
                  <Skeleton className="h-3 w-[300px]" /> {/* URL */}
                </div>
                <Skeleton className="h-4 w-[100px]" /> {/* 创建时间 */}
                <Skeleton className="h-8 w-8 rounded-md" /> {/* 操作按钮 */}
              </div>
            ))}
          </div>
        </div>

        {/* 分页骨架屏 */}
        <div className="flex items-center justify-end gap-2 mt-4">
          <Skeleton className="h-10 w-[100px]" />
          <Skeleton className="h-10 w-[100px]" />
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col">
      <AdminHeader 
        title="书签"
        action={
          <Select
            value={selectedCollectionId}
            onValueChange={(value) => {
              setSelectedCollectionId(value);
              // 记住本次选择，刷新后停留同一集合
              try {
                localStorage.setItem(LAST_COLLECTION_KEY, value);
              } catch {
                // ignore
              }
              router.push(`/admin/bookmarks?collection=${value}`);
              Promise.all([
                fetchBookmarks(value),
                fetchFolders(value),
                fetchAllFolders(value)
              ]);
            }}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="选择合集" />
            </SelectTrigger>
            <SelectContent>
              {collections?.map((collection) => (
                <SelectItem key={collection.id} value={collection.id}>
                  {collection.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        <div className="flex items-center gap-4">
          <Button 
            onClick={() => setIsCreateFolderDialogOpen(true)}
            disabled={!selectedCollectionId || loading}
            variant="outline"
          >
            <FolderPlus className="w-4 h-4 mr-2" />
            新建文件夹
          </Button>
          
          <Button 
            onClick={() => setIsCreateDialogOpen(true)}
            disabled={!selectedCollectionId || loading}
          >
            <Plus className="w-4 h-4 mr-2" />
            添加书签
          </Button>

          <Button
            onClick={() => setIsBatchDialogOpen(true)}
            disabled={!selectedCollectionId || loading}
            variant="outline"
          >
            <ListPlus className="w-4 h-4 mr-2" />
            批量添加
          </Button>
        </div>
      </AdminHeader>

      <main className="flex-1 overflow-y-auto p-8 bg-card/50">
        {loading ? (
          <LoadingSkeleton />
        ) : collections.length === 0 ? (
          <div className="flex h-[450px] shrink-0 items-center justify-center rounded-md border border-dashed">
            <div className="mx-auto flex max-w-[420px] flex-col items-center justify-center text-center">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                className="h-10 w-10 text-muted-foreground"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <h3 className="mt-4 text-lg font-semibold">暂无书签合集</h3>
              <p className="mb-4 mt-2 text-sm text-muted-foreground">
                请先创建书签合集，然后添加书签。
              </p>
              <Button asChild>
                <Link href="/admin/collections">
                  创建合集
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* 文件夹导航路径 - 始终显示 */}
            <div className="flex flex-wrap items-center gap-2 mb-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleFolderBack(-1)}
                className={!currentFolderId ? "bg-muted" : ""}
                disabled={isNavigating}
              >
                根目录
              </Button>
              {folderPath.map((folder, index) => (
                <Fragment key={folder.id}>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleFolderBack(index)}
                    className={currentFolderId === folder.id ? "bg-muted" : ""}
                    disabled={isNavigating}
                  >
                    {folder.name}
                  </Button>
                </Fragment>
              ))}

              {/* D2：文件夹搜索直达（基于已加载的 allFolders，点结果调用 handleFolderClick） */}
              <div className="relative ml-auto w-full sm:w-[220px]">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={folderSearchQuery}
                  onChange={(e) => {
                    setFolderSearchQuery(e.target.value);
                    setFolderSearchOpen(true);
                  }}
                  onFocus={() => setFolderSearchOpen(true)}
                  onBlur={() => window.setTimeout(() => setFolderSearchOpen(false), 150)}
                  placeholder="搜索文件夹直达..."
                  className="h-8 pl-8 text-sm"
                />
                {folderSearchOpen && folderSearchQuery.trim() && (
                  <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md">
                    {folderSearchResults.length > 0 ? (
                      folderSearchResults.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm hover:bg-accent"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            setFolderSearchQuery("");
                            setFolderSearchOpen(false);
                            handleFolderClick(f.id);
                          }}
                        >
                          <span className="w-full truncate font-medium">{f.name}</span>
                          <span className="w-full truncate text-xs text-muted-foreground">{f.pathText}</span>
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-2 text-sm text-muted-foreground">未找到文件夹</div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 当没有书签和文件夹时显示空状态 */}
            {bookmarks.currentBookmarks.length === 0 && bookmarks.subfolders.length === 0 ? (
              <div className="flex h-[450px] shrink-0 items-center justify-center rounded-md border border-dashed">
                <div className="mx-auto flex max-w-[420px] flex-col items-center justify-center text-center">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    className="h-10 w-10 text-muted-foreground"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <h3 className="mt-4 text-lg font-semibold">暂无内容</h3>
                  <p className="mb-4 mt-2 text-sm text-muted-foreground">
                    当前文件夹没有内容。开始添加您的第一个书签或文件夹吧。
                  </p>
                  <div className="flex gap-2">
                    <Button onClick={() => setIsCreateDialogOpen(true)}>
                      <Plus className="mr-2 h-4 w-4" />
                      添加书签
                    </Button>
                    <Button variant="outline" onClick={() => setIsCreateFolderDialogOpen(true)}>
                      <FolderPlus className="mr-2 h-4 w-4" />
                      新建文件夹
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <BookmarkDataTable 
                collectionId={selectedCollectionId}
                folders={folders}
                allFolders={allFolders}
                bookmarks={bookmarks}
                currentFolderId={currentFolderId}
                onFolderClick={handleFolderClick}
                onBookmarksChange={handleBookmarksChange}
                loading={loading}
                isNavigating={isNavigating}
                sortField={sortField}
                sortOrder={sortOrder}
                onSortChange={handleSortChange}
              />
            )}
          </>
        )}

        <CreateBookmarkDialog 
          open={isCreateDialogOpen}
          onOpenChange={setIsCreateDialogOpen}
          defaultCollectionId={selectedCollectionId}
          defaultFolderId={currentFolderId}
          onSuccess={() => {
            if (selectedCollectionId) {
              fetchBookmarks(selectedCollectionId);
              fetchFolders(selectedCollectionId);
            }
            // 内容变更广播：同浏览器其他标签页毫秒级刷新，其他设备走 3s 版本轮询
            void publishUpdate('content');
          }}
        />

        {/* 12-10：后台批量添加复用前台弹窗（含自动识别网站信息），不改单条表单交互 */}
        <BatchCreateBookmarkDialog
          open={isBatchDialogOpen}
          onOpenChange={setIsBatchDialogOpen}
          defaultCollectionId={selectedCollectionId}
          defaultFolderId={currentFolderId}
          onSuccess={() => {
            if (selectedCollectionId) {
              fetchBookmarks(selectedCollectionId);
              fetchFolders(selectedCollectionId);
            }
          }}
        />

        <CreateFolderDialog 
          open={isCreateFolderDialogOpen}
          onOpenChange={setIsCreateFolderDialogOpen}
          collectionId={selectedCollectionId}
          currentFolderId={currentFolderId}
          onSuccess={(created) => {
            if (!selectedCollectionId) return;

            // 乐观更新：立即把新文件夹插入列表，无需等待接口往返
            if (created) {
              const now = new Date().toISOString();
              const optimisticFolder: Folder = {
                id: created.id,
                name: created.name,
                icon: created.icon,
                isPublic: created.isPublic,
                sortOrder: created.sortOrder,
                parentId: created.parentId,
                createdAt: now,
                updatedAt: now,
              };
              // 仅当新文件夹确实位于当前层级时才插入当前列表
              if (optimisticFolder.parentId === (currentFolderId ?? null)) {
                setFolders((prev) => [...prev, optimisticFolder]);
              }
              setAllFolders((prev) => [...prev, optimisticFolder]);
            }

            // 后台再与服务端对齐（若接口异常，以服务端返回为准）
            fetchFolders(selectedCollectionId);
            fetchAllFolders(selectedCollectionId);

            // 内容变更广播：同浏览器其他标签页毫秒级刷新，其他设备走 3s 版本轮询
            void publishUpdate('content');
          }}
        />
      </main>
    </div>
  );
}
