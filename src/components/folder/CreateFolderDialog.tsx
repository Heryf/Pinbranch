"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  buildFolderOptions,
  getFolderDepth,
  MAX_FOLDER_DEPTH,
} from "@/lib/utils/folder-tree";

interface Folder {
  id: string;
  name: string;
  parentId?: string | null;
}

interface CreateFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  currentFolderId?: string;
  /** 创建成功回调，携带新文件夹的关键信息，便于调用方立即乐观插入 UI */
  onSuccess?: (createdFolder?: OptimisticFolder) => void;
}

/** 乐观更新所需的最小文件夹信息 */
export interface OptimisticFolder {
  id: string;
  name: string;
  icon?: string;
  isPublic: boolean;
  sortOrder: number;
  parentId: string | null;
}

export function CreateFolderDialog({
  open,
  onOpenChange,
  collectionId,
  currentFolderId,
  onSuccess
}: CreateFolderDialogProps) {
  const [loading, setLoading] = useState(false);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [formData, setFormData] = useState({
    name: "",
    isPublic: true,
    password: "",
    parentId: currentFolderId || "root",
  });

  // 获取当前集合的全部文件夹（含所有层级），否则深层文件夹无法作为父级被选择
  useEffect(() => {
    if (collectionId && open) {
      fetchFolders();
    }
  }, [collectionId, open]);

  const fetchFolders = async () => {
    try {
      const response = await fetch(
        `/api/collections/${collectionId}/folders?all=true`,
        { cache: 'no-store' }
      );
      const data = await response.json();
      setFolders(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to get folder.", error);
      setFolders([]);
    }
  };

  // 展平为带层级缩进的下拉选项
  const folderOptions = useMemo(() => buildFolderOptions(folders), [folders]);

  // 选中父级的层级 → 新文件夹将处于的层级
  const parentDepth = useMemo(() => {
    if (formData.parentId === "root") return 0;
    return getFolderDepth(folders, formData.parentId);
  }, [folders, formData.parentId]);

  const newDepth = parentDepth + 1;
  const depthExceeded = parentDepth >= MAX_FOLDER_DEPTH;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (depthExceeded) return;
    setLoading(true);

    try {
      const response = await fetch("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          collectionId,
          parentId: formData.parentId === "root" ? null : formData.parentId
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "创建失败");
      }

      // 乐观更新：把新文件夹回传给调用方立即渲染，避免等待列表接口往返造成"创建后迟迟不显示"
      const created = await response.json().catch(() => null);
      const optimisticFolder: OptimisticFolder | undefined = created
        ? {
            id: created.id,
            name: created.name,
            icon: created.icon ?? undefined,
            isPublic: !!created.isPublic,
            sortOrder: created.sortOrder ?? 0,
            parentId: created.parentId ?? null,
          }
        : undefined;

      onOpenChange(false);
      onSuccess?.(optimisticFolder);

      setFormData({
        name: "",
        isPublic: true,
        password: "",
        parentId: currentFolderId || "root",
      });
    } catch (error) {
      console.error("Failed to create folder:", error);
      alert(error instanceof Error ? error.message : "创建文件夹失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新建文件夹</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>名称</Label>
            <Input
              value={formData.name}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, name: e.target.value }))
              }
              required
            />
          </div>

          <div className="space-y-2">
            <Label>父文件夹</Label>
            <Select
              value={formData.parentId}
              onValueChange={(value) =>
                setFormData((prev) => ({ ...prev, parentId: value }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="选择父文件夹" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="root">根目录</SelectItem>
                {folderOptions.map((option) => (
                  <SelectItem
                    key={option.id}
                    value={option.id}
                    disabled={option.atLimit}
                  >
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {depthExceeded
                ? `已达层级上限（最多 ${MAX_FOLDER_DEPTH} 层），请选择更上层的文件夹`
                : `新文件夹将位于第 ${newDepth} 层（最多 ${MAX_FOLDER_DEPTH} 层）`}
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button type="submit" disabled={loading || depthExceeded}>
              {loading ? "创建中..." : "创建"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
