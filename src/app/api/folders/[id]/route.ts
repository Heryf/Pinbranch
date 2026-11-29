import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { revalidateTag } from "next/cache";
import {
  getDescendantIds,
  getFolderDepth,
  getSubtreeHeight,
} from "@/lib/utils/folder-tree";
import { getEffectiveFolderDepth } from "@/lib/server/folder-depth";

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const folder = await prisma.folder.findUnique({
      where: { id: params.id },
    });

    if (!folder) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    await prisma.folder.delete({
      where: { id: params.id },
    });

    // 缓存失效
    revalidateTag(`folders-${folder.collectionId}`);
    revalidateTag('collections');
    revalidateTag('all-folders-tree');
    revalidateTag('bookmarks');

    return NextResponse.json({ message: "删除成功" });
  } catch (error) {
    console.error("Delete folder failed:", error);
    return NextResponse.json({ error: "Delete folder failed" }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const data = await request.json();

    const folder = await prisma.folder.findUnique({
      where: { id: params.id },
    });

    if (!folder) {
      return NextResponse.json({ error: "Folder not found" }, { status: 404 });
    }

    const password = data.password === "" || data.password === null ? null : data.password;

    // 移动文件夹时的安全校验：防止形成循环引用 + 防止超出层级上限
    if (data.parentId) {
      if (data.parentId === params.id) {
        return NextResponse.json(
          { error: "不能将文件夹移动到它自己下面" },
          { status: 400 }
        );
      }

      // 一次取出该合集的全部文件夹，用于内存中做树结构校验
      const collectionFolders = await prisma.folder.findMany({
        where: { collectionId: folder.collectionId },
        select: { id: true, parentId: true },
      });

      if (!collectionFolders.some((f) => f.id === data.parentId)) {
        return NextResponse.json(
          { error: "目标父文件夹不存在或不属于该合集" },
          { status: 400 }
        );
      }

      // 禁止移动到自己的子孙节点下（否则会形成环，递归渲染时会导致栈溢出）
      if (getDescendantIds(collectionFolders, params.id).has(data.parentId)) {
        return NextResponse.json(
          { error: "不能将文件夹移动到它自己的子文件夹下" },
          { status: 400 }
        );
      }

      const maxDepth = await getEffectiveFolderDepth();
      const targetDepth = getFolderDepth(collectionFolders, data.parentId);
      const subtreeHeight = getSubtreeHeight(collectionFolders, params.id);
      if (targetDepth + subtreeHeight > maxDepth) {
        return NextResponse.json(
          {
            error: `移动后最深层级将达到第 ${targetDepth + subtreeHeight} 层，超出上限（最多 ${maxDepth} 层）`,
          },
          { status: 400 }
        );
      }
    }

    const updatedFolder = await prisma.folder.update({
      where: { id: params.id },
      data: {
        name: data.name,
        icon: data.icon,
        isPublic: data.isPublic,
        password: password,
        sortOrder: data.sortOrder,
        parentId: data.parentId,
      },
    });

    // 缓存失效
    revalidateTag(`folders-${folder.collectionId}`);
    revalidateTag('collections');
    revalidateTag('all-folders-tree');
    revalidateTag('bookmarks');

    // 安全：响应中不回传密码明文
    const { password: _password, ...safeFolder } = updatedFolder;
    return NextResponse.json({
      ...safeFolder,
      isPrivate: !updatedFolder.isPublic && !!updatedFolder.password,
    });
  } catch (error) {
    console.error("Update folder failed:", error);
    return NextResponse.json({ error: "Update folder failed" }, { status: 500 });
  }
}
