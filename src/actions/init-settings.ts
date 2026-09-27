"use server";

import { prisma } from "@/lib/prisma";
import { defaultSettings, defaultImages } from "@/lib/defaultSettings";
import pLimit from "p-limit"; // 推荐使用 p-limit 控制并发
import { readFile } from "fs/promises";
import path from "path";

/**
 * 从本地 public/ 目录读取内置默认图片。
 *
 * 安全说明：此前这里用 `headers()` 里的 Referer / Host 拼出 baseUrl，
 * 再 `${baseUrl}${imagePath}` 去 fetch —— 攻击者只要伪造 Referer，
 * 就能让服务端去请求任意外部地址（SSRF）。
 * 这些图片本来就是随项目一起打包的静态资源，直接读磁盘即可，
 * 既消除 SSRF，也省掉一次 HTTP 往返。
 */
async function readPublicAsset(assetPath: string): Promise<Buffer> {
  const normalized = assetPath.replace(/^\/+/, "");
  const fullPath = path.join(process.cwd(), "public", normalized);
  return readFile(fullPath);
}

export async function updateSettingsWithDefaults() {
  try {
    // 使用并发处理
    const limit = pLimit(5); // 限制 5 个并发请求

    // 并发处理设置
    await Promise.all(
      defaultSettings.map((setting) =>
        limit(() =>
          prisma.siteSetting.upsert({
            where: { key: setting.key },
            update: {},
            create: {
              key: setting.key,
              value: setting.value,
              type: setting.type,
              group: setting.group,
              description: setting.description,
            },
          })
        )
      )
    );

    // 并发处理图片
    await Promise.all(
      defaultImages.map(async (imageData) => {

        for (const settingKey of imageData.settingKeys || []) {
          const setting = await prisma.siteSetting.findUnique({
            where: { key: settingKey.key },
          });

          if (setting) {
            const existingSettingImage = await prisma.settingImage.findFirst({
              where: { settingId: setting.id },
            });

            if (!existingSettingImage) {
              const imagesToProcess = imageData.images || [imageData.image];

              await Promise.all(
                imagesToProcess.map(async (imagePath) => {
                  const buffer = await readPublicAsset(imagePath);

                  const image = await prisma.image.create({
                    data: {
                      name: imageData.name,
                      data: buffer,
                      mimeType: getMimeType(imagePath),
                      type: imageData.type,
                      size: buffer.byteLength,
                      isPublic: true,
                    },
                  });

                  await prisma.settingImage.create({
                    data: {
                      settingId: setting.id,
                      imageId: image.id,
                      description: `Default ${imageData.name} for ${settingKey.key}`,
                    },
                  });
                })
              );
            }
          }
        }
      })
    );
  } catch (error) {
    console.error("Failed to update settings:", error);
    throw error;
  }
}

// 获取文件的 MIME 类型
function getMimeType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "ico":
      return "image/x-icon";
    default:
      return "application/octet-stream";
  }
}
