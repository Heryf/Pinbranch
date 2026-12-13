"use client";

/**
 * 书签图标自动获取 —— 探测纯函数模块（零依赖，UI 只负责调用与渲染）
 *
 * 设计要点（对应需求 R2 / R5 / R6）：
 * - 探测顺序写成可配置数组 SOURCES，便于后续增删源；
 * - 串行探测，命中即继续下一个，累计拿到 4 个候选或无源可试则停止；
 * - 每源用 new Image() 探测（不用 fetch/XHR，避免 CORS），单源 4s 超时，
 *   onload 后校验 naturalWidth >= 32（过滤 1px 占位图与无效默认图）；
 * - 每源结果 { url, w, h }；全部失败返回空数组，绝不抛异常中断流程；
 * - localStorage 缓存 favicon_cache_v1，7 天有效期，读写全部 try/catch 静默降级；
 * - 兜底：本地 SVG data URI 字母图标，同一域名永远同色。
 */

export interface FaviconCandidate {
  url: string;
  w: number;
  h: number;
  /** 来源标识：google / ddg / clearbit / site / api / im / kit / fallback */
  source: string;
}

/** 单源超时 4000ms，超时按失败处理 */
const SOURCE_TIMEOUT_MS = 4000;
/** 命中候选数达到该值即停止探测 */
const MAX_CANDIDATES = 4;
/** 图片有效最小宽度（过滤 1px 占位图与无效默认图） */
const MIN_WIDTH = 32;

const CACHE_KEY = "favicon_cache_v1";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * 探测源顺序表（R2，可配置数组）：
 * 占位符 {domain} 会被替换为去掉 www. 的主机名。
 */
export const SOURCES: { url: string; source: string }[] = [
  { url: "https://favicon.im/{domain}?larger=true", source: "im" },
  { url: "https://www.google.com/s2/favicons?domain={domain}&sz=128", source: "google" },
  { url: "https://icons.duckduckgo.com/ip3/{domain}.ico", source: "ddg" },
  { url: "https://api.faviconkit.com/{domain}/128", source: "kit" },
  { url: "https://logo.clearbit.com/{domain}", source: "clearbit" },
  { url: "https://{domain}/apple-touch-icon.png", source: "site" },
  { url: "https://{domain}/favicon.ico", source: "site" },
];

/**
 * 解析用户输入的网址 → 去掉 www. 的主机名。
 * 自动补协议：无 http/https 前缀则补 https://。
 * 解析失败返回 null（调用方按钮置灰并提示「网址格式不正确」，不发起任何请求）。
 */
export function parseDomain(raw: string): string | null {
  const value = (raw || "").trim();
  if (!value) return null;
  try {
    const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.replace(/^www\./i, "");
    if (!host || !host.includes(".")) return null;
    return host;
  } catch {
    return null;
  }
}

/**
 * 用 new Image() 探测单个图标 URL：onload/onerror 判定，4s 超时按失败处理。
 * onload 后校验 naturalWidth >= 32。任何路径都不抛异常，失败 resolve(null)。
 */
export function probeImage(url: string, timeoutMs = SOURCE_TIMEOUT_MS): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    let settled = false;
    let img: HTMLImageElement | null = null;
    const finish = (result: { w: number; h: number } | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // 判空清理：解除引用，帮助 GC
      if (img) {
        img.onload = null;
        img.onerror = null;
      }
      resolve(result);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      img = new Image();
      img.onload = () => {
        try {
          const w = img?.naturalWidth || 0;
          const h = img?.naturalHeight || 0;
          // 小于 32 视为失败（过滤 1px 占位图与无效默认图）
          if (w >= MIN_WIDTH) finish({ w, h });
          else finish(null);
        } catch {
          finish(null);
        }
      };
      img.onerror = () => finish(null);
      img.src = url;
    } catch {
      finish(null);
    }
  });
}

/** 第 8 个源：本站自建 /api/favicon 接口（同源 JSON，无 CORS 问题） */
async function probeServerApi(domain: string): Promise<FaviconCandidate[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SOURCE_TIMEOUT_MS);
    const res = await fetch(`/api/favicon?domain=${encodeURIComponent(domain)}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = (await res.json()) as { icons?: { url: string; size?: number }[] };
    const icons = Array.isArray(data?.icons) ? data.icons : [];
    // 服务器返回的候选仍逐个用 Image 校验尺寸（保证 {url,w,h} 真实）
    const out: FaviconCandidate[] = [];
    for (const item of icons.slice(0, MAX_CANDIDATES)) {
      if (!item?.url || typeof item.url !== "string") continue;
      // 只接受 http/https，拒绝 data: / javascript: 等
      if (!/^https?:\/\//i.test(item.url)) continue;
      const probe = await probeImage(item.url);
      if (probe) out.push({ url: item.url, w: probe.w, h: probe.h, source: "api" });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * 串行探测全部源：命中（>=32px）即收进候选并继续下一个，
 * 累计拿到 4 个候选或无源可试则停止。全部失败返回空数组（R2 永不抛异常）。
 */
export async function collectCandidates(domain: string): Promise<FaviconCandidate[]> {
  const candidates: FaviconCandidate[] = [];
  const seen = new Set<string>();

  for (const src of SOURCES) {
    if (candidates.length >= MAX_CANDIDATES) break;
    const url = src.url.replace("{domain}", encodeURIComponent(domain));
    const probe = await probeImage(url);
    if (!probe) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    candidates.push({ url, w: probe.w, h: probe.h, source: src.source });
  }

  // 第 8 源：本站自建接口（还差候选时才请求，减少服务端开销）
  if (candidates.length < MAX_CANDIDATES) {
    const fromApi = await probeServerApi(domain);
    for (const c of fromApi) {
      if (candidates.length >= MAX_CANDIDATES) break;
      if (seen.has(c.url)) continue;
      seen.add(c.url);
      candidates.push(c);
    }
  }

  // 按 w 从大到小排序
  candidates.sort((a, b) => b.w - a.w);
  return candidates;
}

/* ---------------- R5 兜底：本地字母图标（零依赖 SVG data URI） ---------------- */

/** 预设色板：同一域名永远映射到同一颜色 */
const FALLBACK_PALETTE = [
  "#2563EB", "#059669", "#D97706", "#DC2626", "#7C3AED",
  "#0891B2", "#BE185D", "#4D7C0F", "#B45309", "#0F766E",
];

function hashDomain(domain: string): number {
  let hash = 0;
  for (let i = 0; i < domain.length; i++) {
    hash = (hash * 31 + domain.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * 生成 128×128 本地字母图标：domain 首字符转大写（非字母取 ?），
 * 背景色由 domain 字符哈希固定映射到预设色板，viewBox 内居中，系统无衬线字体。
 */
export function createFallbackIcon(domain: string): string {
  try {
    const first = (domain || "").trim().charAt(0);
    const letter = /^[a-zA-Z]$/.test(first) ? first.toUpperCase() : "?";
    const bg = FALLBACK_PALETTE[hashDomain(domain || "?") % FALLBACK_PALETTE.length];
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">` +
      `<rect width="128" height="128" rx="24" fill="${bg}"/>` +
      `<text x="64" y="64" text-anchor="middle" dominant-baseline="central" ` +
      `font-family="system-ui, -apple-system, 'Segoe UI', Roboto, 'PingFang SC', 'Microsoft YaHei', sans-serif" ` +
      `font-size="72" font-weight="600" fill="#FFFFFF">${letter}</text>` +
      `</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  } catch {
    return "";
  }
}

/* ---------------- R6 缓存：localStorage 7 天，读写 try/catch 静默降级 ---------------- */

interface CacheEntry {
  candidates: FaviconCandidate[];
  ts: number;
}

function readAllCache(): Record<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllCache(all: Record<string, CacheEntry>): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    // 隐私模式 / localStorage 不可用时静默降级，不影响主流程
  }
}

/** 读缓存：命中且未过 7 天有效期返回候选，否则返回 null */
export function readCache(domain: string): FaviconCandidate[] | null {
  try {
    const entry = readAllCache()[domain];
    if (!entry || !Array.isArray(entry.candidates)) return null;
    if (!entry.ts || Date.now() - entry.ts > CACHE_TTL_MS) return null;
    // data URI 兜底图标也缓存，保证离线/全失败时复用
    const valid = entry.candidates.filter(
      (c) => c && typeof c.url === "string" && c.url && (/^https?:\/\//i.test(c.url) || c.url.startsWith("data:image/"))
    );
    return valid.length ? valid : null;
  } catch {
    return null;
  }
}

export function writeCache(domain: string, candidates: FaviconCandidate[]): void {
  try {
    const all = readAllCache();
    // 清理过期条目，控制体积
    for (const key of Object.keys(all)) {
      if (!all[key]?.ts || Date.now() - all[key].ts > CACHE_TTL_MS) delete all[key];
    }
    all[domain] = { candidates, ts: Date.now() };
    writeAllCache(all);
  } catch {
    // 静默降级
  }
}

export function clearCache(domain?: string): void {
  try {
    if (!domain) {
      localStorage.removeItem(CACHE_KEY);
      return;
    }
    const all = readAllCache();
    delete all[domain];
    writeAllCache(all);
  } catch {
    // 静默降级
  }
}
