import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: { slug: string } }
) {
  try {
    const { slug } = await Promise.resolve(params);
    
    const collection = await prisma.collection.findFirst({
      where: {
        slug,
        isPublic: true
      }
    });

    if (!collection) {
      return NextResponse.json(
        { error: "Collection not found" },
        { status: 404 }
      );
    }

    // 安全：不回传密码明文
    const { password, ...safeCollection } = collection;
    return NextResponse.json({
      ...safeCollection,
      isPrivate: !collection.isPublic && !!password,
    });
  } catch (error) {
    console.error("Failed to get collection:", error);
    return NextResponse.json(
      { error: "Failed to get collection" },
      { status: 500 }
    );
  }
} 