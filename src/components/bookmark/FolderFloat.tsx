'use client';

/**
 * 书签文件夹卡片 —— 12-13(c) 改用参考站 SVG 结构（5 个 rect / viewBox 0 0 100 80）。
 *
 * 打开动画 100% 由 folder-float.css 的 :hover 驱动：前板 scaleY(0.6) 压扁让位、
 * 两张纸 y=12 / y=22 露出、整卡 translateY(-5px)，零 JS、零动画库、零外部资源。
 * SVG 坐标固定，尺寸由 --ff-w 等比缩放，因此大小卡片共用同一套动画，无需 sm 覆盖。
 *
 * 保留的既有能力：
 * 1. 最外层在有 href 时渲染 <a>、无 href 时渲染 <div>，避免额外 DOM；
 * 2. href 做协议白名单，阻断 javascript: / data: 等危险 URL；
 * 3. 点击进文件夹的导航由接入层 BookmarkGrid 用 <button> 处理，维持纯 SPA、不改 URL；
 * 4. style 可覆盖 --ff-w 适配网格列宽；className 保留 folder-float--sm 兼容；
 * 5. 全站配色仍由 RootLayout 注入的 --ff-color-light / --ff-color-dark 驱动。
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
  const cls = ["folder-float", "folder-card", className].filter(Boolean).join(" ");
  const safeHref = typeof href === "string" && isSafeHref(href) ? href : undefined;

  // 参考站 createFolderCard 的 SVG 原文，5 个 rect 的 x/y/width/height 一字未改
  const inner: ReactNode = (
    <>
      <div className="ff-icon">
        <svg viewBox="0 0 100 80" className="folder__svg" aria-hidden="true">
          <rect x="0" y="0" width="100" height="80" className="folder__back"></rect>
          <rect x="15" y="8" width="70" height="60" className="paper-1"></rect>
          <rect x="10" y="18" width="80" height="50" className="paper-2"></rect>
          <rect x="0" y="10" width="100" height="70" className="folder__front"></rect>
          <rect x="0" y="10" width="100" height="70" className="folder__front right"></rect>
        </svg>
      </div>
      <div className="ff-caption">
        <span className="lab">{label}</span>
        {sub ? <span className="ff-sub">{sub}</span> : null}
      </div>
    </>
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
