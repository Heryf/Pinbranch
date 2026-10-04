/** @type {import('next').NextConfig} */
const nextConfig = {
  // 默认产物目录为 .next；可用环境变量覆盖（本地验证时 .next 被占用可换目录，不影响 Vercel）
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'https',
        hostname: '*.googleusercontent.com',
      },
      {
        protocol: 'https',
        hostname: '*.githubusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'favicon.im',
      },
    ],
    // 启用图片优化缓存（24小时），仅影响 next/image 组件（sidebar logo 等少量图片）
    // BookmarkCard 已改用原生 <img>，不受此限制
    minimumCacheTTL: 86400,
    // 站点 logo 允许配置任意远程地址，因此必须放开 SVG。
    // 但 SVG 可以内嵌脚本，若被渲染成同源文档就是存储型 XSS。
    // 下面两项是 Next.js 官方推荐的配套缓解措施：
    //   - contentDispositionType: attachment  → 强制下载，不在页面内联渲染
    //   - contentSecurityPolicy: sandbox      → 即使被渲染也禁用脚本
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
  experimental: {
    missingSuspenseWithCSRBailout: false,
  },
};

export default nextConfig;
