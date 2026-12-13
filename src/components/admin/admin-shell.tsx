"use client";

/**
 * 后台布局是 server component，用这个 client 壳承载 SidebarProvider。
 * 后台侧边栏默认展开、可点开；前台的「侧边栏默认显示方式」全局设置不作用于后台。
 */
import { SidebarProvider } from "@/components/ui/sidebar";

export function AdminShell({ children }: { children: React.ReactNode }) {
  return <SidebarProvider defaultOpen>{children}</SidebarProvider>;
}
