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
    value: "© 2024 Pintree. All rights reserved.",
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


  // 社交媒体链接
  {
    key: "githubUrl",
    value: "https://github.com/Pintree-io/pintree",
    type: "string",
    group: "basic",
    description: "GitHub链接"
  },
  {
    key: "discordUrl",
    value: "https://discord.gg/gJTrkHFg",
    type: "string",
    group: "basic",
    description: "Discord链接"
  },
  {
    key: "twitterUrl",
    value: "https://x.com/pintree_io",
    type: "string",
    group: "basic",
    description: "Twitter链接"
  },
  {
    key: "youtubeUrl",
    value: "https://www.youtube.com/channel/UCMvuKFthQyn4eKgJwklOMrw",
    type: "string",
    group: "basic",
    description: "YouTube频道链接"
  },
  {
    key: "linkedinUrl",
    value: "https://linkedin.com/company/pintree",
    type: "string",
    group: "basic",
    description: "LinkedIn链接"
  },
  {
    key: "weixinUrl",
    value: "https://weixin.qq.com/pintree",
    type: "string",
    group: "basic",
    description: "微信公众号链接"
  },
  {
    key: "weiboUrl",
    value: "https://weibo.com/pintree",
    type: "string",
    group: "basic",
    description: "微博主页链接"
  },
  {
    key: "bilibiliUrl",
    value: "https://dribbble.com/Pintree",
    type: "string",
    group: "basic",
    description: "B站主页链接"
  },
  {
    key: "zhihuUrl",
    value: "https://zhihu.com/people/pintree",
    type: "string",
    group: "basic",
    description: "知乎主页链接"
  },

  // SEO设置
  {
    key: "description",
    value: "Organize, manage and share your bookmarks efficiently with Pintree. Features AI-powered organization, custom collections, and seamless bookmark sharing for enhanced productivity.",
    type: "string",
    group: "seo",
    description: "网站描述"
  },
  {
    key: "keywords",
    value: "bookmark manager, bookmark organizer, bookmark collections, bookmark sharing, productivity tools, website organization, link management, bookmark tags, AI bookmarking, digital organization",
    type: "string",
    group: "seo",
    description: "关键词(用逗号分隔)"
  },
  {
    key: "siteUrl",
    value: "https://pintree.io",
    type: "string",
    group: "seo",
    description: "网站URL"
  },
  {
    key: "ogImage",
    value: "https://pintree.io/og-image.png",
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
    value: "Pintree Team",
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
