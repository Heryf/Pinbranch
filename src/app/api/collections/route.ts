import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { revalidateTag } from "next/cache";

export async function GET(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    const isAuthenticated = !!session?.user;

    const { searchParams } = new URL(request.url);
    const publicOnly = searchParams.get('publicOnly') === 'true';

    // 安全：未登录访客一律只能看到公开合集。
    // 原实现只在显式传 publicOnly=true 时才过滤，且响应里直接
    // `...collection` 展开整行 —— 匿名请求 /api/collections
    // 即可拿到所有私密合集（含密码明文）。
    const collections = await prisma.collection.findMany({
      where: !isAuthenticated || publicOnly ? { isPublic: true } : undefined,
      // 稳定排序：sortOrder 并列时按 createdAt 升序，消除并列时的随机顺序
      orderBy: [
        { sortOrder: "asc" },
        { createdAt: "asc" },
      ]
    });

    // 批量查询书签数（替代 N+1 循环查询）
    const collectionIds = collections.map(c => c.id);
    let bookmarkCountMap = new Map<string, number>();

    if (collectionIds.length > 0) {
      const bookmarkCounts = await prisma.bookmark.groupBy({
        by: ['collectionId'],
        where: {
          collectionId: { in: collectionIds }
        },
        _count: {
          _all: true
        }
      });
      bookmarkCountMap = new Map(
        bookmarkCounts.map(b => [b.collectionId, b._count._all])
      );
    }

    // 组装结果（安全：绝不回传密码明文，只给出 isPrivate 标记）
    const collectionsWithBookmarkCount = collections.map(collection => {
      const { password, ...safeCollection } = collection;
      return {
        ...safeCollection,
        isPrivate: !collection.isPublic && !!password,
        totalBookmarks: bookmarkCountMap.get(collection.id) || 0,
      };
    });

    const response = NextResponse.json(collectionsWithBookmarkCount);
    // 只有 publicOnly=true（响应仅含公开合集、绝无私有元数据）才允许共享缓存。
    // 已登录且未过滤时可能包含私有合集，必须 private, no-store。
    response.headers.set(
      'Cache-Control',
      publicOnly
        ? 'public, s-maxage=10, stale-while-revalidate=60'
        : 'private, no-store'
    );
    return response;
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { error: "Failed to get bookmark collections" },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized access" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { name, description, icon, isPublic, viewStyle, sortStyle, sortOrder } = body;
    const slug = name ? name.toLowerCase().replace(/\s+/g, '-') : "";

    // 检查名称是否已存在
    if (name) {
      const existingCollection = await prisma.collection.findFirst({
        where: {
          OR: [
            { name },
            { slug }
          ]
        }
      });

      if (existingCollection) {
        return NextResponse.json(
          { error: "The name or slug is already in use" },
          { status: 400 }
        );
      }
    }

    // 创建新集合
    const collection = await prisma.collection.create({
      data: {
        name: name || "",
        description: description || "",
        icon: icon || "",
        isPublic: isPublic ?? true,
        viewStyle: viewStyle || "list",
        sortStyle: sortStyle || "alpha",
        sortOrder: sortOrder ?? 0,
        slug,
      },
    });

    // 写路径：让读路径的短缓存当场失效，用户「改完即见」
    revalidateTag('collections');
    revalidateTag('bookmarks');

    return NextResponse.json(collection);
  } catch (error: unknown) {
    console.error("Detailed error creating collection:", error);
    if (error instanceof PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json(
        { error: "Name or slug already in use" },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: `Failed to create collection: ${error instanceof Error ? error.message : 'Unknown error'}` },
      { status: 500 }
    );
  }
}
