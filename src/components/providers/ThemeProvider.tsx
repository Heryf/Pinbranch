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
    safeSetItem(STORAGE_KEY, theme);
  }, [theme, mounted]);

  const toggleTheme = useCallback(() => {
    const root = document.documentElement;
    const seq = ++toggleSeqRef.current;
    // 1) 立即加上全局过渡抑制类，所有 transition-* 元素在同一帧完成颜色切换
    root.classList.add("theme-switching");
    // 2) 切换主题（触发 CSS 变量更新）
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
    // 3) 两帧后移除抑制类，恢复 hover/active 等微交互的平滑过渡
    //    rAF×2 保证浏览器已用新颜色重绘完成，再放行动画
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        // 只有最后一次切换才负责移除，防止连点时的时序竞争
        if (seq === toggleSeqRef.current) {
          root.classList.remove("theme-switching");
        }
      });
    });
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