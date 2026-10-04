import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { id } = await Promise.resolve(params);

  try {
    // 安全：合集级访问控制。原实现无任何校验，
    // 匿名用户可直接枚举私有合集的文件夹结构（名称/层级/私密标记）。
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

    const { searchParams } = new URL(request.url);
    const all = searchParams.get("all") === "true";
    const parentId = searchParams.get("parentId");

    const folders = await prisma.folder.findMany({
      where: {
        collectionId: id,
        ...(all ? {} : { parentId: parentId || null }),
      },
      orderBy: { sortOrder: 'asc' }
    });

    // 安全处理：不返回密码字段，用 isPrivate 代替
    const safeFolders = folders.map(folder => ({
      ...folder,
      password: undefined,
      isPrivate: !folder.isPublic && !!folder.password,
    }));

    const response = NextResponse.json(safeFolders);
    // 禁用浏览器缓存，确保 CRUD 后数据实时一致
    response.headers.set('Cache-Control', 'no-store, must-revalidate');
    return response;
  } catch (error) {
    console.error("Failed to get folders:", error);
    return NextResponse.json(
      { error: "Failed to get folders" },
      { status: 500 }
    );
  }
}
