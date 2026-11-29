/**
 * 站点配置（服务端单例读取）
 *
 * 用 React.cache 在一次请求内去重：generateMetadata 与 RootLayout 共用同一份
 * 设置数据，避免原先每次请求重复执行「检查表是否存在 + 多次 findMany」的
 * 3~4 次数据库往返 —— 这是首屏 TTFB 的主要开销之一。
 *
 * 同时把这份数据透传给客户端 Provider，让首帧 HTML 就带上后台自定义站名，
 * 消除「先闪 Pintree / 默认值，再切换成自定义站名」的闪屏。
 */
import { cache } from 'react';
import { prisma } from '@/lib/prisma';
import { defaultSettings } from '@/lib/defaultSettings';

export type SiteConfig = Record<string, string>;

const DEFAULTS: SiteConfig = Object.fromEntries(
  defaultSettings.map((s) => [s.key, String(s.value ?? '')])
);

/** 单次请求内只查一次数据库；表未初始化或数据库不可用时回退默认值 */
export const getSiteConfig = cache(async (): Promise<SiteConfig> => {
  try {
    const rows = await prisma.siteSetting.findMany({
      select: { key: true, value: true },
    });
    const result: SiteConfig = { ...DEFAULTS };
    for (const row of rows) {
      // 只透传 defaultSettings 声明过的键：既缩小首帧数据，也不把历史遗留
      // 或越权写入的脏 key 暴露到客户端
      if (row.key in result) result[row.key] = row.value ?? '';
    }
    return result;
  } catch (error) {
    console.error('getSiteConfig failed, fallback to defaults:', error);
    return { ...DEFAULTS };
  }
});

/** 站点图片 ID（logo / favicon / ogImage），同样按请求去重，供首帧直出 */
export const getSettingImageIds = cache(async (): Promise<Record<string, string>> => {
  try {
    const rows = await prisma.siteSetting.findMany({
      where: { key: { in: ['logoUrl', 'faviconUrl', 'ogImage'] } },
      select: {
        key: true,
        images: { select: { imageId: true }, take: 1 },
      },
    });
    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.images[0]?.imageId ?? '';
    }
    return result;
  } catch {
    return {};
  }
});
