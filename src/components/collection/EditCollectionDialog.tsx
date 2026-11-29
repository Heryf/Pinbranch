"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

interface EditCollectionDialogProps {
  collection: {
    id: string;
    name: string;
    description: string;
    sortOrder: number;
    isPublic: boolean;
  };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdate: () => void;
}

export function EditCollectionDialog({
  collection,
  open,
  onOpenChange,
  onUpdate
}: EditCollectionDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: collection.name,
    description: collection.description,
    sortOrder: collection.sortOrder,
    isPublic: collection.isPublic,
  });

  // 每次打开对话框时，用最新的合集数据重置表单，
  // 避免编辑完 A 合集再打开 B 合集时残留旧值
  useEffect(() => {
    if (open) {
      setFormData({
        name: collection.name,
        description: collection.description,
        sortOrder: collection.sortOrder,
        isPublic: collection.isPublic,
      });
    }
  }, [open, collection]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await fetch(`/api/collections/${collection.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (!response.ok) {
        toast({
          variant: "destructive",
          title: "更新失败",
          description: data.error || "更新合集失败"
        });
        return;
      }

      onOpenChange(false);
      onUpdate?.();

      toast({
        title: "更新成功",
        description: "书签合集已更新"
      });

      if (window.location.pathname.includes('/admin/bookmarks')) {
        router.push(`/admin/bookmarks?collection=${collection.id}`);
      } else {
        router.refresh();
      }
    } catch (error) {
      console.error("Update failed:", error);
      toast({
        variant: "destructive",
        title: "更新失败",
        description: error instanceof Error ? error.message : "更新合集时发生错误"
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(560px,calc(100vw-32px))]">
        <DialogHeader className="shrink-0">
          <DialogTitle>编辑书签合集</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
          {/* 字段滚动区：唯一滚动上下文，footer 常驻可见 */}
          <div className="flex min-h-0 flex-1 flex-col space-y-4 overflow-y-auto overscroll-contain pr-1">
          <div className="space-y-2">
            <Label htmlFor="name">名称</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="输入合集名称"
              disabled={loading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="sortOrder">排序序号</Label>
            <Input
              id="sortOrder"
              type="number"
              value={formData.sortOrder}
              onChange={(e) => setFormData(prev => ({ ...prev, sortOrder: parseInt(e.target.value) || 0 }))}
              placeholder="数字越小排序越靠前"
              disabled={loading}
            />
            <p className="text-xs text-muted-foreground">数字越小，排序越靠前</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">描述</Label>
            <AutoTextarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ 
                  ...prev,
                description: e.target.value.slice(0, 140) 
              }))}
              placeholder="输入合集描述"
              rows={3}
              className="resize-none"
              maxLength={140}
              disabled={loading}
            />
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label>公开访问</Label>
              <p className="text-xs text-muted-foreground">
                关闭后仅管理员登录可见，未登录访客无法访问
              </p>
            </div>
            <Switch
              checked={formData.isPublic}
              onCheckedChange={(checked) => setFormData(prev => ({ ...prev, isPublic: checked }))}
              disabled={loading}
            />
          </div>

          </div>

          <div className="flex shrink-0 justify-end gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              取消
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "保存中..." : "保存"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
