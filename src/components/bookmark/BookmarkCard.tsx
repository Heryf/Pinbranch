"use client";

import { memo, useState } from 'react'
import { Folder, ExternalLink } from 'lucide-react'

interface BookmarkCardProps {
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

function BookmarkCardComponent({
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

  // 搜索结果视图：拼接「合集名 › 一级 › 二级」完整路径，供用户定位
  const isSearchView = folderPath !== undefined
  const fullPathText = isSearchView
    ? [collection?.name, ...(folderPath || []).map((segment) => segment.name)]
        .filter(Boolean)
        .join(' › ')
    : ''

  return (
    <div
      onClick={() => window.open(url, '_blank')}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`
        cursor-pointer flex items-center transition-all duration-300 ease-out p-4
        bg-card/60 border border-border/60
        rounded-xl hover:bg-card hover:border-border
        hover:shadow-lg hover:shadow-black/5 hover:-translate-y-0.5
        ${isFeatured ? 'border-2 border-primary/60 ring-1 ring-primary/20' : ''}
      `}
    >
      <div className="relative w-9 h-9 mr-3.5 flex-shrink-0">
        {/* 使用原生 img 替代 next/image，避免 Vercel 图片优化配额消耗 */}
        <img
          src={imageError ? defaultIcon : (icon || defaultIcon)}
          alt={title}
          width={36}
          height={36}
          loading="lazy"
          decoding="async"
          className="rounded-lg object-cover transition-transform duration-300 w-9 h-9"
          style={{
            transform: isHovered ? 'scale(1.08)' : 'scale(1)',
          }}
          onError={() => setImageError(true)}
        />
        {/* 图标悬停时显示外部链接指示 */}
        <div
          className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-lg transition-opacity duration-300 pointer-events-none"
          style={{ opacity: isHovered ? 1 : 0 }}
        >
          <ExternalLink className="w-3.5 h-3.5 text-white" />
        </div>
      </div>

      <div className="flex flex-col overflow-hidden flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <h2
            className="text-sm font-semibold mb-0.5 truncate text-foreground transition-colors duration-300"
            title={title}
          >
            {title}
          </h2>
          {isFeatured && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-primary/10 text-primary shrink-0">
              精选
            </span>
          )}
        </div>

        {description && (
          <p
            className="text-xs text-muted-foreground/80 mb-1 line-clamp-1 leading-relaxed"
            title={description}
          >
            {description}
          </p>
        )}

        <p
          className="text-xs text-muted-foreground/60 truncate leading-relaxed"
          title={url}
        >
          {cleanUrl}
        </p>

        {isSearchView ? (
          fullPathText && (
            <div
              className="mt-1.5 text-[11px] text-muted-foreground/50 flex items-center min-w-0"
              title={fullPathText}
            >
              <Folder className="w-3 h-3 mr-1 opacity-60 shrink-0" />
              <span className="truncate">{fullPathText}</span>
            </div>
          )
        ) : (
          (collection || folder) && (
            <div className="mt-1.5 text-[11px] text-muted-foreground/50 flex items-center">
              {collection && (
                <span className="inline-flex items-center">
                  {collection.name}
                </span>
              )}
              {folder && (
                <>
                  <span className="mx-1 opacity-50">/</span>
                  <span className="inline-flex items-center">
                    <Folder className="w-3 h-3 mr-0.5 opacity-60" />
                    {folder.name}
                  </span>
                </>
              )}
            </div>
          )
        )}
      </div>
    </div>
  )
}

// 使用 React.memo 避免不必要的重渲染（书签列表中通常有几十个卡片）
export const BookmarkCard = memo(BookmarkCardComponent)
