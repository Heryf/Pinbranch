"use client";

import { useSettings } from "@/hooks/use-settings";
import Link from "next/link";
import {
  Github,
  Twitter,
  Youtube,
  Linkedin,
  MessageCircle,
  Globe,
  BookOpen,
  Tv,
  Mail,
} from "lucide-react";

/** 后台「社交媒体 / 交流平台」里配置的入口，统一由 showCommunityLinks 开关控制 */
const COMMUNITY_LINKS = [
  { key: "githubUrl", icon: Github, label: "GitHub" },
  { key: "twitterUrl", icon: Twitter, label: "Twitter / X" },
  { key: "discordUrl", icon: MessageCircle, label: "Discord 交流群" },
  { key: "weixinUrl", icon: MessageCircle, label: "微信公众号" },
  { key: "weiboUrl", icon: Globe, label: "微博" },
  { key: "bilibiliUrl", icon: Tv, label: "B站" },
  { key: "zhihuUrl", icon: BookOpen, label: "知乎" },
  { key: "youtubeUrl", icon: Youtube, label: "YouTube" },
  { key: "linkedinUrl", icon: Linkedin, label: "LinkedIn" },
  { key: "contactEmail", icon: Mail, label: "联系邮箱" },
];

export function Footer() {
  const { settings } = useSettings("basic");
  const siteName = settings?.websiteName || "Pinbranch";
  const showCommunity = settings?.showCommunityLinks !== "false";
  const links = COMMUNITY_LINKS.filter(({ key }) => !!settings?.[key]);

  return (
    <footer className="w-full border-t-2 border-border/70 bg-background">
      {/*
        三列 grid 永远存在：showCommunityLinks 只切第三列的「内容」，不切列。
        版权列是 auto 宽度 + justify-self-center，位置只由 grid 列决定，
        与两侧内容多少完全无关（关掉社交入口也不会漂到最右下角）。
        小屏 <768px 改单列堆叠并居中，顺序：版权 / 支持方 / 社交入口。
        禁止 justify-between + flex-1 占位，禁止 absolute 悬浮居中。
      */}
      <div className="mx-auto grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 py-3 text-center md:text-left">
        {/* 左侧：上游项目署名（MIT 协议要求保留原作者信息） */}
        <div className="order-2 md:order-1 flex min-w-0 items-center justify-center gap-1 justify-self-center text-sm text-muted-foreground md:justify-start md:justify-self-start">
          <img src="/logo.svg" alt={`${siteName} Logo`} className="h-4 w-4" />
          由{" "}
          <Link
            href="https://pintree.io"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary transition-colors hover:text-primary/90"
          >
            Pintree
          </Link>{" "}
          提供支持
        </div>

        {/* 中间：版权。桌面 nowrap 保证不被裁切；小屏允许换行，始终完整可见 */}
        <div className="order-1 md:order-2 min-w-0 justify-self-center overflow-visible whitespace-normal break-words text-center text-sm text-muted-foreground md:whitespace-nowrap">
          <span>{settings.copyrightText}</span>
        </div>

        {/* 右侧：交流平台入口。列容器恒存在，开关关闭时只留空，不移除 DOM 列 */}
        <div className="order-3 md:order-3 min-w-0 justify-self-center overflow-visible md:justify-self-end">
          {showCommunity && links.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 md:justify-end">
              {links.map(({ key, icon: Icon, label }) => {
                const value = settings[key];
                const isEmail = key === "contactEmail";
                return (
                  <Link
                    key={key}
                    href={isEmail ? `mailto:${value}` : value}
                    target={isEmail ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                    aria-label={label}
                    title={label}
                  >
                    <Icon className="h-5 w-5" />
                  </Link>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </footer>
  );
}
