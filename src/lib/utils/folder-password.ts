/**
 * 私密文件夹访问口令的传输约定。
 *
 * 安全背景：口令原先通过 URL 查询串传递（`?password=xxx`），
 * 会残留在浏览器历史、Vercel / Nginx 访问日志、Referer 头里，
 * 属于典型的凭据泄露。改为自定义请求头传递后，口令不再出现在任何 URL 中。
 *
 * 服务端仍保留查询串作为兼容回退（见
 * `src/app/api/collections/[id]/bookmarks/route.ts`），
 * 这样旧版本前端缓存不会立刻失效。
 */

export const FOLDER_PASSWORD_HEADER = 'x-folder-password';

/** 构造带口令的请求头；无口令时返回 undefined，避免发出空头 */
export function folderPasswordHeaders(
  password: string | null | undefined
): Record<string, string> | undefined {
  return password ? { [FOLDER_PASSWORD_HEADER]: password } : undefined;
}
