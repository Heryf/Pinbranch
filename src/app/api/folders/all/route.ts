import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

/**
 * 批量获取所有合集下的所有文件夹（任务 D3 数据源）
 * 性能优化：单次查询替代 sidebar 中的循环 N+1 查询
 *
 * 权限边界（用户确认口径）：
 * - 匿名访客：只返回公开合集（isPublic: true）的文件夹；
 * - 已登录账号：返回全部合集（含私有合集）的文件夹；
 * - 登录态响应可能含私有数据，必须 private,no-store，且两种响应都要 Vary: Cookie，
 *   防止 CDN 把登录态结果缓存后下发给匿名用户。
 */
// force-dynamic 必须保留：该路由不读 cookies/headers，若放开静态预渲染，
// Next 会在构建期尝试连库并缓存空快照 {}（Vercel 构建期不连数据库）。
// 读写分离的正确解法不是移除它，而是给响应挂 CDN 短缓存头：
// 运行期仍动态执行，但 10s 内重复刷新由 CDN 直接返回，不打函数、不打库；
// 内容变更由写路径 revalidateTag + publishUpdate 让前端立即绕缓存回源。
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // 1. 获取合集：匿名仅公开；登录放行全部
    const session = await getServerSession(authOptions);
    const isAuthenticated = !!session?.user;
    const collections = await prisma.collection.findMany({
      where: isAuthenticated ? {} : { isPublic: true },
      select: { id: true }
    });

    if (collections.length === 0) {
      const empty = NextResponse.json({});
      empty.headers.set('Vary', 'Cookie');
      empty.headers.set('Cache-Control', isAuthenticated
        ? 'private, no-store'
        : 'public, s-maxage=10, stale-while-revalidate=60');
      return empty;
    }

    const collectionIds = collections.map(c => c.id);

    // 2. 单次查询获取所有合集的所有文件夹
    const folders = await prisma.folder.findMany({
      where: {
        collectionId: { in: collectionIds }
      },
      orderBy: { sortOrder: 'asc' }
    });

    // 3. 按 collectionId 分组
    const grouped: Record<string, any[]> = {};
    for (const folder of folders) {
      // 安全脱敏
      const safeFolder = {
        ...folder,
        password: undefined,
        isPrivate: !folder.isPublic && !!folder.password,
      };
      if (!grouped[folder.collectionId]) {
        grouped[folder.collectionId] = [];
      }
      grouped[folder.collectionId].push(safeFolder);
    }

    const response = NextResponse.json(grouped);
    // 按登录态分流缓存：
    // - 匿名：只含公开合集文件夹，可走 CDN 短缓存（10s），减少函数与数据库调用；
    // - 登录：可能含私有合集文件夹，禁止任何共享缓存，绝不进 CDN。
    // Vary: Cookie 让 CDN 按会话变体区分，避免登录/匿名响应互相串味。
    response.headers.set('Vary', 'Cookie');
    if (isAuthenticated) {
      response.headers.set('Cache-Control', 'private, no-store');
    } else {
      response.headers.set('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=60');
    }
    return response;
  } catch (error) {
    console.error("Failed to get all folders:", error);
    return NextResponse.json(
      { error: "Failed to get all folders" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
