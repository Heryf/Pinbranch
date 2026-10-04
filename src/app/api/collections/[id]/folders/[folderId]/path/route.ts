import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

export async function GET(
  request: Request,
  { params }: { params: { id: string; folderId: string } }
) {
  try {
    // 等待参数解析
    const { id, folderId } = await Promise.resolve(params);

    // 验证参数
    if (!id || !folderId) {
      return NextResponse.json(
        { error: "Missing required parameters" },
        { status: 400 }
      );
    }

    // 安全：合集级访问控制。路径会泄露私有合集的文件夹名称链。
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

    // 单次查出该合集的全部文件夹，在内存中回溯父级构建路径。
    // 原先使用 while 循环逐级查询数据库，深层文件夹会产生 N 次跨区查询往返。
    const folders = await prisma.folder.findMany({
      where: { collectionId: id },
      select: { id: true, name: true, parentId: true },
    });

    const folderById = new Map(folders.map((f) => [f.id, f]));
    const path: { id: string; name: string }[] = [];
    const visited = new Set<string>();
    let current = folderById.get(folderId);

    while (current && !visited.has(current.id)) {
      visited.add(current.id); // 环路防护
      path.unshift({
        id: current.id,
        name: current.name,
      });
      current = current.parentId ? folderById.get(current.parentId) : undefined;
    }

    // 不设置长缓存：文件夹移动后路径会变化，需保证实时准确
    return NextResponse.json(path);
  } catch (error) {
    console.error("Failed to get folder path:", error);
    return NextResponse.json(
      { error: "Failed to get folder path" },
      { status: 500 }
    );
  }
}
