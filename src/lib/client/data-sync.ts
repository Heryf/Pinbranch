"use client";

/**
 * 前后端近实时同步管理器（浏览器端单例）
 *
 * 三层机制叠加，覆盖所有场景：
 * 1. BroadcastChannel —— 后台改完即调 publishUpdate()，同浏览器所有标签页毫秒级刷新；
 *    不支持时降级为 localStorage + storage 事件（此前用 sessionStorage 广播是无效的：
 *    sessionStorage 的 storage 事件不会跨标签页，这正是「间歇性同步延迟」的根因）。
 * 2. 版本轮询 —— 覆盖其他设备/其他浏览器的访客页面，只在页面可见时运行，
 *    10 秒一次；连续 60 秒无变化退避到 30 秒，检测到变化立即恢复 10 秒。
 *    （Vercel Hobby 用量约束：可见 10s / 闲置 30s，配合 /api/sync/version
 *    的 s-maxage=5 短缓存合并多标签/多访客请求，禁止低于 3 秒。）
 * 3. visibilitychange / focus —— 切回标签页立刻校验一次，人眼无感。
 *
 * 后台管理页（/admin/*）不参与轮询：内容变更以 publishUpdate 广播为主、
 * 轮询仅为访客侧兜底。仍然接收跨标签页广播（毫秒级）。
 *
 * 只轮询 /api/sync/version 的极小指纹，指纹不变不触发任何业务请求。
 */

export type SyncScope = 'settings' | 'content' | 'both';
export interface SyncVersion {
  settings: string;
  content: string;
}

type Handler = (scope: SyncScope) => void;
type BroadcastPayload = { scope: SyncScope; version: SyncVersion | null; ts: number };

const CHANNEL_NAME = 'pinbranch-sync';
const STORAGE_KEY = 'pinbranch-sync-broadcast';
const POLL_ACTIVE_MS = 10000;
const POLL_IDLE_MS = 30000;
const IDLE_AFTER_MS = 60000;

let currentVersion: SyncVersion | null = null;
let lastChangeAt = Date.now();
let timer: ReturnType<typeof setTimeout> | null = null;
let subscriberCount = 0;
let channel: BroadcastChannel | null = null;
let started = false;
let lastMessageTs = 0;
const handlers = new Set<Handler>();

function isBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/** 后台管理页不参与轮询（以 publishUpdate 广播为主，跨标签页仍实时接收） */
function isAdminPage() {
  return isBrowser() && window.location.pathname.startsWith('/admin');
}

function emit(scope: SyncScope) {
  for (const handler of handlers) {
    try {
      handler(scope);
    } catch {
      // 单个订阅者异常不影响其他订阅者
    }
  }
}

function applyRemote(payload: BroadcastPayload) {
  if (!payload || payload.ts <= lastMessageTs) return; // 去重，避免双通道重复刷新
  lastMessageTs = payload.ts;
  if (payload.version) currentVersion = payload.version;
  lastChangeAt = Date.now();
  emit(payload.scope);
}

function onBroadcastMessage(event: MessageEvent<BroadcastPayload>) {
  applyRemote(event.data);
}

function onStorage(event: StorageEvent) {
  if (event.key !== STORAGE_KEY || !event.newValue) return;
  try {
    applyRemote(JSON.parse(event.newValue) as BroadcastPayload);
  } catch {
    // ignore malformed payload
  }
}

function onVisible() {
  if (document.visibilityState === 'visible') {
    void checkRemote();
  } else {
    stopTimer();
  }
}

function stopTimer() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

function schedule() {
  if (!isBrowser() || subscriberCount === 0) return;
  if (isAdminPage()) return;
  stopTimer();
  if (document.visibilityState !== 'visible') return;
  const interval = Date.now() - lastChangeAt > IDLE_AFTER_MS ? POLL_IDLE_MS : POLL_ACTIVE_MS;
  timer = setTimeout(() => void checkRemote(), interval);
}

async function fetchVersion(): Promise<SyncVersion | null> {
  // 不加 no-store：服务端响应带 s-maxage=5 + stale-while-revalidate=10，
  // 多标签/多访客的轮询在 CDN 层合并，显著降低 Function Invocations。
  const response = await fetch('/api/sync/version');
  if (!response.ok) return null;
  const data = await response.json();
  if (typeof data?.settings !== 'string' || typeof data?.content !== 'string') return null;
  return { settings: data.settings, content: data.content };
}

async function checkRemote() {
  if (!isBrowser() || document.visibilityState !== 'visible') return;
  if (isAdminPage()) return;
  try {
    const next = await fetchVersion();
    if (next && currentVersion) {
      const settingsChanged = currentVersion.settings !== next.settings;
      const contentChanged = currentVersion.content !== next.content;
      currentVersion = next;
      if (settingsChanged || contentChanged) {
        lastChangeAt = Date.now();
        emit(settingsChanged && contentChanged ? 'both' : settingsChanged ? 'settings' : 'content');
      }
    } else if (next) {
      currentVersion = next;
      lastChangeAt = Date.now();
    }
  } catch {
    // 网络抖动时静默，下一轮继续
  } finally {
    schedule();
  }
}

function start() {
  if (started || !isBrowser()) return;
  started = true;

  if ('BroadcastChannel' in window) {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = onBroadcastMessage;
    } catch {
      channel = null;
    }
  }
  if (!channel) {
    window.addEventListener('storage', onStorage);
  }
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onVisible);

  // 立即建立版本基线，随后开始轮询（后台页只接收广播，不建立轮询基线）
  if (!isAdminPage()) {
    void checkRemote();
  }
}

/** 订阅数据变更；返回取消订阅函数 */
export function subscribeSync(handler: Handler): () => void {
  handlers.add(handler);
  subscriberCount += 1;
  start();
  schedule();
  return () => {
    handlers.delete(handler);
    subscriberCount = Math.max(0, subscriberCount - 1);
    if (subscriberCount === 0) stopTimer();
  };
}

/** 后台保存成功后调用：当前页立即刷新 → 拉取最新指纹 → 广播给同浏览器其他标签页 */
export async function publishUpdate(scope: SyncScope): Promise<void> {
  // 先让本标签页立刻生效，不等网络往返
  lastChangeAt = Date.now();
  emit(scope);

  let version = currentVersion;
  try {
    version = await fetchVersion();
  } catch {
    // 取不到指纹也要把变更推出去
  }
  if (version) currentVersion = version;

  const payload: BroadcastPayload = { scope, version, ts: Date.now() };
  lastMessageTs = payload.ts;
  if (channel) {
    try {
      channel.postMessage(payload);
    } catch {
      // ignore
    }
  } else if (isBrowser()) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }
}
