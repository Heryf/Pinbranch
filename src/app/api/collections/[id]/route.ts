import { prisma } from "@/lib/prisma";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { Prisma } from "@prisma/client";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { name } = body;
    const slug = name ? name.toLowerCase().replace(/\s+/g, '-') : undefined;

    // 安全：白名单字段，防止「批量赋值」攻击。
    // 原先的 `...restData` 会把请求体里任意字段直接写进数据库
    // （例如 viewCount、createdAt，甚至尝试篡改 id / 关联关系）。
    const data: Prisma.CollectionUpdateInput = {};
    if (name !== undefined) data.name = name;
    if (slug !== undefined) data.slug = slug;
    if (body.description !== undefined) data.description = body.description;
    if (body.icon !== undefined) data.icon = body.icon;
    if (body.isPublic !== undefined) data.isPublic = Boolean(body.isPublic);
    if (body.password !== undefined) data.password = body.password;
    if (body.sortOrder !== undefined) data.sortOrder = Number(body.sortOrder);
    if (body.viewStyle !== undefined) data.viewStyle = String(body.viewStyle);
    if (body.sortStyle !== undefined) data.sortStyle = String(body.sortStyle);

    // Check if name or slug already exists (case-insensitive)
    if (name) {
      const existingCollection = await prisma.collection.findFirst({
        where: {
          OR: [
            { 
              name: {
                mode: 'insensitive',
                equals: name
              }
            },
            { 
              slug: {
                mode: 'insensitive',
                equals: slug
              }
            }
          ],
          NOT: {
            id: params.id
          }
        }
      });

      if (existingCollection) {
        return NextResponse.json(
          { error: "The name or slug is already in use" },
          { status: 400 }
        );
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "没有可更新的字段" },
        { status: 400 }
      );
    }

    // Update collection with new slug
    const collection = await prisma.collection.update({
      where: {
        id: params.id,
      },
      data,
    });

    revalidateTag('collections');
    revalidateTag('bookmarks');

    // 安全：不回传密码明文
    const { password: _password, ...safeCollection } = collection;
    return NextResponse.json({
      ...safeCollection,
      isPrivate: !collection.isPublic && !!collection.password,
    });
  } catch (error) {
    console.error("Update collection error:", error);
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return NextResponse.json(
          { error: "The name or slug is already in use" },
          { status: 400 }
        );
      }
    }
    return NextResponse.json(
      { error: "Failed to update collection" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await prisma.collection.delete({
      where: {
        id: params.id
      },
    });

    revalidateTag('collections');
    revalidateTag('bookmarks');

    return NextResponse.json({ message: "删除成功" });
  } catch (error) {
    console.error("Delete collection error:", error);
    return NextResponse.json(
      { error: "Failed to delete collection" },
      { status: 500 }
    );
  }
}

// 批量更新合集排序
export async function PUT(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { collections } = body;

    if (!Array.isArray(collections)) {
      return NextResponse.json(
        { error: "Invalid request: collections must be an array" },
        { status: 400 }
      );
    }

    // 使用事务批量更新排序
    const updates = collections.map((item: { id: string; sortOrder: number }) =>
      prisma.collection.update({
        where: { id: item.id },
        data: { sortOrder: item.sortOrder },
      })
    );

    await prisma.$transaction(updates);

    revalidateTag('collections');
    revalidateTag('bookmarks');

    return NextResponse.json({ message: "排序已更新" });
  } catch (error) {
    console.error("Update sort order error:", error);
    return NextResponse.json(
      { error: "Failed to update sort order" },
      { status: 500 }
    );
  }
}
