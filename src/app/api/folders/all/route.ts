import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

/**
 * 批量获取所有公开合集下的所有文件夹
 * 性能优化：单次查询替代 sidebar 中的循环 N+1 查询
 */
// force-dynamic 必须保留：该路由不读 cookies/headers，若放开静态预渲染，
// Next 会在构建期尝试连库并缓存空快照 {}（Vercel 构建期不连数据库）。
// 读写分离的正确解法不是移除它，而是给响应挂 CDN 短缓存头：
// 运行期仍动态执行，但 10s 内重复刷新由 CDN 直接返回，不打函数、不打库；
// 内容变更由写路径 revalidateTag + publishUpdate 让前端立即绕缓存回源。
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // 1. 获取所有公开合集
    const collections = await prisma.collection.findMany({
      where: { isPublic: true },
      select: { id: true }
    });

    if (collections.length === 0) return NextResponse.json({});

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
    // 读路径恢复短缓存（只含公开合集文件夹，无私密内容）：
    // 10s 内重复刷新命中 CDN，不再每次都打函数 + 打库。
    // 实时性由写路径 revalidateTag + publishUpdate（前端绕缓存回源）保证。
    response.headers.set('Cache-Control', 'public, s-maxage=10, stale-while-revalidate=60');
    return response;
  } catch (error) {
    console.error("Failed to get all folders:", error);
    return NextResponse.json(
      { error: "Failed to get all folders" },
      { status: 500 }
    );
  }
}
