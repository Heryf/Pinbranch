"use client";

import { useState, useEffect, useRef, useCallback, startTransition, type ReactNode, type CSSProperties } from "react";
import { BookmarkCard } from "./BookmarkCard";
import FolderFloat from "./FolderFloat";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronRight, FolderOpen, Lock, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PasswordDialog } from "@/components/folder/PasswordDialog";
import { folderPasswordHeaders } from "@/lib/utils/folder-password";

interface BookmarkGridProps {
  collectionId: string;
  currentFolderId: string | null;
  collectionName?: string;
  collectionSlug?: string;
  refreshTrigger?: number;
  pageSize?: number;
  searchQuery?: string;
  searchScope?: 'all' | 'current';
  onSearchChange?: (query: string, scope: 'all' | 'current') => void;
  onFolderNavigate?: (folderId: string | null) => void;
  /** D3：搜索结果里的文件夹点击，先切合集再进文件夹（跨合集直达） */
  onFolderSelect?: (id: string, collectionId: string) => void;
  /** 搜索结果中是否展示收藏路径（由后台设置控制） */
  showSearchPath?: boolean;
}

// 视图切换方向记录：模块级变量，跨 BookmarkGrid 重挂载保留，
// 仅用于决定 180ms 入场动画方向，不参与任何数据请求。
let lastViewKey: string | null = null;

interface Subfolder {
  id: string;
  name: string;
  icon?: string;
  bookmarkCount: number;
  childFolderCount: number;
  isPrivate?: boolean;
}

interface Bookmark {
  id: string;
  title: string;
  url: string;
  description?: string;
  icon?: string;
  isFeatured: boolean;
  collection?: { name: string; slug: string; };
  folder?: { name: string; slug: string; };
  /** 搜索结果附带：从根到所在文件夹的层级路径 */
  path?: { id: string; name: string }[];
}

/** D3：顶层搜索的文件夹结果项 */
interface FolderSearchItem {
  id: string;
  name: string;
  collectionId: string;
  pathText: string;
}

/**
 * D3：把 /api/folders/all 的分组结果摊平、拼出「祖父 / 父 / 名称」层级路径并按关键词过滤。
 * 匿名时该接口只返回公开合集文件夹；登录时返回全部——权限由接口保证，此处不二次判断。
 */
async function collectFolderResults(
  response: Response | null,
  query: string
): Promise<FolderSearchItem[]> {
  if (!response || !response.ok) return [];
  try {
    const grouped = (await response.json()) as Record<string, any[]>;
    const flat: any[] = [];
    for (const [collectionId, list] of Object.entries(grouped || {})) {
      if (!Array.isArray(list)) continue;
      for (const f of list) flat.push({ ...f, collectionId });
    }
    const byId = new Map<string, any>(flat.map((f) => [f.id, f]));
    const q = query.trim().toLowerCase();
    return flat
      .map((f) => {
        const parts: string[] = [];
        const seen = new Set<string>();
        let cur: any = f;
        while (cur && !seen.has(cur.id)) {
          seen.add(cur.id);
          parts.unshift(String(cur.name || ""));
          cur = cur.parentId ? byId.get(cur.parentId) : null;
        }
        return {
          id: String(f.id),
          name: String(f.name || ""),
          collectionId: String(f.collectionId),
          pathText: parts.join(" / "),
        };
      })
      .filter((f) => f.name.toLowerCase().includes(q) || f.pathText.toLowerCase().includes(q))
      .slice(0, 20);
  } catch {
    return [];
  }
}

interface BreadcrumbItem {
  id: string;
  name: string;
}

// 缓存条目：用于切换文件夹时不重复请求
interface CacheEntry {
  bookmarks: Bookmark[];
  subfolders: Subfolder[];
  breadcrumbs: BreadcrumbItem[];
  hasMore: boolean;
  total: number;
  ts: number;
}

// sessionStorage 缓存键
const CACHE_PREFIX = 'pinbranch_grid_cache_';
// 缓存有效期 5 分钟
const CACHE_TTL = 5 * 60 * 1000;
// 说明：缓存仅用于「切换文件夹时的即时渲染占位」，任何缓存命中后都必须
// 继续发起后台网络刷新（原 SWR_COOLDOWN 冷却拦截已删除——它会把新建的
// 文件夹/书签挡在 2 分钟之外，是与 3 秒版本轮询冲突的主要根因之一）。

// 从 sessionStorage 读取缓存
const getCache = (key: string): CacheEntry | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    if (Date.now() - entry.ts > CACHE_TTL) {
      sessionStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
};

// 写入 sessionStorage 缓存
const setCache = (key: string, entry: Omit<CacheEntry, 'ts'>) => {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      `${CACHE_PREFIX}${key}`,
      JSON.stringify({ ...entry, ts: Date.now() })
    );
  } catch {
    // ignore (quota exceeded)
  }
};

// 从 sessionStorage 获取已验证的密码
const getVerifiedPassword = (folderId: string): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    const key = `folder_pwd_${folderId}`;
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const setVerifiedPassword = (folderId: string, password: string) => {
  if (typeof window === 'undefined') return;
  try {
    const key = `folder_pwd_${folderId}`;
    sessionStorage.setItem(key, password);
  } catch {
    // ignore
  }
};

export function BookmarkGrid({
  collectionId,
  currentFolderId,
  collectionName = "Root",
  collectionSlug,
  refreshTrigger = 0,
  pageSize = 100,
  searchQuery = "",
  searchScope = 'all',
  onSearchChange,
  onFolderNavigate,
  onFolderSelect,
  showSearchPath = true,
}: BookmarkGridProps) {
  // 列表 → 详情：6px→0 淡入；返回上级：-6px→0（反向）。仅 180ms，不做全屏缩放
  const viewKey = `${collectionId}:${currentFolderId ?? 'root'}`;
  const [viewDirection] = useState<'enter' | 'back'>(() => {
    if (lastViewKey === null || lastViewKey === viewKey) return 'enter';
    return currentFolderId ? 'enter' : 'back';
  });
  useEffect(() => { lastViewKey = viewKey; }, [viewKey]);

  const [currentBookmarks, setCurrentBookmarks] = useState<Bookmark[]>([]);
  const [subfolders, setSubfolders] = useState<Subfolder[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [currentDataPage, setCurrentDataPage] = useState(1);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbItem[]>([]);
  const [searchResults, setSearchResults] = useState<Bookmark[]>([]);
  const [folderResults, setFolderResults] = useState<FolderSearchItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [inputValue, setInputValue] = useState("");
  const [totalResults, setTotalResults] = useState(0);

  // 密码验证相关状态
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [passwordFolderName, setPasswordFolderName] = useState("");
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  // 合集整体为私有（仅管理员可见），与文件夹密码锁定区分开
  const [collectionPrivateDenied, setCollectionPrivateDenied] = useState(false);

  const loadingTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleFolderNavigation = useCallback((folderId: string | null) => {
    if (folderId === null) {
      setBreadcrumbs([]);
    }
    // SPA 纯客户端切换：通过回调通知 page.tsx 更新 currentFolderId
    if (onFolderNavigate) {
      onFolderNavigate(folderId);
    }
  }, [onFolderNavigate]);
  const BOOKMARK_PAGE_SIZE = 48;

  const fetchBookmarkData = useCallback(async (folderId: string | null, forceFresh = false) => {
    const cacheKey = `${collectionId}_${folderId ?? 'root'}`;
    // 写路径广播触发的刷新：加一次性 URL 噪声绕过 CDN 短缓存，保证「改完即见」；
    // 普通刷新/切换仍走可缓存 URL，命中 CDN，避免每次打函数 + 打库。
    const cacheBust = forceFresh ? `&_=${Date.now()}` : '';
    const cached = forceFresh ? null : getCache(cacheKey);

    // Stale-while-revalidate: 先用缓存立即渲染，再后台更新
    if (cached) {
      setCurrentBookmarks(cached.bookmarks);
      setSubfolders(cached.subfolders);
      setBreadcrumbs(cached.breadcrumbs);
      setHasMore(cached.hasMore);
      setTotalCount(cached.total);
      setCurrentDataPage(1);
      setAccessDenied(false);
      setCollectionPrivateDenied(false);
      setLoading(false);

      // 缓存只做渲染占位：无论如何都继续后台静默刷新（不显示 loading），
      // 保证服务端最新数据（新建文件夹/书签）总能覆盖本地快照。
      try {
        const password = folderId ? getVerifiedPassword(folderId) : null;
        const response = await fetch(
          `/api/collections/${collectionId}/bookmarks?` +
          (folderId ? `folderId=${folderId}` : '') +
          `&page=1&pageSize=${BOOKMARK_PAGE_SIZE}${cacheBust}`,
          { headers: folderPasswordHeaders(password) }
        );
        if (response.ok) {
          const data = await response.json();
          setCurrentBookmarks(data.currentBookmarks || []);
          setSubfolders(data.subfolders || []);
          setHasMore(data.hasMore || false);
          setTotalCount(data.total || 0);
          setCurrentDataPage(1);
          let breadcrumbData: BreadcrumbItem[] = [];
          if (folderId) {
            const pathResponse = await fetch(`/api/collections/${collectionId}/folders/${folderId}/path`);
            if (pathResponse.ok) {
              breadcrumbData = await pathResponse.json();
              setBreadcrumbs(breadcrumbData);
            }
          } else {
            setBreadcrumbs([]);
          }
          // 更新缓存
          setCache(cacheKey, {
            bookmarks: data.currentBookmarks || [],
            subfolders: data.subfolders || [],
            breadcrumbs: breadcrumbData,
            hasMore: data.hasMore || false,
            total: data.total || 0,
          });
        }
      } catch (err) {
        console.warn('Silent refresh failed:', err);
      }
      return;
    }

    // 缓存未命中：延迟设置 loading，避免快速切换时的闪烁
    loadingTimerRef.current = setTimeout(() => {
      setLoading(true);
    }, 120);

    try {
      const password = folderId ? getVerifiedPassword(folderId) : null;

      // 书签内容与面包屑路径互不依赖，并行请求以缩短逐层打开的等待时间
      const [response, pathResponse] = await Promise.all([
        fetch(
          `/api/collections/${collectionId}/bookmarks?` +
          (folderId ? `folderId=${folderId}` : '') +
          `&page=1&pageSize=${BOOKMARK_PAGE_SIZE}${cacheBust}`,
          { headers: folderPasswordHeaders(password) }
        ),
        folderId
          ? fetch(`/api/collections/${collectionId}/folders/${folderId}/path`)
          : Promise.resolve(null),
      ]);

      if (response.status === 403) {
        const data = await response.json();
        if (data.collectionPrivate) {
          // 合集级私有：不弹密码框，直接展示「仅管理员可见」
          setCollectionPrivateDenied(true);
          setAccessDenied(false);
        } else {
          // 文件夹级密码：走密码解锁流程
          setCollectionPrivateDenied(false);
          setPasswordFolderName(data.folderName || "私密文件夹");
          setPendingFolderId(folderId);
          setPasswordDialogOpen(true);
          setAccessDenied(true);
        }
        setCurrentBookmarks([]);
        setSubfolders([]);
        setHasMore(false);
        setTotalCount(0);
        return;
      }

      if (!response.ok) {
        throw new Error('Failed to fetch data');
      }

      setAccessDenied(false);
      setCollectionPrivateDenied(false);
      const data = await response.json();
      const bookmarks = data.currentBookmarks || [];
      const subs = data.subfolders || [];
      setCurrentBookmarks(bookmarks);
      setSubfolders(subs);
      setHasMore(data.hasMore || false);
      setTotalCount(data.total || 0);
      setCurrentDataPage(1);

      // 面包屑导航（请求已与内容并行发出，此处仅解析结果）
      let breadcrumbData: BreadcrumbItem[] = [];
      if (folderId && pathResponse && pathResponse.ok) {
        breadcrumbData = await pathResponse.json();
        setBreadcrumbs(breadcrumbData);
      } else {
        setBreadcrumbs([]);
      }

      // 写入缓存
      setCache(cacheKey, {
        bookmarks,
        subfolders: subs,
        breadcrumbs: breadcrumbData,
        hasMore: data.hasMore || false,
        total: data.total || 0,
      });
    } catch (error) {
      console.error("Get data failed:", error);
      setCurrentBookmarks([]);
      setSubfolders([]);
      setHasMore(false);
      setTotalCount(0);
    } finally {
      if (loadingTimerRef.current) {
        clearTimeout(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }
      setLoading(false);
    }
  }, [collectionId]);

  // 加载更多书签（分页追加）
  const loadMoreBookmarks = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = currentDataPage + 1;
      const password = currentFolderId ? getVerifiedPassword(currentFolderId) : null;
      const response = await fetch(
        `/api/collections/${collectionId}/bookmarks?` +
        (currentFolderId ? `folderId=${currentFolderId}` : '') +
        `&page=${nextPage}&pageSize=${BOOKMARK_PAGE_SIZE}`,
        { headers: folderPasswordHeaders(password) }
      );
      if (response.ok) {
        const data = await response.json();
        const newBookmarks = data.currentBookmarks || [];
        setCurrentBookmarks(prev => [...prev, ...newBookmarks]);
        setHasMore(data.hasMore || false);
        setCurrentDataPage(nextPage);
      }
    } catch (error) {
      console.error("Load more failed:", error);
    } finally {
      setLoadingMore(false);
    }
  }, [collectionId, currentFolderId, currentDataPage, hasMore, loadingMore]);

  useEffect(() => {
    if (collectionId) {
      // 由外层 sync 事件（refreshTrigger 变化）触发的刷新：
      // 先清掉当前视图的 sessionStorage 缓存再请求，确保不吃旧快照。
      if (refreshTrigger > 0) {
        try {
          sessionStorage.removeItem(`${CACHE_PREFIX}${collectionId}_${currentFolderId ?? 'root'}`);
        } catch {
          // ignore
        }
      }
      fetchBookmarkData(currentFolderId, refreshTrigger > 0);
    }
  }, [collectionId, currentFolderId, refreshTrigger, fetchBookmarkData]);

  // 处理搜索
  useEffect(() => {
    if (searchQuery) {
      performBookmarkSearch(searchQuery, searchScope);
    } else {
      setSearchResults([]);
      setFolderResults([]);
      setInputValue("");
      setTotalResults(0);
    }
  }, [searchQuery, searchScope]);

  // 清理定时器
  useEffect(() => {
    return () => {
      if (loadingTimerRef.current) {
        clearTimeout(loadingTimerRef.current);
      }
    };
  }, []);

  // 搜索处理函数
  const performBookmarkSearch = async (query: string, scope: 'all' | 'current', page: number = 1) => {
    setInputValue(query);
    if (!query.trim()) {
      setSearchResults([]);
      setFolderResults([]);
      setInputValue("");
      setCurrentPage(1);
      setTotalPages(1);
      setTotalResults(0);
      return;
    }
    try {
      setIsSearching(true);
      // D3：书签结果与文件夹结果并行取数，文件夹复用现成的 /api/folders/all
      const [bookmarkRes, folderRes] = await Promise.all([
        fetch(
          `/api/search/bookmarks?` +
          `q=${encodeURIComponent(query)}` +
          `&scope=${scope}` +
          `&collectionId=${collectionId}` +
          `&page=${page}` +
          `&pageSize=${pageSize}`
        ),
        fetch("/api/folders/all").catch(() => null),
      ]);
      const data = await bookmarkRes.json();
      setSearchResults(data.bookmarks || []);
      setTotalPages(Math.ceil(data.total / pageSize));
      setTotalResults(data.total);
      setCurrentPage(page);
      setFolderResults(await collectFolderResults(folderRes, query));
    } catch (error) {
      console.error("Search error:", error);
      setSearchResults([]);
      setFolderResults([]);
      setTotalResults(0);
    } finally {
      setIsSearching(false);
    }
  };

  const handlePageChange = (newPage: number) => {
    if (inputValue) {
      performBookmarkSearch(inputValue, searchScope, newPage);
    }
  };

  // 密码验证回调
  const handlePasswordVerify = async (password: string): Promise<boolean> => {
    if (!pendingFolderId) return false;
    try {
      const response = await fetch(
        `/api/collections/${collectionId}/bookmarks?` +
        `folderId=${pendingFolderId}&page=1&pageSize=${BOOKMARK_PAGE_SIZE}`,
        { headers: folderPasswordHeaders(password) }
      );
      if (response.ok) {
        setVerifiedPassword(pendingFolderId, password);
        fetchBookmarkData(pendingFolderId);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handlePasswordCancel = () => {
    // 密码验证取消：先关闭弹窗，再返回上级目录
    setPasswordDialogOpen(false);
    if (pendingFolderId) {
      handleFolderNavigation(null);
    }
    setPendingFolderId(null);
    setAccessDenied(false);
  };

  // 渲染内容区域（密码验证弹窗始终渲染，不受提前返回影响）
  let content: ReactNode = null;

  if (!collectionId) {
    content = (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">加载中...</p>
      </div>
    );
  } else if (loading) {
    content = (
      <div className="pb-grid-pad px-8 space-y-8">
        <div className="flex items-center gap-2 mb-4">
          <Skeleton className="h-8 w-20 rounded-xl" />
          <Skeleton className="h-8 w-24 rounded-xl" />
        </div>
        <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(140px, 100%), 1fr))" }}>
          {[...Array(8)].map((_, i) => (
            <Skeleton key={i} className="h-[136px] rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))" }}>
          {[...Array(12)].map((_, i) => (
            <Skeleton key={i} className="h-[90px] rounded-xl" />
          ))}
        </div>
      </div>
    );
  } else if (collectionPrivateDenied) {
    content = (
      <div className="pb-grid-pad px-8 pb-8 space-y-8">
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Lock className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-base font-medium">该合集为私有合集</p>
          <p className="text-sm mt-1 opacity-60">仅管理员登录后可查看，暂不支持密码访问</p>
        </div>
      </div>
    );
  } else if (accessDenied) {
    content = (
      <div className="pb-grid-pad px-8 pb-8 space-y-8">
        {/* 面包屑导航 */}
        {currentFolderId && (
          <nav className="flex items-center space-x-1 py-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleFolderNavigation(null)}
              className="hover:bg-accent px-2 h-8 rounded-lg text-sm font-medium"
            >
              {collectionName}
            </Button>
          </nav>
        )}
        <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
          <Lock className="w-12 h-12 mb-4 opacity-30" />
          <p className="text-base font-medium">该文件夹已上锁</p>
          <p className="text-sm mt-1 opacity-60">请点击下方按钮输入访问密码</p>
          <div className="mt-4 flex gap-2">
            <Button
              variant="default"
              onClick={() => {
                setPasswordDialogOpen(true);
              }}
            >
              输入密码
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                handlePasswordCancel();
              }}
            >
              返回上级
            </Button>
          </div>
        </div>
      </div>
    );
  } else {
    content = (
      <div className="pb-grid-pad px-8 pb-8 space-y-8">
        {/* 面包屑导航 */}
        {currentFolderId && !searchResults.length && !inputValue && (
          <nav className="flex items-center space-x-1 py-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleFolderNavigation(null)}
              className={cn(
                "hover:bg-accent px-2 h-8 rounded-lg text-sm font-medium",
                !currentFolderId && "bg-accent"
              )}
            >
              {collectionName}
            </Button>
            {breadcrumbs.length > 0 && (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
                {breadcrumbs.map((item, index) => (
                  <div key={item.id} className="flex items-center">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleFolderNavigation(item.id)}
                      className={cn(
                        "hover:text-muted-foreground hover:bg-accent px-2 h-8 rounded-lg text-sm",
                        currentFolderId === item.id && "text-muted-foreground bg-accent font-medium"
                      )}
                    >
                      {item.name}
                    </Button>
                    {index < breadcrumbs.length - 1 && (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50" />
                    )}
                  </div>
                ))}
              </>
            )}
          </nav>
        )}

        {/* 内容区域 */}
        {isSearching ? (
          <div className="space-y-6">
            {/* 搜索加载状态 */}
          </div>
        ) : (
          <div className="space-y-10">
            {/* 搜索结果显示 */}
            {searchResults.length > 0 || folderResults.length > 0 ? (
              <div className="space-y-5">
                <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                  搜索结果
                  <span className="text-sm font-normal text-muted-foreground">({totalResults + folderResults.length})</span>
                </h2>
                {/* D3：文件夹分组，点击直达（跨合集先切合集再进文件夹） */}
                {folderResults.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-muted-foreground/80 flex items-center gap-2">
                      <FolderOpen className="w-4 h-4" />
                      文件夹
                      <span className="text-xs font-normal text-muted-foreground/60">({folderResults.length})</span>
                    </h3>
                    <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))" }}>
                      {folderResults.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => onFolderSelect?.(f.id, f.collectionId)}
                          className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 bg-card px-3 py-2 text-left transition-colors hover:border-primary/60 hover:bg-accent/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                          title={f.pathText}
                        >
                          <FolderOpen className="w-4 h-4 shrink-0 text-muted-foreground/70" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-foreground">{f.name}</span>
                            <span className="block truncate text-xs text-muted-foreground/70">{f.pathText}</span>
                          </span>
                          <ChevronRight className="w-4 h-4 shrink-0 opacity-50" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {searchResults.length > 0 && (
                  <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))" }}>
                    {searchResults.map((bookmark) => (
                      <BookmarkCard
                        key={bookmark.id}
                        id={bookmark.id}
                        title={bookmark.title}
                        url={bookmark.url}
                        description={bookmark.description}
                        icon={bookmark.icon}
                        isFeatured={bookmark.isFeatured}
                        collection={showSearchPath ? bookmark.collection : undefined}
                        folderPath={showSearchPath ? (bookmark.path || []) : undefined}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : inputValue ? (
              <div className="text-center text-muted-foreground py-16">
                <p className="text-base">未找到相关结果</p>
                <p className="text-sm mt-1 opacity-60">请尝试其他关键词</p>
              </div>
            ) : (
              // 非搜索状态：分层显示
              <>
                {/* 子文件夹区域 */}
                {subfolders.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="w-4 h-4 text-muted-foreground/60" />
                      <h3 className="text-sm font-semibold text-muted-foreground/80 uppercase tracking-wide">
                        书签夹
                      </h3>
                      <span className="text-xs text-muted-foreground/40 font-medium">
                        {subfolders.length}
                      </span>
                    </div>
                    {/* 12-13(c)：文件夹改为参考站 100×80 SVG 结构，--ff-w 等比缩放；
                        网格间距 gap-5、目录树与 auto-fill 结构不动，动画纯 CSS hover 驱动 */}
                    <div className="grid gap-5 overflow-visible" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(140px, 100%), 1fr))" }}>
                      {subfolders.map((subfolder) => (
                    <button
                      key={subfolder.id}
                      type="button"
                      aria-label={`打开 ${subfolder.name}，${subfolder.bookmarkCount} 个书签`}
                      onClick={() => handleFolderNavigation(subfolder.id)}
                      className="flex w-full cursor-pointer appearance-none items-end justify-center rounded-2xl border-0 bg-transparent p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <FolderFloat
                        className="folder-float--sm"
                        label={subfolder.name}
                        sub={`${subfolder.isPrivate ? "私密 · " : ""}${subfolder.bookmarkCount} 个书签`}
                        style={{ "--ff-w": "min(132px, 100%)" } as CSSProperties}
                      />
                    </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 书签区域 */}
                {currentBookmarks.length > 0 && (
                  <div className="space-y-4">
                    {subfolders.length > 0 && (
                      <div className="h-px bg-border/50 my-6" />
                    )}
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-muted-foreground/80 uppercase tracking-wide">
                        书签
                      </h3>
                      <span className="text-xs text-muted-foreground/40 font-medium">
                        {currentBookmarks.length}{totalCount > currentBookmarks.length ? ` / ${totalCount}` : ''}
                      </span>
                    </div>
                    <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(240px, 100%), 1fr))" }}>
                      {currentBookmarks.map((bookmark) => (
                        <BookmarkCard
                          key={bookmark.id}
                          id={bookmark.id}
                          title={bookmark.title}
                          url={bookmark.url}
                          description={bookmark.description}
                          icon={bookmark.icon}
                          isFeatured={bookmark.isFeatured}
                        />
                      ))}
                    </div>
                    {/* 加载更多按钮 */}
                    {hasMore && (
                      <div className="flex justify-center pt-4">
                        <Button
                          variant="outline"
                          onClick={loadMoreBookmarks}
                          disabled={loadingMore}
                          className="min-w-[160px]"
                        >
                          {loadingMore ? "加载中..." : "加载更多"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* 空状态 */}
                {subfolders.length === 0 && currentBookmarks.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
                    <FolderOpen className="w-12 h-12 mb-4 opacity-20" />
                    <p className="text-base font-medium">此书签夹为空</p>
                    <p className="text-sm mt-1 opacity-50">还没有添加任何书签</p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 分页 */}
        {searchResults.length > 0 && totalPages > 1 && (
          <div className="flex items-center justify-center mt-6">
            <Button
              variant="outline"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="rounded-lg"
            >
              上一页
            </Button>
            <span className="mx-4 text-sm text-muted-foreground">
              第 {currentPage} / {totalPages} 页
            </span>
            <Button
              variant="outline"
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="rounded-lg"
            >
              下一页
            </Button>
          </div>
        )}
      </div>
    );
  }

  // PasswordDialog 始终渲染，不受 loading/accessDenied/content 状态影响
  return (
    <>
      <div key={viewKey} className={cn("pb-view", viewDirection === 'back' && "pb-view--back")}>
        {content}
      </div>
      <PasswordDialog
        folderName={passwordFolderName}
        open={passwordDialogOpen}
        onOpenChange={setPasswordDialogOpen}
        onVerify={handlePasswordVerify}
        onCancel={handlePasswordCancel}
      />
    </>
  );
}
