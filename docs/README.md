# 文档索引

Pinbranch 项目文档按用途分类如下。所有文档位于 `docs/` 目录。

## 部署与运维

| 文档 | 说明 |
|---|---|
| [DEPLOYMENT.md](./DEPLOYMENT.md) | 部署指南：环境变量、Vercel 配置、首次初始化流程 |
| [VERCEL_FIX.md](./VERCEL_FIX.md) | Vercel 部署失败的问题诊断与修复记录 |
| [MIGRATION.md](./MIGRATION.md) | 数据库迁移指南（Prisma migrate 在生产环境的用法） |

## 性能优化

| 文档 | 说明 |
|---|---|
| [PERFORMANCE_ANALYSIS.md](./PERFORMANCE_ANALYSIS.md) | V1：页面加载性能优化分析报告（首轮瓶颈诊断） |
| [PERFORMANCE_ANALYSIS_V2.md](./PERFORMANCE_ANALYSIS_V2.md) | V2：与参考站点的深度对比分析（P0-P2 优先级方案） |
| [FEASIBILITY_ANALYSIS.md](./FEASIBILITY_ANALYSIS.md) | 对 V2 方案中 P0-P2 的可行性分析与实施评估 |
| [WORK_DETAIL.md](./WORK_DETAIL.md) | 优化工作明细与备份记录 |

## 项目信息

| 文档 | 说明 |
|---|---|
| [CHANGELOG.md](./CHANGELOG.md) | 从上游 Pintree 到当前版本的全部修改记录 |
| [NOTICE.md](./NOTICE.md) | 开源声明与第三方依赖许可 |
| [README-zh.md](./README-zh.md) | 中文版项目说明（根目录 README.md 的对照） |

## 视觉验证存档

| 文件 | 说明 |
|---|---|
| [screenshots/theme-light.png](./screenshots/theme-light.png) | 浅色主题渲染验证截图 |
| [screenshots/theme-dark.png](./screenshots/theme-dark.png) | 深色主题渲染验证截图 |
| [screenshots/theme-light2.png](./screenshots/theme-light2.png) | 深→浅切换后验证截图（用于确认双向切换一致性） |

## 目录结构约定

```
pintree-deploy/
├── docs/                 文档（本目录）
│   └── screenshots/      验证截图存档
├── prisma/               数据库 schema 与迁移
├── public/               静态资源
│   ├── assets/           页面内引用的图标与小图
│   ├── default-images/   系统默认图片（logo/favicon/轮播图等，可被后台覆盖）
│   └── favicon/          站点图标多尺寸集合
├── scripts/              部署与构建脚本
└── src/
    ├── actions/          Server Actions
    ├── app/              Next.js App Router（页面 + API 路由）
    ├── components/       UI 组件（admin / bookmark / collection / search / website）
    ├── hooks/            自定义 React Hooks
    └── lib/              工具库与默认配置
```

## 资源引用约定

- `public/default-images/` — 后台可替换的默认图片，由 `src/lib/defaultSettings.ts` 的 `defaultImages` 定义
- `public/assets/` — 代码中硬编码引用的资源（`default-icon.svg`、`spaces-preview.png`）
- 新增图片资源时优先放入 `default-images/` 并通过设置项暴露，便于后台替换
