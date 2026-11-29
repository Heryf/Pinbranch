import { prisma } from '@/lib/prisma';
import { DEFAULT_FOLDER_DEPTH, normalizeFolderDepth } from '@/lib/utils/folder-tree';

/**
 * 服务端读取当前生效的目录层级上限。
 * 后台设置未初始化 / 数据库异常时回退默认 3 层；
 * normalizeFolderDepth 内部强制锁定硬上限 5 层，防止绕过前端配置超深层级。
 */
export async function getEffectiveFolderDepth(): Promise<number> {
  try {
    const rows = await prisma.siteSetting.findMany({
      where: { key: { in: ['folderDepthControl', 'folderMaxDepth'] } },
      select: { key: true, value: true },
    });
    const map: Record<string, string> = {};
    for (const row of rows) map[row.key] = row.value ?? '';
    return normalizeFolderDepth(map.folderMaxDepth, map.folderDepthControl === 'true');
  } catch {
    return DEFAULT_FOLDER_DEPTH;
  }
}
