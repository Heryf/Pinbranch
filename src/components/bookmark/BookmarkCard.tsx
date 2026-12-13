"use client";

import { memo, useState } from 'react'
import { Folder, ExternalLink } from 'lucide-react'

interface BookmarkCardProps {
  /** 书签 id：用于点击时上报访问计数（viewCount），无 id 则不上报 */
  id?: string
  title: string
  url: string
  icon?: string
  description?: string
  isFeatured?: boolean
  collection?: {
    name: string
    slug: string
  }
  folder?: {
    name: string
  }
  /**
   * 搜索结果附带：从根到所在文件夹的完整层级路径。
   * 传入该 prop（即使为空数组）即表示处于「搜索结果」视图，会改为展示路径行；
   * 普通浏览视图不传，因此不会出现路径，避免信息过载。
   */
  folderPath?: { id: string; name: string }[]
}

/**
 * 访问计数上报：navigator.sendBeacon 不阻塞跳转、页面卸载也能送达，
 * 解决「点击后要等请求」的迟滞感；sendBeacon 不可用时降级 keepalive fetch。
 * 任何失败静默忽略，绝不影响打开书签。
 */
function trackBookmarkView(id: string) {
  try {
    const api = `/api/bookmarks/${encodeURIComponent(id)}/view`;
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      navigator.sendBeacon(api);
      return;
    }
    void fetch(api, { method: "POST", keepalive: true }).catch(() => {});
  } catch {
    // 计数失败不影响打开书签
  }
}

function BookmarkCardComponent({
  id,
  title,
  url,
  icon,
  description,
  isFeatured = false,
  collection,
  folder,
  folderPath
}: BookmarkCardProps) {
  const [imageError, setImageError] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const defaultIcon = '/assets/default-icon.svg'

  // 清理 URL 显示，移除 http(s) 和尾部斜杠
  const cleanUrl = url.replace(/^https?:\/\//, '').replace(/\/$/, '')

  // 12-10 排版 B：只保留 14px 标题 + 11px 辅助两档字号。
  // 网址与归属合并为底部一行，描述不再恒占 3 行，消除卡片内多余空白。
  const isSearchView = folderPath !== undefined
  const fullPathText = isSearchView
    ? [collection?.name, ...(folderPath || []).map((segment) => segment.name)]
        .filter(Boolean)
        .join(' › ')
    : ''
  const metaText = isSearchView
    ? fullPathText
    : [collection?.name, folder?.name].filter(Boolean).join(' / ')

  return (
    <div
      onClick={() => {
        if (id) trackBookmarkView(id);
        window.open(url, '_blank');
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`
        cursor-pointer flex items-start ease-out p-4 h-full
        bg-card sketch-card rounded-xl
        ${isFeatured ? 'ring-2 ring-primary' : ''}
      `}
    >
      <div className="relative w-9 h-9 mr-3.5 mt-0.5 flex-shrink-0 rounded-md bg-muted/60">
        {/* 使用原生 img 替代 next/image，避免 Vercel 图片优化配额消耗 */}
        <img
          src={imageError ? defaultIcon : (icon || defaultIcon)}
          alt={title}
          width={36}
          height={36}
          loading="lazy"
          decoding="async"
          className="rounded-md object-contain transition-transform duration-300 w-9 h-9"
          style={{
            transform: isHovered ? 'scale(1.08)' : 'scale(1)',
          }}
          onError={() => setImageError(true)}
        />
        {/* 图标悬停时显示外部链接指示 */}
        <div
          className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-md transition-opacity duration-300 pointer-events-none"
          style={{ opacity: isHovered ? 1 : 0 }}
        >
          <ExternalLink className="w-3.5 h-3.5 text-white" />
        </div>
      </div>

      <div className="flex h-full flex-1 flex-col overflow-hidden min-w-0">
        <div className="flex items-center gap-1.5">
          <h2
            className="text-sm font-semibold line-clamp-2 text-foreground transition-colors duration-300"
            title={title}
          >
            {title}
          </h2>
          {isFeatured && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold bg-primary/15 text-primary shrink-0 border border-primary/30">
              精选
            </span>
          )}
        </div>

        {/* 描述最多 2 行、不设恒高：内容少时不再留一大块空白 */}
        {description && (
          <p
            className="mt-1 text-[11px] text-muted-foreground/80 line-clamp-2 leading-relaxed"
            title={description}
          >
            {description}
          </p>
        )}

        {/* 网址 + 归属合并一行；mt-auto 让底行贴齐，网格内观感整齐 */}
        <div className="mt-auto flex min-w-0 items-center gap-1.5 pt-1.5 text-[11px] text-muted-foreground/55">
          <span className="min-w-0 flex-1 truncate" title={url}>{cleanUrl}</span>
          {metaText && (
            <>
              <span className="shrink-0 opacity-40">/</span>
              <span className="flex min-w-0 max-w-[45%] items-center gap-1 truncate" title={metaText}>
                <Folder className="h-3 w-3 shrink-0 opacity-60" />
                <span className="truncate">{metaText}</span>
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// 使用 React.memo 避免不必要的重渲染（书签列表中通常有几十个卡片）
export const BookmarkCard = memo(BookmarkCardComponent)
