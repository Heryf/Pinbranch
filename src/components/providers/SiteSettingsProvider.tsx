"use client";

import { createContext, useContext } from "react";

/**
 * 把服务端在首帧就取好的站点设置透传给所有客户端组件。
 * useSettings 会以此为初始值，避免 useEffect 里才发起 fetch 造成的
 * 「默认值 → 自定义值」闪屏，同时省掉一次首屏 API 往返。
 */
const SiteSettingsContext = createContext<Record<string, string>>({});
const SiteImagesContext = createContext<Record<string, string>>({});

export function SiteSettingsProvider({
  value,
  imageIds,
  children,
}: {
  value: Record<string, string>;
  imageIds?: Record<string, string>;
  children: React.ReactNode;
}) {
  return (
    <SiteSettingsContext.Provider value={value}>
      <SiteImagesContext.Provider value={imageIds || {}}>
        {children}
      </SiteImagesContext.Provider>
    </SiteSettingsContext.Provider>
  );
}

export function useServerSettings() {
  return useContext(SiteSettingsContext);
}

export function useServerSettingImageId(key: string) {
  return useContext(SiteImagesContext)[key] || "";
}
