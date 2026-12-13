export interface SettingItem {
  key: string;
  value: string;
  type: 'string' | 'number' | 'boolean' | 'json';
  group: 'basic' | 'seo' | 'feature' | 'analytics';
  description?: string;
}

export const defaultSettings: SettingItem[] = [
  // 基础设置
  {
    key: "websiteName",
    value: "Pinbranch",
    type: "string",
    group: "basic",
    description: "网站名称"
  },
  {
    key: "logoUrl",
    value: "/logo.png",
    type: "string",
    group: "basic",
    description: "网站Logo (建议尺寸: 520x120px)"
  },
  {
    key: "faviconUrl",
    value: "/favicon.ico",
    type: "string",
    group: "basic",
    description: "网站图标"
  },
  {
    key: "copyrightText",
    value: "© 2026 Pinbranch. All rights reserved.",
    type: "string",
    group: "basic",
    description: "版权信息"
  },
  {
    key: "contactEmail",
    value: "",
    type: "string",
    group: "basic",
    description: "联系邮箱"
  },
  {
    key: "showCommunityLinks",
    value: "true",
    type: "boolean",
    group: "basic",
    description: "前端展示交流平台入口（关闭后前端不渲染该区块）"
  },

  // 社交媒体 / 交流平台链接
  {
    key: "githubUrl",
    value: "https://github.com/Heryf/Pinbranch",
    type: "string",
    group: "basic",
    description: "GitHub链接"
  },
  {
    key: "discordUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "Discord交流群链接"
  },
  {
    key: "twitterUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "Twitter链接"
  },
  {
    key: "youtubeUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "YouTube频道链接"
  },
  {
    key: "linkedinUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "LinkedIn链接"
  },
  {
    key: "weixinUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "微信公众号链接"
  },
  {
    key: "weiboUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "微博主页链接"
  },
  {
    key: "bilibiliUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "B站主页链接"
  },
  {
    key: "zhihuUrl",
    value: "",
    type: "string",
    group: "basic",
    description: "知乎主页链接"
  },

  // SEO设置
  {
    key: "description",
    value: "Pinbranch - 一个简洁高效的书签导航与管理平台",
    type: "string",
    group: "seo",
    description: "网站描述"
  },
  {
    key: "keywords",
    value: "书签管理, 书签导航, Pinbranch, bookmark manager, navigation",
    type: "string",
    group: "seo",
    description: "关键词(用逗号分隔)"
  },
  {
    key: "siteUrl",
    value: "https://heryf.ccwu.cc",
    type: "string",
    group: "seo",
    description: "网站URL"
  },
  {
    key: "ogImage",
    value: "/og-image.png",
    type: "string",
    group: "seo",
    description: "社交分享图片"
  },
  {
    key: "robots",
    value: "index, follow",
    type: "string",
    group: "seo",
    description: "搜索引擎爬虫设置"
  },
  {
    key: "author",
    value: "Pinbranch",
    type: "string",
    group: "seo",
    description: "作者信息"
  },

  // 统计分析
  {
    key: "googleAnalyticsId",
    value: "",
    type: "string",
    group: "analytics",
    description: "Google Analytics ID"
  },
  {
    key: "clarityId",
    value: "",
    type: "string",
    group: "analytics",
    description: "Microsoft Clarity ID"
  },

  // 功能设置
  {
    key: "enableSearch",
    value: "true",
    type: "boolean",
    group: "feature",
    description: "启用搜索功能"
  },
  {
    key: "showSearchPath",
    value: "true",
    type: "boolean",
    group: "feature",
    description: "搜索结果中显示书签所在路径"
  },
  {
    key: "folderDepthControl",
    value: "false",
    type: "boolean",
    group: "feature",
    description: "启用目录层级上限调节（关闭时固定为默认 3 层）"
  },
  {
    key: "folderMaxDepth",
    value: "3",
    type: "number",
    group: "feature",
    description: "目录树最大层级（可设 1~5，硬上限锁定 5 层）"
  },
  {
    key: "sidebarDisplay",
    value: "expanded",
    type: "string",
    group: "feature",
    description: "前台侧边栏默认显示方式：expanded 正常展开 / icon 仅显示图标 / collapsed 默认收起（左上角按钮恒可点开）"
  },
  {
    key: "folderColorTheme",
    value: "classic",
    type: "string",
    group: "feature",
    description: "书签夹全站配色预设 key（custom 表示用下方两个自定义色）"
  },
  {
    key: "folderColorCustomLight",
    value: "",
    type: "string",
    group: "feature",
    description: "自定义书签夹颜色：浅色主题主色（#RRGGBB）"
  },
  {
    key: "folderColorCustomDark",
    value: "",
    type: "string",
    group: "feature",
    description: "自定义书签夹颜色：深色主题主色（#RRGGBB）"
  },
];

export const defaultImages = [
  {
    name: "logo.png",
    image: "/default-images/logo.png",
    type: "default",
    settingKeys: [
      {
        key: "logoUrl",
      },
    ],
  },
  {
    name: "favicon.ico",
    image: "/default-images/favicon.ico",
    type: "default",
    settingKeys: [
      {
        key: "faviconUrl",
      },
    ],
  },
  {
    name: "og-image.png",
    image: "/default-images/og-image.png",
    type: "default",
    settingKeys: [
      {
        key: "ogImage",
      },
    ],
  },
];
