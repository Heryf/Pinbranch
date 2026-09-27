import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

/** 允许排序的字段白名单，避免用户传入任意键名触发 Prisma 报错或探测数据结构 */
const SORTABLE_FIELDS = new Set([
  "sortOrder",
  "title",
  "url",
  "createdAt",
  "updatedAt",
  "viewCount",
  "isFeatured",
]);

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    // 安全：这是后台数据接口，会返回私密文件夹内的书签，必须鉴权。
    // 此前该接口完全开放，任何人拿到 collectionId 即可拖走全部书签数据。
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = params.id;
    const folderId = searchParams.get("folderId");
    const sortFieldRaw = searchParams.get("sortField") || "sortOrder";
    const sortField = SORTABLE_FIELDS.has(sortFieldRaw) ? sortFieldRaw : "sortOrder";
    const sortOrder = searchParams.get("sortOrder") === "desc" ? "desc" : "asc";


    // 获取书签，修改查询条件
    const currentBookmarks = await prisma.bookmark.findMany({
      where: {
        collectionId: id,
        // 如果 folderId 为 null 或 undefined，则获取根目录的书签
        // 如果 folderId 有值，则获取对应文件夹的书签
        ...(folderId ? { folderId } : { folderId: null })
      },
      orderBy: {
        [sortField]: sortOrder as 'asc' | 'desc',
      },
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
    });

    // 获取子文件夹
    const subfolders = await prisma.folder.findMany({
      where: {
        collectionId: id,
        parentId: folderId || null
      },
      orderBy: {
        sortOrder: 'asc'
      }
    });

    // 安全：不外泄文件夹密码明文，只给出 isPrivate 标记
    const safeSubfolders = subfolders.map((folder) => ({
      ...folder,
      password: undefined,
      isPrivate: !folder.isPublic && !!folder.password,
    }));

    return NextResponse.json({
      currentBookmarks,
      subfolders: safeSubfolders,
    });

  } catch (error) {
    console.error("Failed to get content:", error);
    return NextResponse.json(
      { error: "Failed to get content", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
