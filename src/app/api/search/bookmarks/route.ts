export const dynamic = 'force-dynamic';

import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

/**
 * 未登录访客的内容可见性约束：
 * - 只能看到公开合集（collection.isPublic = true）
 * - 不能看到私密文件夹（folder.isPublic = false 且设置了密码）内的书签
 *
 * 安全背景：原实现只在 `scope=all` 分支校验了合集是否公开，
 * `scope=current` 分支仅按 `collectionId` 过滤，导致匿名用户只要
 * 构造 `?scope=current&collectionId=<私密合集 ID>` 就能检索到私密合集内容。
 */
function publicVisibilityCondition() {
  return {
    AND: [
      { collection: { isPublic: true } },
      {
        OR: [
          { folderId: null },
          { folder: { isPublic: true } },
          { folder: { password: null } },
        ],
      },
    ],
  };
}

function getSearchWhereClause(
  query: string,
  scope: string,
  collectionId: string | null,
  isAuthenticated: boolean
) {
  const baseConditions = {
    OR: [
      { title: { contains: query, mode: 'insensitive' as const } },
      { description: { contains: query, mode: 'insensitive' as const } },
      { url: { contains: query, mode: 'insensitive' as const } }
    ]
  };

  const guards = isAuthenticated ? [] : [publicVisibilityCondition()];

  if (scope === 'current' && collectionId) {
    return {
      AND: [
        baseConditions,
        { collectionId: collectionId },
        ...guards,
      ]
    };
  }

  if (scope === 'all') {
    return {
      AND: [
        baseConditions,
        ...guards,
      ]
    };
  }

  return {
    AND: [
      baseConditions,
      { id: 'none' }
    ]
  };
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    const { searchParams } = new URL(request.url);
    
    const query = searchParams.get("q");
    const scope = searchParams.get("scope") || "all";
    const collectionId = searchParams.get("collectionId");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1") || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get("pageSize") || "100") || 100));
    const skip = (page - 1) * pageSize;

    if (!query) {
      return NextResponse.json({ bookmarks: [], total: 0 });
    }

    const whereClause = getSearchWhereClause(query, scope, collectionId, !!session);

    const [total, bookmarks] = await Promise.all([
      prisma.bookmark.count({
        where: whereClause
      }),
      prisma.bookmark.findMany({
        where: whereClause,
        skip,
        take: pageSize,
        include: {
          collection: {
            select: {
              name: true,
              slug: true,
              isPublic: true
            }
          },
          folder: {
            select: {
              name: true
            }
          }
        },
        orderBy: {
          updatedAt: 'desc'
        }
      })
    ]);

    // 构建「文件夹 → 完整路径」映射：一次性查出命中书签所属合集的全部文件夹，
    // 再在内存中回溯父级，避免逐个书签查询造成 N+1。
    const collectionIds = Array.from(new Set(bookmarks.map((b) => b.collectionId)));
    const folders = collectionIds.length
      ? await prisma.folder.findMany({
          where: { collectionId: { in: collectionIds } },
          select: { id: true, name: true, parentId: true },
        })
      : [];

    const folderById = new Map(folders.map((f) => [f.id, f]));
    const pathCache = new Map<string, { id: string; name: string }[]>();

    const buildFolderPath = (folderId: string): { id: string; name: string }[] => {
      const cached = pathCache.get(folderId);
      if (cached) return cached;

      const segments: { id: string; name: string }[] = [];
      const visited = new Set<string>();
      let current = folderById.get(folderId);

      while (current && !visited.has(current.id)) {
        visited.add(current.id); // 环路防护
        segments.unshift({ id: current.id, name: current.name });
        current = current.parentId ? folderById.get(current.parentId) : undefined;
      }

      pathCache.set(folderId, segments);
      return segments;
    };

    // 为每条结果附加从根到所在文件夹的层级路径（根目录书签为空数组）
    const bookmarksWithPath = bookmarks.map((bookmark) => ({
      ...bookmark,
      path: bookmark.folderId ? buildFolderPath(bookmark.folderId) : [],
    }));

    return NextResponse.json({ 
      bookmarks: bookmarksWithPath, 
      total,
      currentPage: page,
      totalPages: Math.ceil(total / pageSize)
    });
  } catch (error) {
    console.error("Search bookmarks failed:", error);
    return NextResponse.json(
      { error: "Search bookmarks failed" },
      { status: 500 }
    );
  }
}
