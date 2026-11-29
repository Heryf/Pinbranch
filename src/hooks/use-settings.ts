import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { defaultSettings } from '@/lib/defaultSettings';
import { useServerSettings } from '@/components/providers/SiteSettingsProvider';
import { subscribeSync, publishUpdate } from '@/lib/client/data-sync';

interface Setting {
  value: any;
  type: string;
  group: string;
  description?: string;
}

// 缓存仅用于「秒开」：真正的实时性由 data-sync 的推送 + 版本轮询保证。
// v2 前缀主动弃用旧缓存，避免旧值（例如 Pintree 默认站名）继续闪现。
const SETTINGS_CACHE_TTL = 30 * 1000;
const SETTINGS_CACHE_PREFIX = 'pinbranch_settings_v2_';
const LEGACY_PREFIXES = ['pintree_settings_', 'pinbranch_settings_v2_'];

function getSettingsCache(cacheKey: string): Record<string, any> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(`${SETTINGS_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (Date.now() - entry.ts > SETTINGS_CACHE_TTL) {
      sessionStorage.removeItem(`${SETTINGS_CACHE_PREFIX}${cacheKey}`);
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

function setSettingsCache(cacheKey: string, data: Record<string, any>) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      `${SETTINGS_CACHE_PREFIX}${cacheKey}`,
      JSON.stringify({ data, ts: Date.now() })
    );
  } catch {
    // ignore (quota exceeded)
  }
}

function clearSettingsCache() {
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

/** 从服务端首帧数据里挑出指定分组，保证 SSR 与客户端首帧完全一致（不闪屏） */
function pickGroup(all: Record<string, any>, group?: string): Record<string, any> {
  const keys = new Set(
    defaultSettings
      .filter((setting) => !group || setting.group === group)
      .map((setting) => setting.key)
  );
  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(all)) {
    if (keys.has(key)) result[key] = value;
  }
  return result;
}

/**
 * 主动通知所有标签页/组件设置已更新。
 * 旧实现用 sessionStorage.setItem 触发 storage 事件 —— 该事件不会跨标签页，
 * 因此其他标签页只能等 30 秒 TTL 过期，表现为「间歇性同步延迟」。
 */
export function notifySettingsUpdated() {
  clearSettingsCache();
  void publishUpdate('settings');
}

export function useSettings(group?: string) {
  const serverSettings = useServerSettings();
  const initial = useMemo(() => pickGroup(serverSettings, group), [serverSettings, group]);
  const hasServerData = Object.keys(initial).length > 0;

  const [settings, setSettings] = useState<Record<string, any>>(initial);
  const [loading, setLoading] = useState(!hasServerData);

  const cacheKey = group || 'all';

  const loadSettings = useCallback(
    async (force = false) => {
      const url = `/api/settings${group ? `?group=${group}` : ''}`;

      const refresh = async (silent: boolean) => {
        try {
          const response = await fetch(url, { cache: 'no-store' });
          if (!response.ok) throw new Error('Load settings failed');
          const data = await response.json();
          setSettings(data);
          setSettingsCache(cacheKey, data);
        } catch (error) {
          if (!silent) {
            toast.error('Load settings failed');
            console.error(error);
          }
        } finally {
          setLoading(false);
        }
      };

      if (!force) {
        const cached = getSettingsCache(cacheKey);
        if (cached) {
          setSettings(cached);
          setLoading(false);
          void refresh(true); // SWR：后台静默拉新
          return;
        }
        // 服务端已给足首帧数据，不再阻塞渲染，只做后台校验
        if (hasServerData) {
          void refresh(true);
          return;
        }
      }

      await refresh(false);
    },
    [group, cacheKey, hasServerData]
  );

  useEffect(() => {
    void loadSettings();

    // 任意设置/图片变更（本标签页、其他标签页、其他设备）都立即强制重拉
    const unsubscribe = subscribeSync((scope) => {
      if (scope === 'content') return;
      clearSettingsCache();
      void loadSettings(true);
    });

    return unsubscribe;
  }, [loadSettings]);

  return {
    settings,
    loading,
    loadSettings,
  };
}
