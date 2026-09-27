import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { safeFetch } from "@/lib/utils/ssrf";

export const runtime = 'nodejs';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';

/**
 * 探测图标地址是否可访问。
 * 走 safeFetch：每一跳都会重新做 SSRF 校验，
 * 防止「外链 302 跳到内网」绕过。
 */
async function checkUrl(url: string) {
  try {
    const response = await safeFetch(url, {
      method: 'HEAD',
      headers: { 'User-Agent': USER_AGENT },
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function getIconUrl(domain: string, $?: CheerioAPI): Promise<string> {
  // 1. 如果提供了 CheerioAPI，先尝试从 HTML 中获取图标
  if ($) {
    // 查找网页中的图标链接
    const iconSelectors = [
      'link[rel="icon"]',
      'link[rel="shortcut icon"]',
      'link[rel="apple-touch-icon"]',
      'link[rel="apple-touch-icon-precomposed"]',
      'meta[property="og:image"]'
    ];

    for (const selector of iconSelectors) {
      const iconElement = $(selector);
      const iconUrl = iconElement.attr('href') || iconElement.attr('content');
      if (iconUrl) {
        // 处理相对路径
        try {
          const absoluteUrl = new URL(iconUrl, `https://${domain}`).href;
          if (await checkUrl(absoluteUrl)) {
            return absoluteUrl;
          }
        } catch {
          // 忽略无法解析的图标链接，继续尝试下一个
        }
      }
    }
  }

  // 2. 尝试网站根目录的 favicon.ico
  const rootFaviconUrl = `https://${domain}/favicon.ico`;
  if (await checkUrl(rootFaviconUrl)) {
    return rootFaviconUrl;
  }

  // 3. 尝试 Google Favicon 服务
  const googleFaviconUrl = `https://www.google.com/s2/favicons?domain=${domain}&sz=128`;
  if (await checkUrl(googleFaviconUrl)) {
    return googleFaviconUrl;
  }

  // 4. 尝试 Clearbit
  const clearbitUrl = `https://logo.clearbit.com/${domain}`;
  if (await checkUrl(clearbitUrl)) {
    return clearbitUrl;
  }

  // 5. 如果都失败了，返回 Google 的默认图标（这样至少能显示一个图标）
  return googleFaviconUrl;
}

async function getAllIcons(domain: string, $?: CheerioAPI): Promise<string[]> {
  const icons: string[] = [];

  // 1. 从 HTML 获取图标
  if ($) {
    const iconSelectors = [
      'link[rel="icon"]',
      'link[rel="shortcut icon"]',
      'link[rel="apple-touch-icon"]',
      'link[rel="apple-touch-icon-precomposed"]',
      'meta[property="og:image"]'
    ];

    for (const selector of iconSelectors) {
      const iconElement = $(selector);
      const iconUrl = iconElement.attr('href') || iconElement.attr('content');
      if (iconUrl) {
        try {
          const absoluteUrl = new URL(iconUrl, `https://${domain}`).href;
          if (await checkUrl(absoluteUrl)) {
            icons.push(absoluteUrl);
          }
        } catch {
          // 忽略无法解析的图标链接
        }
      }
    }
  }

  // 2. 添加其他来源的图标
  const alternativeIcons = [
    `https://${domain}/favicon.ico`,
    `https://www.google.com/s2/favicons?domain=${domain}&sz=128`,
    `https://logo.clearbit.com/${domain}`
  ];

  for (const iconUrl of alternativeIcons) {
    if (await checkUrl(iconUrl)) {
      icons.push(iconUrl);
    }
  }

  return [...new Set(icons)]; // 去重
}

export async function POST(request: Request) {
  try {
    // 安全：本接口会让服务端去抓取任意网页，属于高风险能力。
    // 仅登录管理员可用（前端"新建书签"按钮也只在登录后渲染）。
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { url } = await request.json();

    if (!url) {
      return NextResponse.json({ error: "Please enter a URL" }, { status: 400 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return NextResponse.json({ error: "Invalid URL format" }, { status: 400 });
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return NextResponse.json({ error: "仅支持 http / https 链接" }, { status: 400 });
    }

    const domain = parsedUrl.hostname;

    try {
      const response = await safeFetch(url, {
        headers: {
          'User-Agent': USER_AGENT,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.5',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('text/html')) {
        return NextResponse.json({
          title: url,
          description: "",
          icons: await getAllIcons(domain),
          icon: await getIconUrl(domain)
        });
      }

      const html = await response.text();
      const $ = cheerio.load(html);

      // 获取标题
      const title = $("title").text() ||
                 $('meta[property="og:title"]').attr("content") ||
                 $('meta[name="twitter:title"]').attr("content") ||
                 domain;

      // 获取描述
      const description = $('meta[name="description"]').attr("content") ||
                       $('meta[property="og:description"]').attr("content") ||
                       $('meta[name="twitter:description"]').attr("content") ||
                       "";

      // 修改返回数据，包含所有图标
      return NextResponse.json({
        title: title.trim(),
        description: description.trim(),
        icons: await getAllIcons(domain, $),
        icon: await getIconUrl(domain, $) // 保持默认图标向后兼容
      });

    } catch (error) {
      // SSRF 拦截属于明确拒绝，不应伪装成"抓取失败"后继续用域名猜图标
      const message = error instanceof Error ? error.message : '';
      if (message.includes('内网') || message.includes('仅支持') || message.includes('重定向次数过多')) {
        return NextResponse.json({ error: message }, { status: 400 });
      }

      // 如果获取失败，至少返回域名作为标题
      return NextResponse.json({
        title: domain,
        description: "",
        icons: await getAllIcons(domain),
        icon: await getIconUrl(domain)
      });
    }

  } catch (error) {
    console.error("Error in URL info API:", error);
    return NextResponse.json(
      { error: "Failed to get URL information, please check if the URL is correct" },
      { status: 500 }
    );
  }
}
