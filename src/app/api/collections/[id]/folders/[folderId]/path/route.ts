import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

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
