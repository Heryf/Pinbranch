"use client";

import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Lock } from "lucide-react";
import {
  buildFolderOptions,
  getDescendantIds,
  getFolderDepth,
  getSubtreeHeight,
  resolveFolderDepthFromSettings,
} from "@/lib/utils/folder-tree";
import { useSettings } from "@/hooks/use-settings";

interface Folder {
  id: string;
  name: string;
  icon?: string;
  isPublic?: boolean;
  password?: string;
  sortOrder: number;
  parentId?: string | null;
}

interface EditFolderDialogProps {
  folder: Folder;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  collectionId: string;
}

export function EditFolderDialog({
  folder,
  open,
  onOpenChange,
  onSuccess,
  collectionId
}: EditFolderDialogProps) {
  const [loading, setLoading] = useState(false);
  const [folders, setFolders] = useState<Folder[]>([]);

  const initialFormData = {
    name: "",
    icon: "",
    isPrivate: false,
    password: "",
    sortOrder: 0,
    parentId: "root"
  };

  const [formData, setFormData] = useState(initialFormData);

  // 打开对话框时加载该合集的全部文件夹（含所有层级），供父文件夹选择
  useEffect(() => {
    if (collectionId && open) {
      fetchFolders();
    }
  }, [collectionId, open]);

  useEffect(() => {
    if (folder && open) {
      // 数据库中 isPublic=true 表示公开；isPublic=false 表示私密
      // 前端 UI：isPrivate=true 表示启用密码保护（对应 isPublic=false）
      // 注意：isPublic 缺失时按「公开」处理，避免开关被误置为开启
      setFormData({
        name: folder.name || "",
        icon: folder.icon || "",
        isPrivate: folder.isPublic === false,
        password: folder.password || "",
        sortOrder: typeof folder.sortOrder === 'number' ? folder.sortOrder : 0,
        parentId: folder.parentId || "root",
      });
    }
  }, [folder, open]);

  const fetchFolders = async () => {
    try {
      const response = await fetch(
        `/api/collections/${collectionId}/folders?all=true`,
        { cache: 'no-store' }
      );
      const data = await response.json();
      setFolders(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Failed to get folders:", error);
      setFolders([]);
    }
  };

  // 后台功能设置中的目录层级上限（默认 3 层，硬上限 5 层）
  const { settings: featureSettings } = useSettings("feature");
  const maxDepth = resolveFolderDepthFromSettings(featureSettings);

  // 父文件夹选项：排除「自身 + 全部后代」，避免形成循环引用
  const folderOptions = useMemo(() => {
    if (!folder?.id) return [];
    const excludeIds = new Set<string>([
      folder.id,
      ...getDescendantIds(folders, folder.id),
    ]);
    return buildFolderOptions(folders, excludeIds, maxDepth);
  }, [folders, folder, maxDepth]);

  // 目标父级深度（根目录 = 0）
  const parentDepth = useMemo(() => {
    if (formData.parentId === "root") return 0;
    return getFolderDepth(folders, formData.parentId);
  }, [folders, formData.parentId]);

  // 被移动子树的高度（自身算 1 层），用于判断搬过去之后会不会超限
  const subtreeHeight = useMemo(() => {
    if (!folder?.id) return 1;
    return getSubtreeHeight(folders, folder.id);
  }, [folders, folder]);

  const deepestAfterMove = parentDepth + subtreeHeight;
  const depthExceeded = deepestAfterMove > maxDepth;

  // 接口出于安全考虑不返回密码明文，用「当前是否私密」推断是否已设置过密码
  const hadPassword = folder?.isPublic === false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (depthExceeded) return;
    setLoading(true);

    try {
      // 当启用私密访问时，isPublic=false；否则 isPublic=true
      const isPublic = !formData.isPrivate;

      const payload: Record<string, unknown> = {
        name: formData.name,
        icon: formData.icon,
        isPublic,
        sortOrder: formData.sortOrder,
        parentId: formData.parentId === "root" ? null : formData.parentId,
      };

      if (!formData.isPrivate) {
        // 关闭私密访问：清空密码
        payload.password = null;
      } else if (formData.password) {
        // 仅在用户实际输入新密码时才提交，避免把已有密码误清空
        payload.password = formData.password;
      }
      // 私密且未输入新密码 → 不传 password 字段，后端保持原值不变

      const response = await fetch(`/api/folders/${folder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `更新文件夹失败: ${response.status}`);
      }

      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      console.error("Update folder failed:", error);
      alert(error instanceof Error ? error.message : "更新文件夹失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(560px,calc(100vw-32px))]">
        <DialogHeader className="shrink-0">
          <DialogTitle>编辑文件夹</DialogTitle>
          <DialogDescription>
            修改文件夹属性和设置
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          {/* 字段滚动区：唯一滚动上下文，footer 常驻可见 */}
          <div className="flex min-h-0 flex-1 flex-col space-y-4 overflow-y-auto overscroll-contain pr-1">
          <div className="space-y-2">
            <Label>名称</Label>
            <Input
              value={formData.name || ""}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, name: e.target.value }))
              }
              required
            />
          </div>

          <div className="space-y-2">
            <Label>图标地址</Label>
            <Input
              value={formData.icon}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, icon: e.target.value }))
              }
              placeholder="https://example.com/icon.png"
            />
          </div>

          <div className="space-y-2">
            <Label>排序序号</Label>
            <Input
              type="number"
              value={formData.sortOrder}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, sortOrder: parseInt(e.target.value) }))
              }
            />
            <p className="text-xs text-muted-foreground">数字越小，排序越靠前</p>
          </div>

          {/* 私密访问开关 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-muted-foreground" />
                <Label>私密访问</Label>
              </div>
              <Switch
                checked={formData.isPrivate}
                onCheckedChange={(checked) =>
                  setFormData((prev) => ({ ...prev, isPrivate: checked }))
                }
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {formData.isPrivate 
                ? "启用后，访问该文件夹需要输入密码验证" 
                : "关闭后，文件夹可正常公开访问"}
            </p>
          </div>

          {/* 密码输入框 - 仅当启用私密访问时显示 */}
          {formData.isPrivate && (
            <div className="space-y-2">
              <Label>访问密码</Label>
              <Input
                type="password"
                value={formData.password}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, password: e.target.value }))
                }
                placeholder={hadPassword ? "已设置密码，留空保持不变" : "设置访问密码"}
              />
              <p className="text-xs text-muted-foreground">
                {hadPassword ? "留空则保持原有密码不变" : "设置密码后，访问该文件夹需输入密码验证"}
              </p>
            </div>
          )}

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
                ? `移动后最深层级将达到第 ${deepestAfterMove} 层，超出上限（最多 ${maxDepth} 层）`
                : subtreeHeight > 1
                  ? `移动后该文件夹位于第 ${parentDepth + 1} 层，其子层级最深第 ${deepestAfterMove} 层（上限 ${maxDepth} 层）`
                  : `移动后该文件夹位于第 ${parentDepth + 1} 层（最多 ${maxDepth} 层）`}
            </p>
          </div>

          </div>

          <div className="flex shrink-0 justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button type="submit" disabled={loading || depthExceeded}>
              {loading ? "保存中..." : "保存"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
