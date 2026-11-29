import { useState, useEffect, useCallback } from 'react';
import { getSettingImages } from '@/actions/get-setting-image';
import { useServerSettingImageId } from '@/components/providers/SiteSettingsProvider';
import { subscribeSync } from '@/lib/client/data-sync';

type Image = {
  id: string;
  url: string;
};

// v2 前缀主动弃用旧缓存；实时性由 data-sync 保证，缓存只负责首帧秒开
const IMG_CACHE_TTL = 30 * 1000;
const IMG_CACHE_PREFIX = 'pinbranch_img_v2_';
const LEGACY_PREFIXES = ['pintree_img_', 'pinbranch_img_v2_'];

function getImgCache(key: string): string[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${IMG_CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (Date.now() - entry.ts > IMG_CACHE_TTL) {
      sessionStorage.removeItem(`${IMG_CACHE_PREFIX}${key}`);
      return null;
    }
    return entry.ids;
  } catch {
    return null;
  }
}

function setImgCache(key: string, ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      `${IMG_CACHE_PREFIX}${key}`,
      JSON.stringify({ ids, ts: Date.now() })
    );
  } catch {
    // ignore
  }
}

function clearImgCache() {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && LEGACY_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export const useSettingImages = (settingKey: string) => {
  // 服务端首帧直出的图片 ID：有值时无需等待 server action，Logo 不闪骨架
  const serverImageId = useServerSettingImageId(settingKey);
  const initialImages: Image[] = serverImageId
    ? [{ id: serverImageId, url: `/api/images/${serverImageId}` }]
    : [];

  const [imagesData, setImagesData] = useState<Image[]>(initialImages);
  const [isLoading, setIsLoading] = useState(!serverImageId);
  const [error, setError] = useState<string | null>(null);

  const fetchImages = useCallback(
    async (force = false) => {
      if (!force) {
        const cachedIds = getImgCache(settingKey);
        if (cachedIds) {
          setImagesData(cachedIds.map((id) => ({ id, url: `/api/images/${id}` })));
          setIsLoading(false);
          try {
            const result = await getSettingImages(settingKey);
            if (result.success) {
              const ids = result.imageIds || [];
              setImagesData(ids.map((id: string) => ({ id, url: `/api/images/${id}` })));
              setImgCache(settingKey, ids);
              setError(null);
            }
          } catch {
            /* ignore */
          }
          return;
        }
        // 服务端已给首帧数据，后台静默校验即可
        if (serverImageId) {
          try {
            const result = await getSettingImages(settingKey);
            if (result.success) {
              const ids = result.imageIds || [];
              setImagesData(ids.map((id: string) => ({ id, url: `/api/images/${id}` })));
              setImgCache(settingKey, ids);
            }
          } catch {
            /* ignore */
          } finally {
            setIsLoading(false);
          }
          return;
        }
      }

      try {
        const result = await getSettingImages(settingKey);
        if (result.success) {
          const ids = result.imageIds || [];
          setImagesData(ids.map((id: string) => ({ id, url: `/api/images/${id}` })));
          setImgCache(settingKey, ids);
          setError(null);
        } else {
          setImagesData([]);
          setError(result.error || 'Get setting images failed');
        }
      } catch (err) {
        setImagesData([]);
        setError(err instanceof Error ? err.message : 'Get setting images failed');
      } finally {
        setIsLoading(false);
      }
    },
    [settingKey, serverImageId]
  );

  useEffect(() => {
    void fetchImages();

    // 设置/图片变更（本标签页、其他标签页、其他设备）立即强制重拉
    const unsubscribe = subscribeSync((scope) => {
      if (scope === 'content') return;
      clearImgCache();
      void fetchImages(true);
    });

    return unsubscribe;
  }, [fetchImages]);

  return {
    images: imagesData,
    isLoading,
    error,
  };
};
