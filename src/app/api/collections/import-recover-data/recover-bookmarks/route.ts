import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { ExportedBookmark } from "../../[id]/export/route";
import pLimit from "p-limit";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
) {
  try {
    // 安全：该接口会批量创建书签，必须鉴权
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Parse imported data
    const { bookmarks, collectionId, folderMap } = await request.json();

    if (!Array.isArray(bookmarks)) {
      return NextResponse.json({ error: "bookmarks 必须是数组" }, { status: 400 });
    }


    // Set concurrency limit, for example, process 5 bookmarks simultaneously
    const limit = pLimit(10);

    // Use p-limit to concurrently import bookmarks
    const importedBookmarks = await Promise.all(
      bookmarks.map((bookmark: ExportedBookmark) => 
        limit(async () => {
          const folderId = bookmark.folderTempId
            ? folderMap.find((item: any) => item.tempId === bookmark.folderTempId)?.id
            : undefined;

          return prisma.bookmark.create({
            data: {
              title: bookmark.title,
              url: bookmark.url,
              description: bookmark.description,
              icon: bookmark.icon,
              isFeatured: bookmark.isFeatured,
              sortOrder: bookmark.sortOrder,
              collectionId: collectionId,
              folderId: folderId,
              tags: {
                connectOrCreate: bookmark.tags.map((tagName) => ({
                  where: {
                    name: tagName,
                  },
                  create: {
                    name: tagName,
                  },
                })),
              },
            },
          });
        })
      )
    );

    revalidateTag('collections');
    revalidateTag('bookmarks');

    return NextResponse.json({
      message: "书签导入成功",
      importedBookmarkCount: importedBookmarks.length,
    });
  } catch (error) {
    console.error("Import bookmarks error:", error);
    return NextResponse.json(
      { error: "Failed to import bookmarks", details: String(error) },
      { status: 500 }
    );
  }
}