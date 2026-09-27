/**
 * 文件夹树通用工具
 *
 * 统一处理文件夹的层级计算、树展平、后代查询与循环引用防护，
 * 供 CreateFolderDialog / EditFolderDialog 及后端 API 复用。
 */

/** 允许的最大文件夹层级（根级文件夹为第 1 层） */
export const MAX_FOLDER_DEPTH = 10;

export interface FolderRef {
  id: string;
  parentId?: string | null;
}

export interface FolderLike extends FolderRef {
  name: string;
}

export interface FolderOption {
  id: string;
  /** 带层级缩进的展示文案 */
  label: string;
  /** 该文件夹自身所处层级（根级 = 1） */
  depth: number;
  /** 是否已到达层级上限（不可再作为父级） */
  atLimit: boolean;
}

/** 按 parentId 分组的索引 */
function groupByParent<T extends FolderRef>(folders: T[]): Map<string | null, T[]> {
  const byParent = new Map<string | null, T[]>();
  for (const folder of folders) {
    const key = folder.parentId || null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(folder);
  }
  return byParent;
}

/**
 * 计算指定文件夹的层级（根级 = 1）。
 * 传入 null / 空字符串表示"根目录"，返回 0。
 * 内置环路防护，即使数据异常也不会死循环。
 */
export function getFolderDepth(folders: FolderRef[], folderId: string | null | undefined): number {
  if (!folderId) return 0;

  const byId = new Map(folders.map((f) => [f.id, f]));
  const visited = new Set<string>();
  let depth = 0;
  let current = byId.get(folderId);

  while (current) {
    if (visited.has(current.id)) break; // 检测到循环引用，立即中止
    visited.add(current.id);
    depth += 1;
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return depth;
}

/**
 * 获取指定文件夹的全部后代 ID（不含自身）。
 * 用于移动文件夹时排除"自己及子孙"，避免形成循环引用。
 */
export function getDescendantIds(folders: FolderRef[], folderId: string): Set<string> {
  const byParent = groupByParent(folders);
  const descendants = new Set<string>();
  const stack: string[] = [folderId];

  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const child of byParent.get(current) || []) {
      if (descendants.has(child.id)) continue;
      descendants.add(child.id);
      stack.push(child.id);
    }
  }

  return descendants;
}

/**
 * 将文件夹列表展平为带层级缩进的下拉选项。
 *
 * @param folders    全量文件夹（需包含所有层级）
 * @param excludeIds 需要整棵子树排除的节点（如移动时的"自身 + 后代"）
 */
export function buildFolderOptions(
  folders: FolderLike[],
  excludeIds?: Set<string>
): FolderOption[] {
  const byParent = groupByParent(folders);
  const result: FolderOption[] = [];

  const walk = (parent: string | null, depth: number) => {
    for (const folder of byParent.get(parent) || []) {
      // 被排除的节点连同其整棵子树一起跳过
      if (excludeIds?.has(folder.id)) continue;

      const currentDepth = depth + 1;
      const indent = "\u00A0\u00A0\u00A0\u00A0".repeat(depth);
      const prefix = depth > 0 ? "└ " : "";

      result.push({
        id: folder.id,
        label: `${indent}${prefix}${folder.name}`,
        depth: currentDepth,
        atLimit: currentDepth >= MAX_FOLDER_DEPTH,
      });

      walk(folder.id, currentDepth);
    }
  };

  walk(null, 0);
  return result;
}

/**
 * 获取以 folderId 为根的子树高度（自身算 1 层）。
 * 用于移动文件夹时判断"整棵子树搬到新位置后"是否超限。
 * 内置环路防护。
 */
export function getSubtreeHeight(folders: FolderRef[], folderId: string): number {
  const byParent = groupByParent(folders);
  const visited = new Set<string>();
  let maxDepth = 0;

  const walk = (id: string, depth: number) => {
    if (visited.has(id)) return;
    visited.add(id);
    if (depth > maxDepth) maxDepth = depth;
    for (const child of byParent.get(id) || []) {
      walk(child.id, depth + 1);
    }
  };

  walk(folderId, 1);
  return maxDepth;
}

/**
 * 校验「在 parentId 下新建/移动文件夹」是否会超出层级上限。
 * 返回 null 表示合法，否则返回错误提示文案。
 */
export function validateTargetDepth(
  folders: FolderRef[],
  parentId: string | null | undefined
): string | null {
  const parentDepth = getFolderDepth(folders, parentId);
  if (parentDepth >= MAX_FOLDER_DEPTH) {
    return `层级已达上限（最多 ${MAX_FOLDER_DEPTH} 层），无法在该文件夹下继续创建`;
  }
  return null;
}
