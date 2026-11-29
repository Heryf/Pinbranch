import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { revalidateTag } from "next/cache";
import { getFolderDepth } from "@/lib/utils/folder-tree";
import { getEffectiveFolderDepth } from "@/lib/server/folder-depth";

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { name, icon, isPublic, password, collectionId, parentId } = await request.json();

    // 验证必填字段
    if (!name || !collectionId) {
      return NextResponse.json(
        { error: "Name and collection are required" },
        { status: 400 }
      );
    }

    // 如果指定了parentId,验证父文件夹是否存在且属于同一个集合
    if (parentId) {
      const parentFolder = await prisma.folder.findUnique({
        where: { 
          id: parentId,
          collectionId: collectionId
        }
      });

      if (!parentFolder) {
        return NextResponse.json(
          { error: "Parent folder does not exist or does not belong to this collection" },
          { status: 400 }
        );
      }

      // 服务端层级校验：防止绕过前端直接调用接口创建超深层级
      const collectionFolders = await prisma.folder.findMany({
        where: { collectionId },
        select: { id: true, parentId: true },
      });
      const maxDepth = await getEffectiveFolderDepth();
      if (getFolderDepth(collectionFolders, parentId) >= maxDepth) {
        return NextResponse.json(
          { error: `层级已达上限（最多 ${maxDepth} 层），无法在该文件夹下继续创建` },
          { status: 400 }
        );
      }
    }

    const folder = await prisma.folder.create({
      data: {
        name,
        icon,
        isPublic,
        password,
        collectionId,
        parentId: parentId || null
      },
    });

    // 使相关缓存失效，确保创建后前端立即看到新数据
    revalidateTag(`folders-${collectionId}`);
    revalidateTag('collections');
    revalidateTag('all-folders-tree');
    revalidateTag('bookmarks');

    // 安全：响应中不回传密码明文，只给出 isPrivate 标记
    const { password: _password, ...safeFolder } = folder;
    return NextResponse.json({
      ...safeFolder,
      isPrivate: !folder.isPublic && !!folder.password,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create folder" }, { status: 500 });
  }
}

