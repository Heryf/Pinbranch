import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { SessionProvider } from "@/components/providers/SessionProvider";
import { SiteSettingsProvider } from "@/components/providers/SiteSettingsProvider";
import { Toaster } from "@/components/ui/toaster";
import "./globals.css";
import { Analytics } from "@/components/analytics/Analytics";
import { Toaster as SonnerToaster } from "sonner";
import type { Metadata } from "next";
import { GoogleAnalytics } from "@next/third-parties/google";
import { getSiteConfig, getSettingImageIds } from "@/lib/site-config";

// 强制动态渲染，确保每次请求都读取最新数据库设置（避免 Vercel 静态化导致设置次日才生效）
export const dynamic = "force-dynamic";
export const revalidate = 0;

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

  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('pinbranch-theme')||localStorage.getItem('pintree-theme');if(t!=='light')document.documentElement.classList.add('dark');}catch(e){document.documentElement.classList.add('dark');}})();`,
          }}
        />
      </head>
      <body suppressHydrationWarning>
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
