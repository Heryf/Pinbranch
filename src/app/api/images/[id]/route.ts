import { NextRequest, NextResponse } from 'next/server'
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";

/** 允许直接输出的图片 MIME 白名单（排除 SVG，避免同源脚本执行） */
const SAFE_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const image = await prisma.image.findUnique({
      where: { id: params.id }
    })

    if (!image) {
      return new NextResponse(null, { status: 404 })
    }

    // 安全：Image 模型带 isPublic 字段，但此前这里完全没校验，
    // 任何人只要拿到 / 猜到 id 就能读取非公开图片（越权访问）。
    if (!image.isPublic) {
      const session = await getServerSession(authOptions);
      if (!session?.user) {
        return new NextResponse(null, { status: 404 })
      }
    }

    // 安全：非图片类型一律拒绝，避免用 SVG / HTML 在站点同源下执行脚本
    const mimeType = SAFE_IMAGE_MIME.has(image.mimeType) ? image.mimeType : 'application/octet-stream';

    return new NextResponse(new Uint8Array(image.data), {
      headers: {
        'Content-Type': mimeType,
        'Content-Length': image.size.toString(),
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        // 保持原有缓存策略不变（后台替换图片后前端能立刻生效）
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0'
      }
    })
  } catch {
    return new NextResponse(null, { status: 500 })
  }
}
