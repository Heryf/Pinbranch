"use client";

/**
 * 书签集文件夹卡片：悬停时三张纸依次展开（纯 CSS 过渡，无 JS 动画库）。
 *
 * 落地说明（相对原规格的适配）：
 * - 图形层严格遵循 pb- 前缀 BEM，容器 132×112、overflow:visible；
 * - 颜色只由 props.color 注入 --pb-folder-color；不传时回退到主题变量
 *   hsl(var(--primary))，不写死任何十六进制色值；
 * - 文字层放在 button 之外的 .pb-folder__meta，保持 button 内只有 6 个图形 span；
 * - 触屏无 hover：点击先加 .is-open 展开 180ms 再执行 onClick；
 * - 桌面 :active 只做 scale(.98)，绝不触发展开。
 */

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { Lock } from "lucide-react";

export interface BookmarkFolderCardProps {
  name: string;
  count: number;
  /** 集合色：任意 CSS 颜色值。不传时回退到主题 primary（CSS 变量派生） */
  color?: string;
  onClick: () => void;
  /** 可选：私密文件夹标记（落地环境适配，不影响 4 个必需 props） */
  isPrivate?: boolean;
}

const PAPER_LINES = [0, 1, 2, 3];

function BookmarkFolderCardInner({
  name,
  count,
  color,
  onClick,
  isPrivate = false,
}: BookmarkFolderCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navigatingRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = () => {
    // 触屏/无 hover 设备：先展开 180ms，再进入文件夹（避免 :active 触发展开会闪）
    const canHover =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover)").matches;

    if (!canHover && !isOpen && !navigatingRef.current) {
      navigatingRef.current = true;
      setIsOpen(true);
      timerRef.current = setTimeout(() => {
        navigatingRef.current = false;
        setIsOpen(false);
        onClick();
      }, 180);
      return;
    }
    onClick();
  };

  const style = {
    "--pb-folder-color": color || "hsl(var(--primary))",
  } as CSSProperties;

  return (
    <div className="pb-folder-item">
      <button
        type="button"
        className={`pb-folder${isOpen ? " is-open" : ""}`}
        aria-label={`${name}，${count} 个书签`}
        onClick={handleClick}
        style={style}
      >
        <span className="pb-folder__tab" aria-hidden="true" />
        <span className="pb-folder__back" aria-hidden="true" />
        <span className="pb-folder__paper pb-folder__paper--1" aria-hidden="true">
          {PAPER_LINES.map((i) => <i key={i} />)}
        </span>
        <span className="pb-folder__paper pb-folder__paper--2" aria-hidden="true">
          {PAPER_LINES.map((i) => <i key={i} />)}
        </span>
        <span className="pb-folder__paper pb-folder__paper--3" aria-hidden="true">
          {PAPER_LINES.map((i) => <i key={i} />)}
        </span>
        <span className="pb-folder__front" aria-hidden="true" />
      </button>

      <div className="pb-folder__meta">
        <span className="pb-folder__name" title={name}>
          {isPrivate && <Lock className="pb-folder__lock" aria-hidden="true" />}
          {name}
        </span>
        <span className="pb-folder__count">{count} 个书签</span>
      </div>
    </div>
  );
}

export const BookmarkFolderCard = memo(BookmarkFolderCardInner);
BookmarkFolderCard.displayName = "BookmarkFolderCard";
