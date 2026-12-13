import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * POST /api/bookmarks/[id]/view —— 书签访问计数（问题 4 / 任务 F）
 *
 * 前端用 navigator.sendBeacon 调用（不阻塞跳转，页面卸载也能送达），
 * 服务端 viewCount 原子自增并持久化，后台书签表格「访问次数」列即为真实数据。
 *
 * 任务 F 防刷：同一浏览器对同一书签 30 分钟内只累加一次。
 * - 去重状态放在一个 HttpOnly Cookie（仅 bookmarkId + 时间戳），不记录任何访客标识、不落库；
 * - Cookie 读写都在本路由内完成，匿名访客同样生效；
 * - 不做 revalidateTag：viewCount 是统计值，前台列表不展示、后台表格每次直查库，
 *   避免每次点击都触发前台缓存失效造成额外函数调用（Vercel 预算约束）；
 * - 任何失败（书签不存在等）都静默返回 204，不打扰用户、不暴露错误细节；
 * - no-store：计数响应永不缓存。
 */

export const dynamic = "force-dynamic";

const DEDUPE_WINDOW_MS = 30 * 60 * 1000;
const COOKIE_NAME = "pb_bm_view";
const MAX_ENTRIES = 20;

/** Cookie 值格式：id_timestamp-id_timestamp（只用 cookie 合法字符，避免逗号/分号） */
function parseRecent(raw?: string): { id: string; at: number }[] {
  if (!raw) return [];
  try {
    return raw
      .split("-")
      .map((part) => {
        const [id, at] = part.split("_");
        return { id, at: Number(at) };
      })
      .filter((x) => x.id && Number.isFinite(x.at));
  } catch {
    return [];
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const id = params?.id;
  const noStore = { "Cache-Control": "no-store" };
  if (!id) return new NextResponse(null, { status: 204, headers: noStore });

  const now = Date.now();
  const recent = parseRecent(request.cookies.get(COOKIE_NAME)?.value).filter(
    (x) => now - x.at < DEDUPE_WINDOW_MS
  );
  const alreadyCounted = recent.some((x) => x.id === id);

  if (!alreadyCounted) {
    try {
      await prisma.bookmark.update({
        where: { id },
        data: { viewCount: { increment: 1 } },
      });
    } catch {
      // 书签不存在 / 数据库异常：静默处理，前端无感知
    }
    recent.push({ id, at: now });
  }

  const trimmed = recent.slice(-MAX_ENTRIES);
  const response = new NextResponse(null, { status: 204, headers: noStore });
  response.cookies.set(COOKIE_NAME, trimmed.map((x) => `${x.id}_${x.at}`).join("-"), {
    httpOnly: true,
    path: "/",
    maxAge: Math.ceil(DEDUPE_WINDOW_MS / 1000),
    sameSite: "lax",
    // 本地 http 预览不能带 Secure，否则浏览器不保存 cookie
    secure: request.nextUrl.protocol === "https:",
  });
  return response;
}
