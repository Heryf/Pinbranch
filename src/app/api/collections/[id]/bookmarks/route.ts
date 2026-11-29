import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { FOLDER_PASSWORD_HEADER } from "@/lib/utils/folder-password";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { id } = await Promise.resolve(params);
  try {
    const { searchParams } = new URL(request.url);
    const folderId = searchParams.get("folderId");
    const sortField = searchParams.get("sortField") || "sortOrder";
    const sortOrder = searchParams.get("sortOrder") || "asc";
    // 口令优先走请求头（不进入 URL / 日志 / 浏览器历史）；
    // 查询串保留为兼容回退，兼容尚未刷新到新前端版本的客户端。
    const password =
      request.headers.get(FOLDER_PASSWORD_HEADER) || searchParams.get("password") || "";

    // 分页参数：默认每页 48 条，减少单次加载量
    const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get("pageSize") || "48")));
    const skip = (page - 1) * pageSize;

    // 安全：合集级访问控制必须在查任何内容之前执行。
    // 原实现只校验「文件夹密码」，完全不看合集本身的 isPublic，
    // 导致匿名用户知道合集 ID 就能直接拉取私有合集的全部书签。
    const session = await getServerSession(authOptions);
    const collection = await prisma.collection.findUnique({
      where: { id },
      select: { isPublic: true }
    });

    if (!collection) {
      return NextResponse.json(
        { error: "Collection not found" },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (!collection.isPublic && !session) {
      return NextResponse.json(
        { error: "该合集为私有，仅管理员可访问", collectionPrivate: true },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    /** 当前请求是否命中了受密码保护的私密文件夹 */
    let isPrivateFolder = false;

    // 检查当前文件夹是否需要密码验证
    if (folderId) {
      const folder = await prisma.folder.findUnique({
        where: { id: folderId },
        select: { isPublic: true, password: true, name: true, collectionId: true }
      });

      // 安全：文件夹必须属于当前合集，防止跨合集拼 ID 探测
      if (folder && folder.collectionId !== id) {
        return NextResponse.json(
          { error: "Folder not found" },
          { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }

      if (folder && !folder.isPublic && folder.password) {
        isPrivateFolder = true;
        // 非公开且设置了密码，需要验证
        if (!session) {
          // 未登录用户需要验证密码
          if (password !== folder.password) {
            return NextResponse.json(
              { error: "Password required", folderName: folder.name, requirePassword: true },
              { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
            );
          }
        }
        // 已登录用户（管理员）直接放行
      }
    }

    // 并行执行：当前层级书签（分页）+ 当前层级子文件夹 + 书签总数
    const [currentBookmarks, subfoldersRaw, totalCount] = await Promise.all([
      prisma.bookmark.findMany({
        where: {
          collectionId: id,
          ...(folderId ? { folderId } : { folderId: null })
        },
        orderBy: {
          [sortField]: sortOrder as 'asc' | 'desc',
        },
        skip,
        take: pageSize,
        include: {
          collection: {
            select: {
              name: true,
            },
          },
          folder: {
            select: {
              name: true,
            },
          },
        },
      }),
      prisma.folder.findMany({
        where: {
          collectionId: id,
          parentId: folderId || null
        },
        orderBy: {
          [sortField]: sortOrder as 'asc' | 'desc',
        },
      }),
      prisma.bookmark.count({
        where: {
          collectionId: id,
          ...(folderId ? { folderId } : { folderId: null })
        },
      })
    ]);

    // 获取每个子文件夹的统计信息 - 用 groupBy 替代 N+1 循环
    let subfolders: any[] = [];
    if (subfoldersRaw.length > 0) {
      const subfolderIds = subfoldersRaw.map(f => f.id);

      const [bookmarkCountGroups, childFolderCountGroups] = await Promise.all([
        prisma.bookmark.groupBy({
          by: ['folderId'],
          where: { folderId: { in: subfolderIds } },
          _count: { _all: true }
        }),
        prisma.folder.groupBy({
          by: ['parentId'],
          where: { parentId: { in: subfolderIds } },
          _count: { _all: true }
        })
      ]);

      const bookmarkCountMap = new Map(
        bookmarkCountGroups.map(g => [g.folderId, g._count._all])
      );
      const childFolderCountMap = new Map(
        childFolderCountGroups.map(g => [g.parentId, g._count._all])
      );

      subfolders = subfoldersRaw.map(folder => ({
        ...folder,
        password: undefined,
        bookmarkCount: bookmarkCountMap.get(folder.id) || 0,
        childFolderCount: childFolderCountMap.get(folder.id) || 0
      }));
    }

    const response = NextResponse.json({
      currentBookmarks,
      subfolders,
      total: totalCount,
      page,
      pageSize,
      hasMore: skip + currentBookmarks.length < totalCount,
    });
    // 读写分离：公开内容允许 10s CDN 短缓存，重复刷新不打函数、不打库。
    // 私密文件夹 / 私有合集 / 已登录下的敏感视图一律 no-store，
    // 绝不让私密数据进入共享缓存（安全约定不可回退）。
    const isSensitive = isPrivateFolder || !collection.isPublic;
    response.headers.set(
      'Cache-Control',
      isSensitive
        ? 'private, no-store, no-cache, must-revalidate'
        : 'public, s-maxage=10, stale-while-revalidate=60'
    );
    return response;

  } catch (error) {
    console.error("Failed to get content:", error);
    // 安全：不把内部错误细节（可能含 SQL/连接串信息）回传给客户端
    return NextResponse.json(
      { error: "Failed to get content" },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}
