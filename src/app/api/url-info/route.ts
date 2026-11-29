import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { safeFetch } from "@/lib/utils/ssrf";

export const runtime = 'nodejs';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';

/** 外呼硬超时：慢站（storage.to 之类）一律 2.5 秒内降级，绝不挂到 maxDuration */
const FETCH_TIMEOUT_MS = 2500;
/** 本接口属于写路径辅助能力，禁止任何缓存 */
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

const ICON_SELECTORS = [
  'link[rel="icon"]',
  'link[rel="shortcut icon"]',
  'link[rel="apple-touch-icon"]',
  'link[rel="apple-touch-icon-precomposed"]',
  'meta[property="og:image"]',
];

/**
 * 图标候选：只给外链 URL，不下载二进制、不写库。
 * 浏览器 <img> 自带 onError 兜底，服务端不需要逐个 HEAD 探测。
 */
function iconCandidates(domain: string, htmlIcons: string[] = []): string[] {
  return [...new Set([
    ...htmlIcons,
    `https://${domain}/favicon.ico`,
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
    `https://logo.clearbit.com/${domain}`,
  ])];
}

/** 从已抓到的 HTML 抽取图标 URL（纯解析，零网络请求） */
function extractIconUrls($: CheerioAPI, base: string): string[] {
  const out: string[] = [];
  for (const selector of ICON_SELECTORS) {
    const el = $(selector);
    const raw = el.attr('href') || el.attr('content');
    if (!raw) continue;
    try {
      const absolute = new URL(raw, base);
      // 只放行 http/https 外链：example.com 这类站点会写
      // <link rel="icon" href="data:,">，若原样回传，前端 isSafeImageUrl
      // 会拒绝、图标直接不显示，也违背「只存 iconUrl 外链」的约定。
      if (absolute.protocol === 'http:' || absolute.protocol === 'https:') {
        out.push(absolute.href);
      }
    } catch {
      // 忽略无法解析的相对路径
    }
  }
  return out;
}

/** HTML 抓取：唯一一次主请求，带硬超时；safeFetch 仍逐跳做 SSRF 校验 */
function fetchHtml(url: string) {
  return safeFetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      'User-Agent': USER_AGENT,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
    },
  });
}

/** 与 HTML 并行发出的一次 HEAD 探测；失败也不影响响应（favicon 外链照常返回） */
async function probeRootFavicon(domain: string): Promise<boolean> {
  try {
    const res = await safeFetch(`https://${domain}/favicon.ico`, {
      method: 'HEAD',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'User-Agent': USER_AGENT },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    // 安全：本接口会让服务端去抓取任意网页，仅登录管理员可用
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const { url } = await request.json();
    if (!url) {
      return NextResponse.json(
        { error: "Please enter a URL" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return NextResponse.json(
        { error: "Invalid URL format" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return NextResponse.json(
        { error: "仅支持 http / https 链接" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const domain = parsedUrl.hostname;
    const base = `https://${domain}`;
    // 默认值：域名标题 + 根 favicon 外链。抓取失败时也必定返回它，弹窗可手填保存
    const fallback = {
      title: domain,
      description: "",
      icon: `https://${domain}/favicon.ico`,
      icons: iconCandidates(domain),
    };

    try {
      // 并行：HTML（title/description/页面图标） + 默认图标探测。
      // 总耗时 = 最慢那个，而不是两者相加；原实现 8~13 次串行 HEAD 已全部移除。
      const [htmlResult, iconProbe] = await Promise.allSettled([
        fetchHtml(url),
        probeRootFavicon(domain),
      ]);

      if (htmlResult.status === 'rejected') {
        const message = htmlResult.reason instanceof Error ? htmlResult.reason.message : '';
        if (isSsrfRejection(message)) {
          return NextResponse.json(
            { error: message },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        return NextResponse.json(fallback, { headers: NO_STORE_HEADERS });
      }

      const response = htmlResult.value;
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('text/html')) {
        return NextResponse.json(fallback, { headers: NO_STORE_HEADERS });
      }

      // text() 同样受 AbortSignal.timeout 约束，慢站不会卡在 body 读取
      const html = await response.text();
      const $ = cheerio.load(html);

      const title = (
        $("title").text() ||
        $('meta[property="og:title"]').attr("content") ||
        $('meta[name="twitter:title"]').attr("content") ||
        domain
      ).trim();

      const description = (
        $('meta[name="description"]').attr("content") ||
        $('meta[property="og:description"]').attr("content") ||
        $('meta[name="twitter:description"]').attr("content") ||
        ""
      ).trim();

      const htmlIcons = extractIconUrls($, base);
      const icons = iconCandidates(domain, htmlIcons);
      const rootFaviconOk = iconProbe.status === 'fulfilled' && iconProbe.value === true;
      const icon = htmlIcons[0] || (rootFaviconOk ? fallback.icon : icons[0]) || fallback.icon;

      return NextResponse.json(
        { title, description, icon, icons },
        { headers: NO_STORE_HEADERS }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      // SSRF 拦截属于明确拒绝，不伪装成「抓取失败」后继续猜图标
      if (isSsrfRejection(message)) {
        return NextResponse.json(
          { error: message },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(fallback, { headers: NO_STORE_HEADERS });
    }
  } catch (error) {
    console.error("Error in URL info API:", error);
    return NextResponse.json(
      { error: "Failed to get URL information, please check if the URL is correct" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

function isSsrfRejection(message: string): boolean {
  return message.includes('内网') || message.includes('仅支持') || message.includes('重定向次数过多');
}
