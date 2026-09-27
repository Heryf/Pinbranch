/**
 * URL 安全校验工具
 *
 * 用于前端渲染用户可控的图片地址时做白名单校验，
 * 仅允许站内相对路径与 http(s) 绝对地址，
 * 阻断 javascript: / data: / file: 等潜在危险协议。
 */

export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;

  const trimmed = url.trim();
  if (!trimmed) return false;

  // 站内相对路径（如 /assets/default-icon.svg）
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;

  // 仅允许 http / https 绝对地址
  if (/^https?:\/\//i.test(trimmed)) return true;

  return false;
}
