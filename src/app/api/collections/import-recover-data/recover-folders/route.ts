import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import pLimit from "p-limit";
import { ExportedFolder } from "../../[id]/export/route";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(
  request: Request
) {
  try {
    // 安全：该接口会批量创建合集与文件夹，必须鉴权
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { name, description, folders, collectionId, folderMap } =
      await request.json();

    if (!Array.isArray(folders)) {
      return NextResponse.json({ error: "folders 必须是数组" }, { status: 400 });
    }

    let targetCollection;
    let insideFolderMap: { [key: string]: string }[] = folderMap || [];

    // Handle collection (create new or use existing)
    if (collectionId) {
      targetCollection = await prisma.collection.findUnique({
        where: { id: collectionId },
      });

      if (!targetCollection) {
        throw new Error("Collection not found");
      }
    } else {
      // Check if collection with the same name already exists
      const existingCollection = await prisma.collection.findFirst({
        where: { name: name },
      });

      if (existingCollection) {
        throw new Error("Collection name already exists");
      }

      // Create new collection
      targetCollection = await prisma.collection.create({
        data: {
          name: name,
          description: description,
        },
      });

      // Update database with collectionId as slug
      await prisma.collection.update({
        where: { id: targetCollection.id },
        data: {
          slug: targetCollection.id,
        },
      });
    }

    // Use p-limit to control concurrency, set to 10 concurrent operations
    const limit = pLimit(10);

    // Parallel import of folders, immediately update insideFolderMap
    const folderPromises = folders.map((folder: ExportedFolder) => 
      limit(async () => {
        // Find parent folder ID
        const parentId = folder.parentTempId
          ? insideFolderMap.find(item => item.tempId === folder.parentTempId)?.id
          : undefined;

        // Create folder
        const createdFolder = await prisma.folder.create({
          data: {
            name: folder.name,
            icon: folder.icon,
            sortOrder: folder.sortOrder,
            parentId: parentId,
            collectionId: targetCollection.id,
            isPublic: true,
          },
        });

        // Immediately update insideFolderMap
        const newFolderMap = { tempId: folder.tempId, id: createdFolder.id };
        insideFolderMap.push(newFolderMap);

        return createdFolder;
      })
    );

    // Wait for all folders to be created
    await Promise.all(folderPromises);

    revalidateTag('collections');
    revalidateTag('bookmarks');

    return NextResponse.json({
      message: "文件夹导入成功",
      collectionId: targetCollection.id,
      insideFolderMap: insideFolderMap,
      itemsImported: folders.length,
    });
  } catch (error) {
    console.error("Import error:", error);
    return NextResponse.json(
      { error: "Failed to import folders", details: String(error) },
      { status: 500 }
    );
  }
}