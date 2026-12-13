"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Plus, Settings, Sun, Moon, ListPlus } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import CreateBookmarkDialogGlobal from "@/components/bookmark/CreateBookmarkDialogGlobal";
import BatchCreateBookmarkDialog from "@/components/bookmark/BatchCreateBookmarkDialog";
import { publishUpdate } from "@/lib/client/data-sync";

interface HeaderProps {
  selectedCollectionId?: string;
  currentFolderId?: string | null;
  onBookmarkAdded?: () => void;
  onNavigateToFolder?: (folderId: string | null) => void;
}

export function Header({
  selectedCollectionId,
  currentFolderId,
  onBookmarkAdded,
  onNavigateToFolder
}: HeaderProps) {
  const { data: session } = useSession();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [batchDialogOpen, setBatchDialogOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const handleSuccess = async (newBookmarkFolderId?: string) => {
    setDialogOpen(false);

    // 内容变更广播：本页与同浏览器其他标签页立即刷新，其他设备走版本轮询
    void publishUpdate('content');

    if (
      (newBookmarkFolderId && newBookmarkFolderId === currentFolderId) ||
      (!newBookmarkFolderId && !currentFolderId)
    ) {
      if (onBookmarkAdded) {
        await onBookmarkAdded();
      }
    }

    const targetFolderId = newBookmarkFolderId || currentFolderId;

    // 切到目标文件夹：SPA 纯客户端切换，不修改 URL
    if (targetFolderId && targetFolderId !== currentFolderId) {
      if (onNavigateToFolder) {
        onNavigateToFolder(targetFolderId);
      }
    }
  };

  return (
    // 三列 grid：左右 minmax(0,1fr) 等分，中间 auto 留空。右侧按钮增减不会推动左侧 logo/站名。
    // 用 minmax(0,1fr) 而非 1fr：1fr 等价 minmax(auto,1fr)，其 min-content 会把 grid 轨道撑宽，
    // 在 375px 手机上与搜索栏一起把整页撑到 ~496px；桌面宽度充足时表现与 1fr 完全一致。
    <header className="grid h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-b-2 border-border/70 bg-background px-4">
      {/* 左侧：SidebarTrigger */}
      <div className="flex items-center gap-4 justify-self-start">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="h-4" />
      </div>
      
      {/* 中间：标题区域 - 留空（站点 logo/名称在 sidebar 内，不受本行按钮数量影响） */}
      <div className="flex items-center justify-center" aria-hidden="true" />

      {/* 右侧：操作按钮，列宽固定，按钮增减不改变左右列位置 */}
      <div className="flex items-center gap-2 justify-self-end">
        {session && (
          <>
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setDialogOpen(true)}
            >
              <Plus className="h-4 w-4 mr-2" />
              新建书签
            </Button>
            {/* H2：与「新建书签」并列的批量添加入口，不影响文件导入链路 */}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setBatchDialogOpen(true)}
            >
              <ListPlus className="h-4 w-4 mr-2" />
              批量添加
            </Button>
          </>
        )}
        <Button asChild variant="outline" size="sm">
          <Link href="/admin/collections" aria-label="Admin">
            <Settings className="h-4 w-4" />
          </Link>
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "切换到亮色模式" : "切换到暗色模式"}
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>
      </div>

      <CreateBookmarkDialogGlobal
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        defaultCollectionId={selectedCollectionId || ""}
        defaultFolderId={currentFolderId || undefined}
        onSuccess={handleSuccess}
      />
      <BatchCreateBookmarkDialog
        open={batchDialogOpen}
        onOpenChange={setBatchDialogOpen}
        defaultCollectionId={selectedCollectionId || ""}
        defaultFolderId={currentFolderId || undefined}
        onSuccess={handleSuccess}
      />
    </header>
  );
}
