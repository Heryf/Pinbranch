"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

const STORAGE_KEY = "pinbranch-theme";
/** 旧版存储键，仅用于兼容迁移，不再写入 */
const LEGACY_STORAGE_KEY = "pintree-theme";

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const safeGetItem = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const safeSetItem = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 隐私模式 / 夸克 WebView 等环境下忽略写入失败
  }
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // 初始占位为 light；mount 时按 <html> 上已同步设置的 dark class 校正 React state，
  // 避免初次渲染把 head 内联脚本设置的 class 又移除造成 FOUC。
  const [theme, setTheme] = useState<Theme>("light");
  const [mounted, setMounted] = useState(false);
  // 记录最近一次切换的序号，避免快速连点时前一次的回调提前解除过渡抑制
  const toggleSeqRef = useRef(0);

  useEffect(() => {
    setMounted(true);
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    // 同步 color-scheme：声明页面已自行适配深浅色，
    // 阻止部分手机浏览器/WebView（微信、夸克等）对页面做「强制暗黑」像素反色
    // ——那会把白色纸张反成黑色（文件夹区域颜色失真的根源）
    try {
      root.style.colorScheme = theme;
    } catch {
      // 老浏览器不支持 style.colorScheme，忽略
    }
    safeSetItem(STORAGE_KEY, theme);
  }, [theme, mounted]);

  const toggleTheme = useCallback(() => {
    const root = document.documentElement;
    const seq = ++toggleSeqRef.current;
    const next: Theme = root.classList.contains("dark") ? "light" : "dark";
    // 1) 加上过渡约束类：窗口内只允许颜色类属性做 180ms 渐变，几何 / transform 锁死
    root.classList.add("theme-switching");
    // 2) 同步落主题类与 color-scheme，确保与约束窗口同帧生效。
    //    旧实现依赖 useEffect（paint 之后），可能落在窗口之外而让元素改用
    //    自身的 transition-all duration-500，重新引入尺寸 / 形变过渡。
    if (next === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      root.style.colorScheme = next;
    } catch {
      // 老浏览器不支持 style.colorScheme，忽略
    }
    safeSetItem(STORAGE_KEY, next);
    setTheme(next);
    // 3) 覆盖完整颜色渐变期后移除约束类，恢复 hover/active 微交互。
    //    rAF×2 实测仅 1 帧（~16ms），远短于 180ms 渐变，故改用定时窗口；
    //    仅最后一次切换负责移除，防止连点时序竞争。
    window.setTimeout(() => {
      if (seq === toggleSeqRef.current) {
        root.classList.remove("theme-switching");
      }
    }, 200);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}