import { NextRequest, NextResponse } from "next/server";
import { safeFetch } from "@/lib/utils/ssrf";

/**
 * GET /api/favicon?domain=xxx —— 书签图标候选探测的服务端接口（R7）
 *
 * 安全（强制项）：
 * - domain 必须通过正则校验（合法主机名）；
 * - 显式拒绝 localhost / 127. / 0.0.0.0 / 10. / 192.168. / 172.16.–172.31. /
 *   169.254. / ::1，防止 SSRF；校验不通过直接返回 { icons: [] }；
 * - 实际抓取全部走项目统一 safeFetch（DNS 解析校验 + 手动逐跳重定向校验），
 *   与提示词的黑名单形成双保险。
 *
 * 解析：不引入 cheerio，用正则解析 <link rel="...icon..."> 与 manifest.json。
 * 任何失败都返回 { icons: [] } 与 HTTP 200（前端按空数组处理）。
 */

export const dynamic = "force-dynamic";

const FETCH_TIMEOUT_MS = 6000;
const USER_AGENT = "Mozilla/5.0";
const MAX_ICONS = 8;

/** 合法域名正则（提示词强制项） */
const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

/** 内网 / 本机地址黑名单（提示词强制项） */
function isForbiddenDomain(domain: string): boolean {
  const d = domain.toLowerCase();
  if (d === "localhost" || d.endsWith(".localhost") || d.endsWith(".local")) return true;
  if (d === "::1" || d === "[::1]") return true;
  if (/^127\./.test(d)) return true;
  if (/^10\./.test(d)) return true;
  if (/^0\.0\.0\.0$/.test(d) || /^0\./.test(d)) return true;
  if (/^192\.168\./.test(d)) return true;
  if (/^169\.254\./.test(d)) return true;
  // 172.16.0.0 – 172.31.255.255
  const m172 = d.match(/^172\.(\d{1,2})\./);
  if (m172) {
    const second = parseInt(m172[1], 10);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

interface IconItem {
  url: string;
  size: number;
}

/** 从 <link> 标签提取图标候选（正则解析，不用 cheerio） */
function extractLinkIcons(html: string, base: string): IconItem[] {
  const out: IconItem[] = [];
  try {
    const linkRe = /<link\b[^>]*>/gi;
    const relRe = /rel\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i;
    const hrefRe = /href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i;
    const sizesRe = /sizes\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i;

    const tags = html.match(linkRe) || [];
    for (const tag of tags) {
      const rel = (tag.match(relRe)?.[1] || "").replace(/^["']|["']$/g, "").toLowerCase().trim();
      if (!rel) continue;
      // rel 白名单：icon / shortcut icon / apple-touch-icon（含 -precomposed）/ mask-icon
      const parts = rel.split(/\s+/);
      const isIcon = parts.some((part) =>
        /^(icon|shortcut|apple-touch-icon|apple-touch-icon-precomposed|mask-icon)$/i.test(part)
      );
      if (!isIcon) continue;

      const rawHref = (tag.match(hrefRe)?.[1] || "").replace(/^["']|["']$/g, "").trim();
      if (!rawHref || /^data:/i.test(rawHref)) continue;

      let absolute = "";
      try {
        absolute = new URL(rawHref, base).href;
        // 只放行 http/https
        if (!/^https?:\/\//i.test(absolute)) continue;
      } catch {
        continue;
      }

      // sizes 取首个数字（如 "32x32" → 32；"any" → 0）
      const sizes = (tag.match(sizesRe)?.[1] || "").replace(/^["']|["']$/g, "");
      const sizeMatch = sizes.match(/\d+/);
      const size = sizeMatch ? parseInt(sizeMatch[0], 10) : 0;

      out.push({ url: absolute, size });
    }
  } catch {
    // 解析失败按无图标处理
  }
  return out;
}

/** 尝试 manifest.json，把 icons[] 一并合并 */
async function fetchManifestIcons(origin: string): Promise<IconItem[]> {
  const out: IconItem[] = [];
  try {
    const res = await safeFetch(`${origin}/manifest.json`, {
      method: "GET",
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return out;
    const manifest = (await res.json()) as { icons?: { src?: string; sizes?: string }[] };
    const icons = Array.isArray(manifest?.icons) ? manifest.icons : [];
    for (const icon of icons.slice(0, 12)) {
      if (!icon?.src || typeof icon.src !== "string") continue;
      try {
        const absolute = new URL(icon.src, origin + "/").href;
        if (!/^https?:\/\//i.test(absolute)) continue;
        const sizeMatch = (icon.sizes || "").match(/\d+/);
        out.push({ url: absolute, size: sizeMatch ? parseInt(sizeMatch[0], 10) : 0 });
      } catch {
        // 单条失败跳过
      }
    }
  } catch {
    // manifest 不存在 / 超时 / SSRF 拒绝，均按无图标处理
  }
  return out;
}

export async function GET(request: NextRequest) {
  // 全局 try/catch：任何失败都返回 { icons: [] } 与 HTTP 200
  try {
    const domain = (request.nextUrl.searchParams.get("domain") || "").trim();

    // 安全校验不通过 → 直接返回空数组（不发任何请求）
    if (!domain || !DOMAIN_RE.test(domain) || isForbiddenDomain(domain)) {
      const empty = NextResponse.json({ icons: [] }, { status: 200 });
      empty.headers.set("Cache-Control", "public, max-age=86400");
      return empty;
    }

    const origin = `https://${domain}`;
    const merged: IconItem[] = [];
    const seen = new Set<string>();

    // 1) 抓目标页 HTML，正则解析 <link> 图标
    try {
      const res = await safeFetch(origin, {
        method: "GET",
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (res.ok) {
        const html = await res.text();
        // 截断超大 HTML，只解析声明在头部的 <link>
        const head = html.slice(0, 200 * 1024);
        for (const icon of extractLinkIcons(head, origin + "/")) {
          if (seen.has(icon.url)) continue;
          seen.add(icon.url);
          merged.push(icon);
        }
      }
    } catch {
      // HTML 抓取失败（含 SSRF 校验拒绝 / 超时 / 反爬）继续尝试 manifest，
      // 前端 FaviconPicker 还有第三方源与字母兜底，整体流程不会失败
    }

    // 2) manifest.json 合并
    for (const icon of await fetchManifestIcons(origin)) {
      if (seen.has(icon.url)) continue;
      seen.add(icon.url);
      merged.push(icon);
    }

    // 3) 按 size 从大到小排序、去重（已去重）、最多 8 条
    merged.sort((a, b) => b.size - a.size);
    const icons = merged.slice(0, MAX_ICONS);

    const response = NextResponse.json({ icons }, { status: 200 });
    response.headers.set("Cache-Control", "public, max-age=86400");
    return response;
  } catch {
    const empty = NextResponse.json({ icons: [] }, { status: 200 });
    empty.headers.set("Cache-Control", "public, max-age=86400");
    return empty;
  }
}
