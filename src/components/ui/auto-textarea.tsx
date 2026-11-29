"use client";

import * as React from "react";
import { Textarea } from "@/components/ui/textarea";

/**
 * 自适应增高文本域：
 * - 高度随内容自动增长（单一滚动原则：弹窗内不叠加滚动条）；
 * - 超过 max-h 120px 后才允许内部滚动；
 * - 值由外部受控时（编辑回填）也能正确撑开。
 */
export function AutoTextarea({
  value,
  className,
  maxHeight = 120,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { value?: string; maxHeight?: number }) {
  const ref = React.useRef<HTMLTextAreaElement | null>(null);

  const resize = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [maxHeight]);

  React.useEffect(() => {
    resize();
  }, [value, resize]);

  return (
    <Textarea
      ref={ref}
      value={value}
      onInput={resize}
      className={`resize-none overflow-y-auto ${className || ""}`}
      style={{ maxHeight }}
      {...props}
    />
  );
}
