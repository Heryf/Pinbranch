/**
 * 书签夹「全站统一色板」——服务端首帧注入与后台设置页共用的唯一真相源。
 *
 * 设计约束（2026-12-10 用户确认口径）：
 * - 全站统一：管理员在后台选一次，所有文件夹同色、所有访客一致；不做单文件夹色、不加数据库列。
 * - 每个预设自带「浅色主题显示色」与「深色主题显示色」一对值，两套主题各自协调。
 * - 默认 classic 完全沿用站点原有的浅蓝 / 宝石绿，保证默认观感零变化。
 * - 自定义 hex 严格校验（仅 #RRGGBB），非法或留空一律回退默认，避免 CSS 注入。
 * - 本文件为纯常量 + 纯函数，不含 "use client" / 浏览器 API，可在 Server Component 直接 import。
 */

export interface FolderColorPreset {
  key: string;
  label: string;
  /** 浅色主题下文件夹主色 */
  light: string;
  /** 深色主题下文件夹主色 */
  dark: string;
}

/**
 * 预设色板（顺序即设置页展示顺序）。classic 为默认且与既有配色一致，永不调整，
 * 保证「默认颜色」始终等于站点原始浅蓝 / 宝石绿，可用于恢复原始色。
 * 12-13(b)：其余 7 组提高饱和度并适度提亮（不靠混白提亮，故不会泛白/过浅）。
 */
export const FOLDER_COLOR_PRESETS: FolderColorPreset[] = [
  { key: "classic", label: "默认颜色", light: "#5E9FD6", dark: "#0E9F6E" },
  { key: "emerald", label: "翡翠", light: "#12C48C", dark: "#00B37A" },
  { key: "cyan", label: "青碧", light: "#16B6D8", dark: "#0A9CC4" },
  { key: "violet", label: "紫罗兰", light: "#8A5CF6", dark: "#7D4AE8" },
  { key: "amber", label: "琥珀", light: "#F5A623", dark: "#DE8A00" },
  { key: "coral", label: "珊瑚", light: "#FF6B4A", dark: "#E8502F" },
  { key: "rose", label: "玫瑰", light: "#F2508A", dark: "#DB2F73" },
  { key: "slate", label: "石墨", light: "#5B84AB", dark: "#3F6C99" },
];

export const CUSTOM_THEME_KEY = "custom";
export const DEFAULT_THEME_KEY = "classic";

/** 只允许 #RRGGBB，避免 `red; } body{...}` 之类的 CSS 注入 */
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHex(value: unknown): value is string {
  return typeof value === "string" && HEX_RE.test(value.trim());
}

/** 归一化为大写 hex，非法返回 null */
export function normalizeHex(value: unknown): string | null {
  if (!isValidHex(value)) return null;
  return value.trim().toUpperCase();
}

export interface ResolvedFolderColors {
  light: string;
  dark: string;
}

/**
 * 把后台存储的设置值解析为首帧可安全注入的两个主色。
 * 任何非法输入都回退到默认 classic，绝不把原始字符串拼进 CSS。
 */
export function resolveFolderColors(
  themeRaw: unknown,
  customLightRaw: unknown,
  customDarkRaw: unknown
): ResolvedFolderColors {
  const fallback = FOLDER_COLOR_PRESETS.find((p) => p.key === DEFAULT_THEME_KEY)!;
  const out: ResolvedFolderColors = { light: fallback.light, dark: fallback.dark };

  const theme = typeof themeRaw === "string" ? themeRaw.trim() : "";

  if (theme === CUSTOM_THEME_KEY) {
    const customLight = normalizeHex(customLightRaw);
    const customDark = normalizeHex(customDarkRaw);
    // 两个都填且合法才启用自定义；任一非法就整体回退默认，不产生半自定义的不协调状态
    if (customLight && customDark) return { light: customLight, dark: customDark };
    return out;
  }

  const preset = FOLDER_COLOR_PRESETS.find((p) => p.key === theme);
  if (preset) return { light: preset.light, dark: preset.dark };
  return out;
}
