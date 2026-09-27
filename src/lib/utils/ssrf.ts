/**
 * SSRF（服务端请求伪造）防护工具
 *
 * 背景：`/api/url-info` 会把用户提交的 URL 交给服务端 fetch。
 * 若不做校验，攻击者可借此探测内网服务、读取云厂商元数据
 * （如 169.254.169.254），把本站当作内网跳板。
 *
 * 本模块只做纯函数 + DNS 解析校验，不依赖 next-auth，
 * 因此可以在任意服务端代码中复用。
 */

import dns from "node:dns/promises";

/** 明确禁止的主机名 */
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
]);

/** 禁止的域名后缀（内网 / 本地服务发现） */
const BLOCKED_TLDS = [".local", ".internal", ".localhost", ".home.arpa", ".lan", ".intranet"];

/** 私有 / 保留 IPv4 地址段 */
function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true; // 解析不出合法 IPv4，按不安全处理
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 回环
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 链路本地（含云元数据）
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 保留
  if (a === 198 && (b === 18 || b === 19)) return true; // 基准测试网段
  if (a >= 224) return true; // 组播 / 保留 / 广播
  return false;
}

/** 私有 / 保留 IPv6 地址段 */
function isPrivateIPv6(ip: string): boolean {
  const v = ip.toLowerCase().split("%")[0];
  if (v === "::" || v === "::1") return true; // 未指定 / 回环
  if (v.startsWith("fe80")) return true; // 链路本地 fe80::/10
  if (v.startsWith("fc") || v.startsWith("fd")) return true; // 唯一本地 fc00::/7
  if (v.startsWith("ff")) return true; // 组播
  const mapped = v.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mapped) return isPrivateIPv4(mapped[1]); // IPv4 映射地址
  return false;
}

/** 判断 IP 是否属于内网 / 保留地址 */
export function isPrivateAddress(ip: string): boolean {
  return ip.includes(":") ? isPrivateIPv6(ip) : isPrivateIPv4(ip);
}

export type UrlCheckResult = { ok: true; url: URL } | { ok: false; reason: string };

/**
 * 校验目标 URL 是否可安全地在服务端请求：
 * 1. 仅允许 http / https 协议（拦截 javascript: / file: / data: 等）
 * 2. 拦截内网主机名与内网域名后缀
 * 3. 域名解析后逐条校验 DNS 记录，拦截指向内网的域名
 */
export async function assertPublicHttpUrl(raw: string): Promise<UrlCheckResult> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "URL 格式不正确" };
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: "仅支持 http / https 协议" };
  }

  // URL.hostname 对 IPv6 会带方括号，先去壳
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");

  if (!host) {
    return { ok: false, reason: "URL 缺少主机名" };
  }

  if (BLOCKED_HOSTNAMES.has(host) || BLOCKED_TLDS.some((tld) => host.endsWith(tld))) {
    return { ok: false, reason: "不允许访问内网地址" };
  }

  // 字面量 IP：直接判断
  const isLiteralIPv4 = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host);
  const isLiteralIPv6 = host.includes(":");
  if (isLiteralIPv4 || isLiteralIPv6) {
    return isPrivateAddress(host)
      ? { ok: false, reason: "不允许访问内网地址" }
      : { ok: true, url };
  }

  // 域名：解析后校验全部 A / AAAA 记录
  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      return { ok: false, reason: "域名无法解析" };
    }
    if (records.some((record) => isPrivateAddress(record.address))) {
      return { ok: false, reason: "不允许访问内网地址" };
    }
  } catch {
    return { ok: false, reason: "域名无法解析" };
  }

  return { ok: true, url };
}

/**
 * 带 SSRF 校验的 fetch：
 * - 关闭自动重定向，手动逐跳校验，防止「公网 URL 302 到内网」绕过
 * - 最多跟随 3 次重定向
 */
export async function safeFetch(
  target: string,
  init: RequestInit = {},
  maxRedirects = 3
): Promise<Response> {
  let current = target;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const check = await assertPublicHttpUrl(current);
    if (!check.ok) {
      throw new Error(check.reason);
    }

    const response = await fetch(current, { ...init, redirect: "manual" });
    const location = response.headers.get("location");

    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, current).href;
      continue;
    }

    return response;
  }

  throw new Error("重定向次数过多");
}
