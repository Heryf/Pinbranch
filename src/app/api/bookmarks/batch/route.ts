import { prisma } from "@/lib/prisma";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

// 批量删除书签
export async function DELETE(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { ids } = await request.json();

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: "Please provide an array of bookmark IDs" },
        { status: 400 }
      );
    }

    const result = await prisma.bookmark.deleteMany({
      where: {
        id: { in: ids },
      },
    });

    revalidateTag('collections');
    revalidateTag('bookmarks');

    return NextResponse.json({
      message: `Successfully deleted ${result.count} bookmarks`,
      count: result.count,
    });
  } catch (error) {
    console.error("Batch delete bookmarks failed:", error);
    return NextResponse.json(
      { error: "Batch delete bookmarks failed" },
      { status: 500 }
    );
  }
}

// 批量移动书签（更新 folderId）
export async function PATCH(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { ids, folderId, collectionId } = await request.json();

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: "Please provide an array of bookmark IDs" },
        { status: 400 }
      );
    }

    // 验证合集一致性
    const bookmarks = await prisma.bookmark.findMany({
      where: { id: { in: ids } },
      select: { id: true, collectionId: true },
    });

    const differentCollections = bookmarks.filter(
      (b) => b.collectionId !== collectionId
    );
    if (differentCollections.length > 0) {
      return NextResponse.json(
        { error: "Bookmarks must belong to the same collection" },
        { status: 400 }
      );
    }

    // 如果 folderId 不为 null，验证文件夹是否属于该合集
    if (folderId) {
      const folder = await prisma.folder.findUnique({
        where: { id: folderId, collectionId },
      });
      if (!folder) {
        return NextResponse.json(
          { error: "Target folder does not exist or does not belong to this collection" },
          { status: 400 }
        );
      }
    }

    const result = await prisma.bookmark.updateMany({
      where: { id: { in: ids } },
      data: {
        folderId: folderId || null,
        collectionId,
      },
    });

    revalidateTag('collections');
    revalidateTag('bookmarks');

    return NextResponse.json({
      message: `Successfully moved ${result.count} bookmarks`,
      count: result.count,
    });
  } catch (error) {
    console.error("Batch move bookmarks failed:", error);
    return NextResponse.json(
      { error: "Batch move bookmarks failed" },
      { status: 500 }
    );
  }
}

// ===== 任务 H1：批量创建书签（与上面的 DELETE / PATCH 同路由并存，互不污染）=====

export const dynamic = "force-dynamic";

interface IncomingItem {
  title?: string;
  url: string;
  description?: string;
  icon?: string;
}

/** URL 规范化：补协议、小写 host、去 hash、去尾部斜杠、去默认端口 */
function normalizeUrl(raw: string): string | null {
  try {
    let s = (raw || "").trim();
    if (!s) return null;
    if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (!u.hostname) return null;
    u.hash = "";
    const defaultPort = u.protocol === "https:" ? "443" : "80";
    const port = u.port && u.port !== defaultPort ? `:${u.port}` : "";
    const path = u.pathname.replace(/\/+$/, "") || "";
    return `${u.protocol}//${u.hostname.toLowerCase()}${port}${path}${u.search}`;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { collectionId, folderId, items, force } = body as {
      collectionId?: string;
      folderId?: string | null;
      items?: IncomingItem[];
      /** 二次提交：用户在 ambiguous 对比清单里选「保留」的条目，跳过去重直接写入 */
      force?: boolean;
    };

    if (!collectionId) {
      return NextResponse.json({ error: "collectionId is required" }, { status: 400 });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "items must be a non-empty array" }, { status: 400 });
    }

    // 归属校验：与单条创建 /api/bookmarks 同款逻辑
    const targetFolderId = folderId && folderId !== "none" ? folderId : null;
    if (targetFolderId) {
      const folder = await prisma.folder.findUnique({
        where: { id: targetFolderId, collectionId },
      });
      if (!folder) {
        return NextResponse.json(
          { error: "Selected folder does not exist or does not belong to this collection" },
          { status: 400 }
        );
      }
    }

    const normalized = items.map((it) => ({
      ...it,
      normUrl: normalizeUrl(it?.url || ""),
    }));

    const failed: { index: number; reason: string }[] = [];
    const skippedExact: number[] = [];
    const ambiguous: {
      index: number;
      existing: { title: string; url: string; description: string | null };
      incoming: { title: string; url: string; description: string | null };
    }[] = [];
    const candidates: { index: number; data: any }[] = [];

    // 1) 逐条 URL 校验 + 同批内两级去重（第一条作为新条目参与比对）
    const seen = new Map<string, { title: string; description: string | null }>();
    for (let i = 0; i < normalized.length; i++) {
      const it = normalized[i];
      if (!it.normUrl) {
        failed.push({ index: i, reason: "URL 无效或为空" });
        continue;
      }
      const title = (it.title || "").trim() ||
        it.normUrl.replace(/^https?:\/\//, "").split("/")[0];
      const description = (it.description || "").trim() || null;
      const icon = (it.icon || "").trim() || null;
      const prev = seen.get(it.normUrl);
      if (prev) {
        if (prev.title === title && (prev.description || "") === (description || "")) {
          skippedExact.push(i);
        } else {
          ambiguous.push({
            index: i,
            existing: { title: prev.title, url: it.normUrl, description: prev.description },
            incoming: { title, url: it.normUrl, description },
          });
        }
        continue;
      }
      seen.set(it.normUrl, { title, description });
      candidates.push({
        index: i,
        data: {
          title,
          url: it.normUrl,
          description,
          icon,
          collectionId,
          ...(targetFolderId ? { folderId: targetFolderId } : {}),
          isFeatured: false,
          viewCount: 0,
        },
      });
    }

    // 2) 与库内已有书签比对；force 时跳过，用于用户确认后的二次补写
    if (!force) {
      const existingRows = await prisma.bookmark.findMany({
        where: { collectionId },
        select: { url: true, title: true, description: true },
      });
      const existingByUrl = new Map<string, { title: string; url: string; description: string | null }>();
      for (const row of existingRows) {
        const key = normalizeUrl(row.url) || row.url;
        if (!existingByUrl.has(key)) {
          existingByUrl.set(key, {
            title: row.title,
            url: row.url,
            description: row.description || null,
          });
        }
      }
      const keep: typeof candidates = [];
      for (const c of candidates) {
        const hit = existingByUrl.get(c.data.url as string);
        if (!hit) {
          keep.push(c);
          continue;
        }
        const sameMeta = hit.title === c.data.title &&
          (hit.description || "") === (c.data.description || "");
        if (sameMeta) {
          skippedExact.push(c.index);
        } else {
          ambiguous.push({
            index: c.index,
            existing: hit,
            incoming: {
              title: c.data.title,
              url: c.data.url,
              description: c.data.description,
            },
          });
        }
      }
      candidates.length = 0;
      candidates.push(...keep);
    }

    // 3) sortOrder 顺序递增
    const maxRow = await prisma.bookmark.findFirst({
      where: { collectionId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    let nextOrder = (maxRow?.sortOrder ?? 0) + 1;
    for (const c of candidates) c.data.sortOrder = nextOrder++;

    // 4) 分批写入（避免一次请求开过多连接）；部分失败不回滚已成功条目
    let created = 0;
    const BATCH_SIZE = 20;
    for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
      const chunk = candidates.slice(i, i + BATCH_SIZE);
      try {
        await prisma.bookmark.createMany({
          data: chunk.map((c) => c.data),
          skipDuplicates: false,
        });
        created += chunk.length;
      } catch {
        // 整批失败时逐条重试，定位到具体下标
        for (const c of chunk) {
          try {
            await prisma.bookmark.create({ data: c.data });
            created += 1;
          } catch {
            failed.push({ index: c.index, reason: "写入失败" });
          }
        }
      }
    }

    if (created > 0) {
      revalidateTag('collections');
      revalidateTag('bookmarks');
    }

    return NextResponse.json({
      created,
      skippedExact: skippedExact.length,
      ambiguous,
      failed,
    });
  } catch (error) {
    console.error("Batch create bookmarks failed:", error);
    return NextResponse.json(
      { error: "Batch create bookmarks failed" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
