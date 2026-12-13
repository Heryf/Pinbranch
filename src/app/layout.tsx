import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { SessionProvider } from "@/components/providers/SessionProvider";
import { SiteSettingsProvider } from "@/components/providers/SiteSettingsProvider";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";
import { Analytics } from "@/components/analytics/Analytics";
import { Toaster as SonnerToaster } from "sonner";
import type { Metadata, Viewport } from "next";
import { GoogleAnalytics } from "@next/third-parties/google";
import { getSiteConfig, getSettingImageIds } from "@/lib/site-config";
import { resolveFolderColors } from "@/lib/folder-colors";

// 强制动态渲染，确保每次请求都读取最新数据库设置（避免 Vercel 静态化导致设置次日才生效）
export const dynamic = "force-dynamic";
export const revalidate = 0;

// 文档级 color-scheme 声明：告知浏览器/WebView 页面已自行适配深浅色，
// 阻止手机端「强制暗黑」把白色纸张等浅色区域反成黑色（颜色失真根源）
export const viewport: Viewport = {
  colorScheme: "light dark",
};

export const generateMetadata = async (): Promise<Metadata> => {
  // 与 RootLayout 共用 React.cache 去重后的同一份数据，整请求只查一次设置表
  const [config, imageIds] = await Promise.all([getSiteConfig(), getSettingImageIds()]);

  const siteUrl =
    config.siteUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000";
  const faviconId = imageIds.faviconUrl || "";
  const faviconUrl = faviconId ? `/api/images/${faviconId}` : "/favicon/favicon.ico";

  return {
    title: config.websiteName || "Pinbranch",
    description: config.description || "",
    keywords: config.keywords || "",
    metadataBase: new URL(siteUrl),
    alternates: { canonical: siteUrl },
    icons: {
      icon: [{ url: faviconUrl, sizes: "32x32", type: "image/x-icon" }],
    },
  };
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 一次请求内与 generateMetadata 共享数据；图片 ID 也一并首帧直出
  const [config, imageIds] = await Promise.all([getSiteConfig(), getSettingImageIds()]);

  const analyticsMap = {
    googleAnalyticsId: config.googleAnalyticsId || "",
    clarityId: config.clarityId || "",
  };

  // 12-10：全站文件夹配色首帧注入。resolveFolderColors 严格校验自定义 hex，
  // 非法值一律回退默认 classic，绝不把后台原始字符串拼进 CSS。
  const folderColors = resolveFolderColors(
    config.folderColorTheme,
    config.folderColorCustomLight,
    config.folderColorCustomDark
  );

  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('pinbranch-theme')||localStorage.getItem('pintree-theme');if(t!=='light')document.documentElement.classList.add('dark');}catch(e){document.documentElement.classList.add('dark');}})();`,
          }}
        />
      </head>
      <body
        suppressHydrationWarning
        style={
          {
            "--ff-color-light": folderColors.light,
            "--ff-color-dark": folderColors.dark,
          } as React.CSSProperties
        }
      >
        <SiteSettingsProvider value={config} imageIds={imageIds}>
          <ThemeProvider>
            <SessionProvider>{children}</SessionProvider>
            <Toaster />
            <SonnerToaster />
          </ThemeProvider>
        </SiteSettingsProvider>
      </body>
      {process.env.NODE_ENV === "production" && (
        <>
          <Analytics clarityId={analyticsMap.clarityId} />
          {!!analyticsMap.googleAnalyticsId && (
            <GoogleAnalytics gaId={analyticsMap.googleAnalyticsId} />
          )}
        </>
      )}
    </html>
  );
}
