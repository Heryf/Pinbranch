"use client";

import { useState, useEffect } from "react";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "@/components/ui/sidebar";
import { ChevronRight, Folder, FolderOpen, Library } from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { useSettingImages } from "@/hooks/useSettingImages";
import { useSettings } from "@/hooks/use-settings";

interface Collection {
  id: string;
  name: string;
  isPublic: boolean;
  slug: string | null;
  sortOrder: number;
}

interface FolderNode {
  id: string;
  name: string;
  icon?: string;
  level: number;
  children: FolderNode[];
}

interface WebsiteSidebarProps {
  onFolderSelect?: (folderId: string | null, collectionId: string) => void;
  onCollectionChange?: (collectionId: string, slug: string | null) => void;
  onGoHome?: () => void;
  selectedCollectionId: string;
  currentFolderId: string | null;
  collections?: Collection[];
  collectionsLoading?: boolean;
  /** 内容变更广播计数：>0 时绕 CDN 缓存重新拉取 folders/all */
  refreshTrigger?: number;
  /** 后台全站设置：折叠行为（icon 收成图标栏 / offcanvas 整条收起） */
  collapsible?: "icon" | "offcanvas" | "none";
}

export function WebsiteSidebar({
  onFolderSelect,
  onCollectionChange,
  onGoHome,
  selectedCollectionId,
  currentFolderId,
  collections: propCollections,
  collectionsLoading,
  refreshTrigger = 0,
  collapsible = "icon",
}: WebsiteSidebarProps) {
  const [localCollections, setLocalCollections] = useState<Collection[]>([]);
  // folders/all 原始数据：挂载即发出，与 page.tsx 的 collections 请求并行
  const [allFoldersData, setAllFoldersData] = useState<Record<string, any[]> | null>(null);
  const [collectionFolders, setCollectionFolders] = useState<Map<string, any[]>>(new Map());
  const [collectionFolderTrees, setCollectionFolderTrees] = useState<Map<string, FolderNode[]>>(new Map());
  const [expandedCollections, setExpandedCollections] = useState<Set<string>>(new Set());
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [localLoading, setLocalLoading] = useState(true);

  // 使用 props 传入的 collections，或自行获取
  const collections = propCollections || localCollections;
  const loading = propCollections ? !!collectionsLoading : localLoading;

  const { images, isLoading } = useSettingImages("logoUrl");
  const { settings } = useSettings("basic");
  const websiteName = settings?.websiteName || "Pinbranch";

  // 获取书签集合列表（仅在未通过 props 传入时执行）
  useEffect(() => {
    if (propCollections) {
      setLocalLoading(false);
      return;
    }
    const fetchCollections = async () => {
      try {
        setLocalLoading(true);
        const response = await fetch("/api/collections?publicOnly=true");
        const data = await response.json();

        if (!Array.isArray(data)) {
          console.error("API returned data format is incorrect");
          setLocalCollections([]);
          return;
        }

        const sorted = data.sort((a: Collection, b: Collection) => a.sortOrder - b.sortOrder);
        setLocalCollections(sorted);
      } catch (error) {
        console.error("Get bookmark collection failed:", error);
        setLocalCollections([]);
      } finally {
        setLocalLoading(false);
      }
    };
    fetchCollections();
  }, [propCollections]);

  // 单次批量 API（替代循环 N+1）。挂载立即发出，不再等 collections 到位，
  // 首屏因此与 page.tsx 的 collections 请求真正并行；普通刷新命中 CDN 短缓存。
  // refreshTrigger>0（写路径广播）时加 URL 噪声绕缓存，保证改完即见。
  useEffect(() => {
    let cancelled = false;
    const fetchAllFolders = async () => {
      try {
        const bust = refreshTrigger > 0 ? `?_=${Date.now()}` : '';
        const response = await fetch(`/api/folders/all${bust}`);
        if (!response.ok) {
          console.warn("Failed to fetch all folders");
          return;
        }
        const data = await response.json();
        if (!cancelled) setAllFoldersData(data);
      } catch (error) {
        console.error("Failed to get folders:", error);
      }
    };
    void fetchAllFolders();
    return () => { cancelled = true; };
  }, [refreshTrigger]);

  // 两路数据都到位后再建树：纯内存计算，不产生任何网络请求
  useEffect(() => {
    if (!allFoldersData || collections.length === 0) return;

    const newCollectionFolders = new Map<string, any[]>();
    const newCollectionFolderTrees = new Map<string, FolderNode[]>();

    for (const collection of collections) {
      const folders = allFoldersData[collection.id] || [];
      newCollectionFolders.set(collection.id, folders);
      newCollectionFolderTrees.set(collection.id, buildFolderTree(folders));
    }

    setCollectionFolders(newCollectionFolders);
    setCollectionFolderTrees(newCollectionFolderTrees);
  }, [allFoldersData, collections]);

  // 当当前文件夹变化时，展开其父文件夹
  useEffect(() => {
    if (currentFolderId && selectedCollectionId) {
      const folders = collectionFolders.get(selectedCollectionId) || [];
      const expandParentFolders = (folderId: string) => {
        const folder = folders.find((f) => f.id === folderId);
        if (folder && folder.parentId) {
          setExpandedFolders((prev) => {
            const next = new Set(prev);
            next.add(folder.parentId);
            return next;
          });
          expandParentFolders(folder.parentId);
        }
      };
      expandParentFolders(currentFolderId);
    }
  }, [currentFolderId, selectedCollectionId, collectionFolders]);

  const buildFolderTree = (folders: any[]): FolderNode[] => {
    const folderMap = new Map();

    folders.forEach((folder) => {
      folderMap.set(folder.id, {
        ...folder,
        children: [],
        level: 0,
      });
    });

    const calculateLevel = (folderId: string, visited = new Set<string>()): number => {
      if (visited.has(folderId)) return 0;
      const folder = folderMap.get(folderId);
      if (!folder) return 0;
      if (folder.level !== 0) return folder.level;
      visited.add(folderId);
      if (!folder.parentId) {
        folder.level = 0;
      } else {
        folder.level = calculateLevel(folder.parentId, visited) + 1;
      }
      visited.delete(folderId);
      return folder.level;
    };

    folders.forEach((folder) => calculateLevel(folder.id));

    const rootFolders: FolderNode[] = [];
    folders.forEach((folder) => {
      const node = folderMap.get(folder.id);
      if (folder.parentId) {
        const parent = folderMap.get(folder.parentId);
        if (parent) {
          parent.children.push(node);
        } else {
          rootFolders.push(node);
        }
      } else {
        rootFolders.push(node);
      }
    });

    return rootFolders;
  };

  // 切换合集展开/折叠
  const toggleCollection = (collectionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedCollections((prev) => {
      const next = new Set(prev);
      if (next.has(collectionId)) {
        next.delete(collectionId);
      } else {
        next.add(collectionId);
      }
      return next;
    });
  };

  // 切换文件夹展开/折叠
  const toggleFolder = (folderId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  // 点击合集：右侧切换到该合集根目录（SPA 纯客户端切换，不修改 URL）
  const handleCollectionSelect = (collection: Collection) => {
    // 主动展开被点击的合集文件夹树
    setExpandedCollections((prev) => {
      const next = new Set(prev);
      next.add(collection.id);
      return next;
    });
    if (onCollectionChange) {
      onCollectionChange(collection.id, collection.slug);
    }
  };

  // 12-13(b)：左上角标题 logo 统一指向「第一个合集」页面（后台 logo 是 <Link href="/">，
  // 跳到前台后首屏本来就会自动打开第一个合集）。前台走 SPA 切换、不修改 URL；
  // 无合集时退回 home，避免空点击。侧边栏内的「书签集」入口不受影响。
  const handleLogoClick = () => {
    if (collections.length > 0) {
      handleCollectionSelect(collections[0]);
    } else {
      handleGoHome();
    }
  };

  // 点击文件夹：右侧切换到该文件夹（SPA 纯客户端切换，不修改 URL）
  const handleFolderSelect = (folderId: string, collectionId: string) => {
    if (onFolderSelect) {
      onFolderSelect(folderId, collectionId);
    }
  };

  // 点击首页书签集：返回 home 视图
  const handleGoHome = () => {
    if (onGoHome) {
      onGoHome();
    }
  };

  // 渲染文件夹树
  const renderFolderTree = (folders: FolderNode[], collectionId: string) => {
    return folders.map((folder) => (
      <div key={folder.id}>
        <SidebarMenuItem>
          <SidebarMenuButton
            onClick={() => handleFolderSelect(folder.id, collectionId)}
            className={cn(
              "flex items-center w-full rounded-lg transition-all duration-200",
              "hover:bg-sidebar-accent/80",
              currentFolderId === folder.id && selectedCollectionId === collectionId
                ? "bg-sidebar-accent text-primary font-medium"
                : ""
            )}
            style={{
              paddingLeft: `${folder.level * 14 + 10}px`,
            }}
          >
            <div className="flex items-center gap-1.5 flex-1 min-w-0 py-1 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:py-0">
              {folder.children.length > 0 ? (
                <div
                  onClick={(e) => toggleFolder(folder.id, e)}
                  className="shrink-0 p-0.5 rounded hover:bg-sidebar-accent cursor-pointer transition-colors group-data-[collapsible=icon]:hidden"
                >
                  <ChevronRight
                    className={cn(
                      "h-3 w-3 transition-transform duration-200 ease-out",
                      expandedFolders.has(folder.id) && "rotate-90"
                    )}
                  />
                </div>
              ) : (
                <div className="w-4 shrink-0 group-data-[collapsible=icon]:hidden" />
              )}
              <div className="shrink-0">
                {expandedFolders.has(folder.id) ? (
                  <FolderOpen
                    className={cn(
                      "h-3.5 w-3.5 fill-current transition-colors duration-200",
                      currentFolderId === folder.id && selectedCollectionId === collectionId
                        ? "text-primary"
                        : "text-muted-foreground/70"
                    )}
                  />
                ) : (
                  <Folder
                    className={cn(
                      "h-3.5 w-3.5 fill-current transition-colors duration-200",
                      currentFolderId === folder.id && selectedCollectionId === collectionId
                        ? "text-primary"
                        : "text-muted-foreground/70"
                    )}
                  />
                )}
              </div>
              <span
                className={cn(
                  "truncate text-[13px] leading-5 group-data-[collapsible=icon]:hidden",
                  currentFolderId === folder.id && selectedCollectionId === collectionId
                    ? "text-primary font-medium"
                    : "text-foreground/90"
                )}
                title={folder.name}
              >
                {folder.name}
              </span>
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>

        {/* 子文件夹展开动画 */}
        <div
          className={cn(
            "overflow-hidden transition-all duration-300 ease-out group-data-[collapsible=icon]:hidden",
            expandedFolders.has(folder.id) && folder.children.length > 0
              ? "max-h-[1000px] opacity-100"
              : "max-h-0 opacity-0"
          )}
        >
          {renderFolderTree(folder.children, collectionId)}
        </div>
      </div>
    ));
  };

  const SidebarSkeleton = () => {
    return (
      <div className="space-y-3 p-3">
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg" />
          ))}
        </div>
      </div>
    );
  };

  return (
    <Sidebar
      collapsible={collapsible}
      className="flex flex-col h-screen bg-sidebar border-r border-border/40"
    >
      <SidebarHeader className="flex-shrink-0 px-3 py-3 group-data-[collapsible=icon]:px-1 group-data-[collapsible=icon]:py-2">
        <SidebarMenu>
          <SidebarMenuItem>
            {loading ? (
              <Skeleton className="h-10 w-full rounded-lg" />
            ) : (
              <SidebarMenuButton
                size="lg"
                className="hover:bg-transparent rounded-lg pr-0"
                onClick={handleLogoClick}
              >
                <div className="pl-2 flex items-center gap-2.5 justify-center rounded-lg pr-0 w-full h-[44px] cursor-pointer group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:pl-0 group-data-[collapsible=icon]:gap-0">
                  {isLoading ? (
                    <Skeleton className="w-8 h-8 rounded-lg" />
                  ) : (
                    <img
                      src={images?.[0]?.url || "/logo.svg"}
                      alt={`${websiteName} Logo`}
                      width={32}
                      height={32}
                      className="rounded-lg object-contain block"
                    />
                  )}
                  <span className="text-base font-bold text-foreground tracking-tight leading-none flex items-center justify-center doodle-underline group-data-[collapsible=icon]:hidden">
                    {websiteName}
                  </span>
                </div>
              </SidebarMenuButton>
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <div className="mx-3 h-px bg-border/40 group-data-[collapsible=icon]:hidden" />

      <SidebarContent className="flex-1 min-h-0 overflow-y-auto hide-scrollbar px-2 py-3 group-data-[collapsible=icon]:px-1">
        <SidebarGroup className="space-y-1 group-data-[collapsible=icon]:p-1">
          {/* 书签集入口 - 固定在顶部 */}
          <SidebarMenu className="space-y-0.5">
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={handleGoHome}
                className={cn(
                  "flex items-center w-full rounded-lg transition-all duration-200 cursor-pointer",
                  "hover:bg-sidebar-accent/80",
                  !selectedCollectionId
                    ? "bg-sidebar-accent text-primary font-medium"
                    : ""
                )}
              >
                <div className="flex items-center gap-1.5 w-full py-1.5 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:py-0">
                  <Library
                    className={cn(
                      "h-3.5 w-3.5 shrink-0 transition-colors duration-200",
                      !selectedCollectionId
                        ? "text-primary"
                        : "text-muted-foreground/70"
                    )}
                  />
                  <span
                    className={cn(
                      "truncate text-[13px] leading-5 group-data-[collapsible=icon]:hidden",
                      !selectedCollectionId
                        ? "text-primary font-medium"
                        : "text-foreground/90"
                    )}
                  >
                    书签集
                  </span>
                  <span className="ml-auto text-[10px] text-muted-foreground/50 font-medium group-data-[collapsible=icon]:hidden">
                    {collections.length}
                  </span>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>

          <div className="mx-2 my-1 h-px bg-border/30 group-data-[collapsible=icon]:hidden" />

          {/* 合集列表标题 */}
          <div className="px-2.5 pb-2 flex items-center justify-between group-data-[collapsible=icon]:hidden">
            <span className="text-[11px] font-semibold text-muted-foreground/50 uppercase tracking-wider">
              书签合集
            </span>
          </div>

          <SidebarMenu className="space-y-0.5">
            {loading ? (
              <SidebarSkeleton />
            ) : (
              collections.map((collection) => {
                const folderTree = collectionFolderTrees.get(collection.id) || [];
                const isExpanded = expandedCollections.has(collection.id);
                const isSelected = selectedCollectionId === collection.id && !currentFolderId;
                const isCurrent = selectedCollectionId === collection.id;

                return (
                  <div
                    key={collection.id}
                    className={cn(
                      "space-y-0.5 rounded-lg p-1 mb-2 border border-border/40 border-l-2 border-l-primary/70 bg-foreground/[0.035] transition-all duration-200",
                      "group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:mb-0 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:border-l-0 group-data-[collapsible=icon]:bg-transparent",
                      isCurrent && "bg-sidebar-accent/50 border-l-primary"
                    )}
                  >
                    {/* 合集项 */}
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        onClick={() => handleCollectionSelect(collection)}
                        className={cn(
                          "flex items-center w-full rounded-lg transition-all duration-200",
                          "hover:bg-sidebar-accent/80",
                          isSelected
                            ? "bg-sidebar-accent text-primary font-medium"
                            : ""
                        )}
                      >
                        <div className="relative flex items-center gap-1.5 flex-1 min-w-0 py-1 pl-3 before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:h-[18px] before:w-[3px] before:rounded-full before:bg-primary before:content-[''] group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:py-0 group-data-[collapsible=icon]:pl-0 group-data-[collapsible=icon]:before:content-none">
                          <div
                            onClick={(e) => toggleCollection(collection.id, e)}
                            className="shrink-0 p-0.5 rounded hover:bg-sidebar-accent cursor-pointer transition-colors group-data-[collapsible=icon]:hidden"
                          >
                            <ChevronRight
                              className={cn(
                                "h-3 w-3 transition-transform duration-200 ease-out",
                                isExpanded && "rotate-90"
                              )}
                            />
                          </div>
                          <Library
                            className={cn(
                              "h-[17px] w-[17px] shrink-0 transition-colors duration-200 group-data-[collapsible=icon]:h-3.5 group-data-[collapsible=icon]:w-3.5",
                              isSelected
                                ? "text-primary"
                                : "text-primary/80"
                            )}
                          />
                          <span
                            className={cn(
                              "truncate text-[14px] leading-5 font-semibold group-data-[collapsible=icon]:hidden",
                              isSelected
                                ? "text-primary"
                                : "text-foreground"
                            )}
                            title={collection.name}
                          >
                            {collection.name}
                          </span>
                          <span
                            className={cn(
                              "ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums group-data-[collapsible=icon]:hidden",
                              isCurrent
                                ? "bg-primary/20 text-primary"
                                : "bg-foreground/[0.07] text-muted-foreground"
                            )}
                          >
                            {collectionFolders.get(collection.id)?.length ?? folderTree.length}
                          </span>
                        </div>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    {/* 合集的文件夹树 - 带动画 */}
                    <div
                      className={cn(
                        "overflow-hidden transition-all duration-300 ease-out group-data-[collapsible=icon]:hidden",
                        isExpanded && folderTree.length > 0
                          ? "max-h-[2000px] opacity-100"
                          : "max-h-0 opacity-0"
                      )}
                    >
                      <div className="pt-0.5">
                        {renderFolderTree(folderTree, collection.id)}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
