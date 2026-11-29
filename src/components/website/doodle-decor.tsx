/**
 * 涂鸦装饰层：少量手绘/像素元素点缀页面背景。
 * 纯静态 SVG、pointer-events-none，不参与交互与布局，暗色模式下颜色自动跟随主题墨色。
 */
export function DoodleDecor() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* 回形针（右上，微旋转） */}
      <svg
        className="absolute -top-2 right-[7%] w-14 h-24 text-foreground/15 rotate-12"
        viewBox="0 0 64 96"
        fill="none"
      >
        <path
          d="M20 26 v38 a12 12 0 0 0 24 0 V20 a16 16 0 0 0 -32 0 v46"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>

      {/* 手绘波浪线（左侧中部） */}
      <svg
        className="absolute top-[36%] left-[3%] w-24 h-8 text-foreground/15"
        viewBox="0 0 96 32"
        fill="none"
      >
        <path
          d="M6 16 Q14 4 22 16 T38 16 T54 16 T70 16 T86 16"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      {/* 8-bit 像素星（右下，像素风点缀） */}
      <svg
        className="absolute bottom-[9%] right-[4%] w-14 h-14 text-foreground/15"
        viewBox="0 0 14 14"
        fill="currentColor"
        shapeRendering="crispEdges"
      >
        <rect x="6" y="0" width="2" height="2" />
        <rect x="6" y="12" width="2" height="2" />
        <rect x="0" y="6" width="2" height="2" />
        <rect x="12" y="6" width="2" height="2" />
        <rect x="6" y="2" width="2" height="10" />
        <rect x="2" y="6" width="10" height="2" />
        <rect x="4" y="4" width="6" height="6" />
      </svg>

      {/* 像素十字（左下小点缀） */}
      <svg
        className="absolute bottom-[22%] left-[6%] w-7 h-7 text-foreground/12"
        viewBox="0 0 10 10"
        fill="currentColor"
        shapeRendering="crispEdges"
      >
        <rect x="4" y="0" width="2" height="10" />
        <rect x="0" y="4" width="10" height="2" />
      </svg>

      {/* 空心圆圈（左上小点缀） */}
      <svg
        className="absolute top-[12%] left-[9%] w-6 h-6 text-foreground/12"
        viewBox="0 0 24 24"
        fill="none"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" />
      </svg>
    </div>
  );
}
