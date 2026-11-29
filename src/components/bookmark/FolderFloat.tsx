'use client';

/**
 * 书签文件夹「悬停开盖」动态图标卡片。
 *
 * 动画 100% 由 folder-float.css 的 :hover 驱动：本文件不含任何 JS 状态、
 * 事件监听、定时器或动画库，可在 map() 中渲染 50+ 实例而不增加 JS 开销。
 *
 * 落地适配（不改变提示词要求的四层 class 结构）：
 * 1. 最外层在有 href 时渲染 <a>、无 href 时渲染 <div>，用动态标签实现
 *    「有 href 可跳转」，避免额外再包一层 DOM；
 * 2. href 做协议白名单，阻断 javascript: / data: 等危险 URL（安全加固）；
 * 3. 点击进文件夹的导航不放在本组件内（保持零事件），由接入层
 *    BookmarkGrid 用 <button> 包裹处理，且维持纯 SPA、不改 URL；
 * 4. style 可覆盖 --ff-w / --ff-h 以适配不同网格列宽，默认 260x196 不变。
 */
import type { CSSProperties, ReactNode } from "react";
import "./folder-float.css";

export interface FolderFloatProps {
  label: string;
  sub?: string;
  href?: string;
  className?: string;
  style?: CSSProperties;
}

/** 只放行 http/https、站内绝对路径与页内锚点；协议相对 //host 也拒绝 */
function isSafeHref(href: string): boolean {
  const v = href.trim();
  if (!v) return false;
  if (v.startsWith("#")) return true;
  if (v.startsWith("/")) return !v.startsWith("//");
  return /^https?:\/\//i.test(v);
}

export default function FolderFloat({
  label,
  sub,
  href,
  className,
  style,
}: FolderFloatProps) {
  const cls = ["folder-float", className].filter(Boolean).join(" ");
  const safeHref = typeof href === "string" && isSafeHref(href) ? href : undefined;

  // 严格四层：folder-float > ff-folder > ff-back / ff-paper / ff-front > lab / ff-sub
  const inner: ReactNode = (
    <div className="ff-folder">
      <span className="ff-back" aria-hidden="true" />
      <span className="ff-paper" aria-hidden="true" />
      <span className="ff-front">
        <span className="lab">{label}</span>
        {sub ? <span className="ff-sub">{sub}</span> : null}
      </span>
    </div>
  );

  if (safeHref) {
    return (
      <a className={cls} href={safeHref} style={style} aria-label={label}>
        {inner}
      </a>
    );
  }

  return (
    <div className={cls} style={style}>
      {inner}
    </div>
  );
}
