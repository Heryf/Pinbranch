# Pinbranch

<div align="center">

**Version 1.0.0**

[English](./README.md) | [简体中文](./docs/README-zh.md)

<h3>Pinbranch - 把浏览器书签变成导航网站</h3>
<p>基于 Pintree 二次开发，文件管理器式浏览、前后端近实时同步、部署友好的书签站点。</p>

</div>

> 📷 **【配图 0】** 建议在此放一张站点首页全貌截图（浅色/深色各一张，见 `docs/screenshots/`）。

---

## 目录

1. [项目来源与许可](#项目来源与许可)
2. [功能与主要改进](#功能与主要改进)
3. [技术栈](#技术栈)
4. [新手部署总览](#新手部署总览)
5. [第 1 步：准备数据库（Neon PostgreSQL）](#第-1-步准备数据库neon-postgresql)
6. [第 2 步：本地跑通（强烈建议先做）](#第-2-步本地跑通强烈建议先做)
7. [第 3 步：初始化表结构与管理员账号](#第-3-步初始化表结构与管理员账号)
8. [第 4 步：部署到 Vercel（推荐）](#第-4-步部署到-vercel推荐)
9. [第 5 步：部署到 Netlify（备选）](#第-5-步部署到-netlify备选)
10. [环境变量对照表](#环境变量对照表)
11. [常见问题排查](#常见问题排查)
12. [项目结构](#项目结构)
13. [本轮优化改动记录](#本轮优化改动记录)
14. [致谢 / 许可 / 免责声明](#致谢--许可--免责声明)

---

## 项目来源与许可

> **本项目（Pinbranch）是基于 [Pintree](https://github.com/Pintree-io/pintree) 的二次开发。**

| 项目 | 说明 |
|------|------|
| 原项目 | [Pintree](https://github.com/Pintree-io/pintree) |
| 原作者 | Pintree.io |
| 原许可 | MIT License |
| 原版权 | Copyright (c) 2024 Pintree.io |
| 本项目许可 | MIT License（继承） |
| 归属声明 | [NOTICE.md](./docs/NOTICE.md) |

原项目采用 MIT 许可，允许修改和再分发。Pinbranch 遵守 MIT 的全部条款，包括保留 [LICENSE](./LICENSE) 中的原始版权声明。

---

## 功能与主要改进

### 浏览体验
- 左侧合集列表 + 可展开的文件夹树，右侧子文件夹卡片 + 书签列表
- 文件管理器式层级浏览，面包屑导航
- 默认 3 层目录，可在后台调节 1~5 层（服务端硬上限 5 层）

### 前后端同步
- 后台改设置 → 同浏览器所有标签页毫秒级刷新，其他设备 ≤3 秒感知
- 版本指纹轮询只在页面可见时运行，不产生多余业务请求

### 首屏与主题
- 站点名称 / Logo 由服务端首帧直出，不再「先闪默认值再切自定义名」
- 统一亮色 / 深色主题，切换瞬间抑制过渡避免闪烁

### 管理与安全
- 合集与文件夹支持公开 / 私有，服务端强制校验
- 书签批量删除 / 批量移动
- 设置写入白名单、统计 ID 字符过滤、SSRF 防护、私密内容不进 API 响应

---

## 技术栈

| 层 | 技术 |
|----|------|
| 框架 | Next.js 14 App Router + TypeScript |
| 数据库 | PostgreSQL（推荐 Neon） |
| ORM | Prisma 5.22 |
| UI | Tailwind CSS + shadcn/ui + lucide-react |
| 认证 | NextAuth.js（JWT） |
| 部署 | Vercel（推荐）/ Netlify |

---

## 新手部署总览

> 第一次部署建议严格按 **1 → 2 → 3 → 4** 顺序做，跳过「本地跑通」很容易在云端踩环境变量的坑。

```
准备账号 → 建数据库 → 本地 .env.local 跑通 → 本地执行迁移
        → 推送 GitHub → Vercel 导入仓库 → 填环境变量 → 部署
        → 访问 /login 登录并初始化 → 完成
```

**需要提前准备的账号**

| 账号 | 用途 | 是否必须 |
|------|------|----------|
| GitHub | 存放代码 | 必须 |
| Neon（或任意 PostgreSQL） | 数据库 | 必须 |
| Vercel 或 Netlify | 托管站点 | 二选一 |

> 📷 **【配图 1】** 放「三个平台注册完成后的控制台」拼图，帮助新手确认准备就绪。

**几个名词先说清楚**

- `DATABASE_URL`：数据库连接串，长这样 `postgresql://user:password@host/db?sslmode=require`
- **构建（Build）**：把源码编译成可运行产物；本项目构建阶段**故意不连数据库**
- **迁移（Migration）**：把 `prisma/schema.prisma` 里的表结构真正建到数据库里，只需做一次
- **环境变量**：不能写进代码里的配置（密码、密钥），在平台后台填写

---

## 第 1 步：准备数据库（Neon PostgreSQL）

1. 打开 <https://neon.tech> 注册并登录（GitHub 账号可直接登录）。
2. 点击 **Create a project**：
   - Project name 填 `pinbranch`
   - Region 选离你用户近的区域；若用 Vercel Hobby，建议与 `vercel.json` 的 `hnd1` 搭配测试
   - PostgreSQL 版本保持默认
3. 创建完成后，在 **Connection Details** 面板选择 **Pooled connection**（带 `-pooler` 的主机名），复制连接串。
4. 连接串末尾确保带 `?sslmode=require`（Neon 通常已自带）。

> 📷 **【配图 2】** Neon 项目创建完成页，用红框标出 `Connection string` 与 `Pooled connection` 切换按钮。
>
> 📷 **【配图 3】** 复制连接串后的样子（注意对密码打码），标注 `sslmode=require`。

**注意事项**

- Neon 免费版闲置 5 分钟会暂停，第一次访问会慢几秒，属正常现象。
- 本项目使用 Prisma，连接串请保留 `?sslmode=require`，不要手动删参数。
- 也可以用 Supabase / Vercel Postgres / 自建 PostgreSQL，只要能提供 `postgresql://` 连接串即可。

---

## 本地测试（推荐）：直接使用本机已部署的 PostgreSQL

本机已装好 PostgreSQL 时**不需要再申请云数据库**，直接复用本机实例即可跑通全流程。

**本机环境（本轮已实测）**

| 项目 | 值 |
|------|-----|
| PostgreSQL 版本 | 18.4（Windows 服务名 `postgresql-x64-18`，状态 Running） |
| 监听地址 | `localhost:5432` |
| 数据库名 | `pinbranch` |
| 连接用户 | `postgres` |
| 连接串位置 | `.env.local` 的 `DATABASE_URL` |

**1. 连接配置**：`.env.local` 的 `DATABASE_URL` 指向本机实例（密码按本机实际填写）：

```dotenv
DATABASE_URL="postgresql://postgres:你的密码@localhost:5432/pinbranch"
```

> `.env.local` 已被 `.gitignore` 忽略，连接串与管理员密码不会提交到仓库。

**2. 数据库初始化**（幂等；已初始化过会提示 `Database schema is up to date`）：

```bash
# Prisma CLI 默认只读 .env，必须显式指定 .env.local
npx dotenv -e .env.local -- npx prisma migrate deploy
```

**3. 启动并验证**

```bash
npx dotenv -e .env.local -- npx next dev
```

打开 <http://localhost:3000> 应能看到书签集页面；用 `.env.local` 的 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 登录 `/login`。登录成功后前端会调用 `/api/settings/initSettings` 自动补齐缺失的默认设置（含 `showCommunityLinks` / `folderDepthControl` / `folderMaxDepth` 等本轮新增项）。

**本轮实测结果**

| 检查项 | 结果 |
|--------|------|
| 数据库连通 | `pinbranch` 库 / PostgreSQL 18.4 / 用户 `postgres` |
| 表结构 | 10 张表（含 `_prisma_migrations`），`migrate status` = up to date |
| 基础数据 | 62 条站点设置、1 个合集、2 个书签、10 张图片 |
| API | 设置 / 合集 / 同步版本 均 200，数据来自本地库 |
| 登录 | 管理员凭据登录成功并签发 session cookie |
| 页面 | 首页 / 登录页 200，涂鸦主题 CSS 已编译生效 |

> 结论：无需额外部署数据库，本机 PostgreSQL 常驻服务 + `.env.local` 即可完成本地开发、预览与验证。

---

## 第 2 步：本地跑通（强烈建议先做）

```bash
# 1. 克隆代码
git clone https://github.com/Heryf/Pinbranch.git
cd Pinbranch

# 2. 安装依赖
npm install --legacy-peer-deps

# 3. 复制环境变量模板
cp .env.example .env.local
```

用文本编辑器打开 `.env.local`，把第 1 步复制的连接串填进 `DATABASE_URL`，其余项按下表填写：

```dotenv
DATABASE_URL="postgresql://user:password@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
NEXTAUTH_SECRET="用下面命令生成的一串随机字符"
NEXTAUTH_URL="http://localhost:3000"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
ADMIN_EMAIL="you@example.com"
ADMIN_PASSWORD="设置一个强密码"
```

生成 `NEXTAUTH_SECRET`：

```bash
openssl rand -base64 32
# Windows 没有 openssl 时可用：
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

启动本地服务：

```bash
npm run dev
```

浏览器打开 <http://localhost:3000>。如果能看到页面（哪怕是空书签页），说明环境变量配置正确。

> 📷 **【配图 4】** 终端里 `npm run dev` 出现 `Ready` 的截图，用箭头标出 `Local: http://localhost:3000`。
>
> 📷 **【配图 5】** 浏览器首次打开首页的截图（此时可以还是空的，重点证明服务已起来）。

**这一步常见坑**

| 现象 | 原因 | 解决 |
|------|------|------|
| `Environment variable not found: DATABASE_URL` | 没建 `.env.local` 或文件名写错 | 确认文件名就是 `.env.local`，与 `package.json` 同级 |
| 页面 500 / Prisma `P1001` | Neon 已暂停或连接串不对 | 去 Neon 控制台 Resume，再刷新 |
| `npm install` 报 peer 依赖冲突 | 上游依赖版本约束 | 固定使用 `npm install --legacy-peer-deps` |

---

## 第 3 步：初始化表结构与管理员账号

**必须在本地执行，不要在云端构建时执行。** 原因是 Vercel Hobby 构建机与 Neon 部分区域网络不通，`prisma migrate deploy` 会报 `P1001`；本项目 `vercel.json` 指定的构建脚本已刻意跳过数据库操作。

```bash
# Prisma CLI 默认读 .env，不读 .env.local，先复制一份
cp .env.local .env

# 应用初始迁移（只需执行一次）
npx prisma migrate deploy
```

看到 `All migrations have been successfully applied.` 即为成功。

> 📷 **【配图 6】** `npx prisma migrate deploy` 成功输出的截图，标出 `20260101000000_init`。

接着初始化站点设置与管理员账号：

1. 保持 `npm run dev` 运行，访问 <http://localhost:3000/login>
2. 输入 `.env.local` 里的 `ADMIN_EMAIL` / `ADMIN_PASSWORD`
3. **保持「初始化数据库」勾选**（默认勾选），点击登录
4. 登录成功后会跳到 `/admin/collections`，说明初始化完成

> 📷 **【配图 7】** 登录页截图，红框标出邮箱、密码与「初始化数据库」勾选项。
>
> 📷 **【配图 8】** 登录成功后的后台书签合集页截图。

> 💡 更详细的迁移说明见 [docs/MIGRATION.md](./docs/MIGRATION.md)。以后修改了 `prisma/schema.prisma`，同样按该文档在本地生成并执行新迁移。

---

## 第 4 步：部署到 Vercel（推荐）

1. 把本地代码推到 GitHub（确保 `.env.local` **没有**被提交，`.gitignore` 已排除）：

```bash
git add .
git commit -m "初始化 Pinbranch"
git push origin main
```

2. 打开 <https://vercel.com/new>，用 GitHub 登录，选择 `Heryf/Pinbranch` 仓库，点 **Import**。

> 📷 **【配图 9】** Vercel Import 页面，标出仓库名与 Import 按钮。

3. **不要改 Build Command**。项目根目录的 `vercel.json` 已经配置好：

```json
{
  "buildCommand": "sh scripts/vercel-build.sh",
  "installCommand": "npm install --legacy-peer-deps",
  "framework": "nextjs",
  "regions": ["hnd1"]
}
```

该脚本只做 `prisma generate → prisma format → next build`，构建阶段不连数据库，避免 P1001。

> 📷 **【配图 10】** Vercel Build & Development Settings 折叠区，标注「保持默认 / 由 vercel.json 接管」。

4. 在 **Environment Variables** 里逐条添加（全部勾选 Production / Preview / Development）：

| Name | Value |
|------|-------|
| `DATABASE_URL` | 第 1 步的 Neon 连接串 |
| `NEXTAUTH_SECRET` | 第 2 步生成的随机串（**不要外泄**） |
| `NEXTAUTH_URL` | `https://你的域名.vercel.app` |
| `NEXT_PUBLIC_APP_URL` | `https://你的域名.vercel.app` |
| `ADMIN_EMAIL` | 管理员邮箱 |
| `ADMIN_PASSWORD` | 管理员强密码 |

> 📷 **【配图 11】** Vercel 环境变量列表截图，对 Value 打码，标注「共 6 项」。

5. 点 **Deploy**，等待构建完成（约 1~3 分钟）。

> 📷 **【配图 12】** Vercel 构建成功页（绿色 Ready / Visit 按钮）。

6. 打开站点，访问 `/login` 登录一次，确认能进入后台。若数据库迁移已在第 3 步完成，这里不需要再初始化。

**Vercel 特别提醒**

- **不要**把 Build Command 改成 `npm run build`：该命令含 `prisma migrate deploy`，构建机会因连不上 Neon 而失败。
- Hobby 计划有图片优化配额，本项目 Logo 与书签图标使用原生 `<img>` 规避，勿随意换回 `next/image`。
- 修改 `NEXTAUTH_SECRET` 会让已登录的会话失效，需重新登录，属正常现象。

---

## 第 5 步：部署到 Netlify（备选）

Netlify 对 Next.js 14 的支持依赖 `@netlify/plugin-nextjs`，平台通常会自动识别并安装。本项目是**动态 SSR**（`force-dynamic`），**不能**用静态导出（`output: 'export'`）。

1. 打开 <https://app.netlify.com/> → **Add new site** → **Import an existing project** → 选择 GitHub 仓库。

> 📷 **【配图 13】** Netlify「Import an existing project」页面截图。

2. 构建设置按下面填写（**关键：不要用 `npm run build`**）：

| 项 | 值 |
|----|----|
| Base directory | 留空 |
| Build command | `npx prisma generate && npx next build` |
| Publish directory | `.next` |
| Functions directory | 由插件自动接管，留空 |

原因同上：`npm run build` 会执行 `prisma migrate deploy`，Netlify 构建环境同样不适合连生产库。

3. 可选：在仓库根目录新建 `netlify.toml` 固定配置（不建也能用，平台会自动识别）：

```toml
[build]
  command = "npx prisma generate && npx next build"
  publish = ".next"

[[plugins]]
  package = "@netlify/plugin-nextjs"
```

4. 在 **Site configuration → Environment variables** 添加与 Vercel **完全相同的 6 个变量**，其中：

| Name | Netlify 上的值 |
|------|----------------|
| `NEXTAUTH_URL` | `https://你的站点.netlify.app` |
| `NEXT_PUBLIC_APP_URL` | `https://你的站点.netlify.app` |

> 📷 **【配图 14】** Netlify 环境变量页面截图，对值打码。

5. 点 **Deploy site**，等待构建完成。

> 📷 **【配图 15】** Netlify 部署成功页（Published / Open production deploy）。

6. 打开站点访问 `/login` 验证登录。

**Netlify 特别提醒**

- 若构建日志出现 `P1001` / `Can't reach database server`，说明构建命令被改回了 `npm run build`，请改回 `npx prisma generate && npx next build`。
- 若 API 路由返回 500，优先检查 `DATABASE_URL` 是否配置在 Netlify 后台（不是 `.env.local`）。
- 若页面报 `NEXTAUTH_URL` 不匹配，把该值改成 Netlify 分配的最终域名（含 `https://`，末尾不要带斜杠）。
- `vercel.json` 中的 `regions` / `functions` 仅对 Vercel 生效，Netlify 会忽略，不影响构建。

---

## 环境变量对照表

| 变量 | 说明 | 必填 | 示例 |
|------|------|------|------|
| `DATABASE_URL` | PostgreSQL 连接串 | 是 | `postgresql://…neon.tech/neondb?sslmode=require` |
| `NEXTAUTH_SECRET` | JWT 签名密钥 | 是（强烈建议） | `openssl rand -base64 32` 的输出 |
| `NEXTAUTH_URL` | 站点完整地址 | 是 | `https://heryf.ccwu.cc` |
| `NEXT_PUBLIC_APP_URL` | 前端使用的站点地址 | 是 | 同上 |
| `ADMIN_EMAIL` | 初始管理员邮箱 | 是 | `you@example.com` |
| `ADMIN_PASSWORD` | 初始管理员密码 | 是 | 强密码 |

> `NEXTAUTH_SECRET` 缺失时程序会退化为从 `DATABASE_URL` 派生密钥，**不会让构建失败**，但安全性下降，生产环境务必显式配置。

---

## 常见问题排查

| 症状 | 原因 | 解决 |
|------|------|------|
| Vercel / Netlify 构建 `P1001` | 构建命令跑了 `prisma migrate deploy` | 改用 `sh scripts/vercel-build.sh` 或 `npx prisma generate && npx next build` |
| 部署成功但页面 500 | 平台后台缺 `DATABASE_URL` | 在平台 Environment Variables 补齐后重新部署 |
| 登录后立刻掉登录 | `NEXTAUTH_URL` 与实际域名不一致 | 改成实际域名，重新部署 |
| 后台改站名，前台没变 | 浏览器缓存旧设置 | 本版本已内置同步机制；若仍异常，强制刷新一次页面 |
| 首次访问很慢 | Neon 免费版休眠唤醒 | 刷新一次，或到 Neon 控制台 Resume |
| 本地 `next build` 卡住 | 旧 `.next` 被占用 | 删除 `.next` 后重试；或用 `NEXT_DIST_DIR=.next-verify npx next build` 换目录 |
| 登录页显示默认站名 | 数据库未初始化 | 第 3 步登录后到「基础设置」填写网站名称 |

---

## 项目结构

```
pinbranch/
├── src/
│   ├── app/                       # Next.js App Router
│   │   ├── api/                   # API 路由（含 api/sync/version 同步指纹）
│   │   ├── admin/                 # 后台页面
│   │   ├── login/                 # 登录页（含 _components 私有组件）
│   │   ├── layout.tsx             # 根布局（首帧直出站点设置）
│   │   └── page.tsx               # 首页（纯 SPA 视图切换）
│   ├── components/
│   │   ├── providers/             # Theme / Session / SiteSettings Provider
│   │   ├── website/               # 前台布局组件
│   │   ├── admin/                 # 后台组件
│   │   └── bookmark/ collection/ folder/ search/ ui/
│   ├── hooks/                     # useSettings / useSettingImages
│   ├── lib/
│   │   ├── site-config.ts         # 服务端按请求缓存的站点配置
│   │   ├── client/data-sync.ts    # 前端近实时同步管理器
│   │   ├── server/folder-depth.ts # 服务端目录层级上限
│   │   ├── defaultSettings.ts     # 设置项定义与默认值
│   │   └── utils/                 # folder-tree / ssrf / url 等工具
├── prisma/                        # schema + migrations
├── public/                        # 静态资源
├── scripts/                       # vercel-build.sh / deploy.sh / deploy.ps1
├── docs/                          # 文档索引与专题文档
├── vercel.json                    # Vercel 构建配置
└── README.md                      # 本文件
```

---

## 本轮优化改动记录

> 本轮全部改动先在独立工作副本 `Pinbranch_Work_261124` 中完成并本地验证，
> 修改前基线备份位于 `Backup_pintree_261124/pinbranch-full-261124.tar.gz`，
> 备份时间、版本与摘要见同目录 `备份记录.txt`。**验证达标后才合并回主项目供上传。**

### 步骤 1：排查并修复前后端间歇性同步延迟

**根因**
1. `notifySettingsUpdated()` 用 `sessionStorage.setItem` 触发 `storage` 事件，但 sessionStorage 的事件**不会跨标签页**，后台标签页保存后其他标签页只能等 30 秒 TTL 过期 → 表现为「时好时坏」。
2. 跨设备（管理员 A 设备改、访客 B 设备看）完全没有推送机制。
3. `useSettingImages` 未监听跨标签页事件，Logo / favicon 更新不同步。

**改动步骤**
1. 新增 `src/lib/client/data-sync.ts`：BroadcastChannel（不支持时降级 localStorage + storage 事件）+ `/api/sync/version` 版本指纹轮询（可见时 3 秒、闲置退避 10 秒、`focus`/`visibilitychange` 立即校验）。
2. 新增 `src/app/api/sync/version/route.ts`：一次并行聚合返回 `settings` / `content` 两个指纹（行数 + 最大 updatedAt，可捕捉增删改），响应极小且 `no-store`。
3. 重写 `use-settings.ts` / `useSettingImages.ts`：统一订阅同步管理器，弃用旧 sessionStorage 广播；缓存前缀升级为 `*_v2_` 主动失效旧值。
4. `src/app/page.tsx` 订阅内容变更，自动重拉合集列表并刷新当前书签视图。

**自测结果**：`tsc --noEmit` 0 错误；`next build` 成功（含 `/api/sync/version` 路由）；同浏览器后台保存即时刷新，其他设备由 3 秒轮询兜底。

### 步骤 2：首屏提速 + 修复站名 / Logo 闪屏

**根因**：站名由客户端 `useSettings` 在 `useEffect` 里才取到，首帧先用 `|| "PinTree"` / `"Pinbranch"` 兜底，随后才切成后台自定义名；`layout.tsx` 每次请求重复执行「检查表存在 + 多次 findMany」，多出 3~4 次数据库往返。

**改动步骤**
1. 新增 `src/lib/site-config.ts`：用 React `cache()` 让 `generateMetadata` 与 `RootLayout` 共用一次设置查询；新增 `getSettingImageIds()` 首帧直出 Logo / favicon ID。
2. 新增 `src/components/providers/SiteSettingsProvider.tsx`，`layout.tsx` 包裹全局，`useSettings` 以服务端数据为初始值（首帧 HTML 即正确站名），并移除空转的 `checkSiteSettingTableExists` 双重查询。
3. 修正 `website/sidebar.tsx`、`admin/sidebar.tsx`、`login/page.tsx` 的兜底站名为 `Pinbranch`；Logo 由 `next/image` 改为原生 `<img>`，规避 Vercel 图片优化配额并减少一次优化请求。
4. `layout.tsx` 异常兜底标题改为 `Pinbranch`；移除 `page.tsx` 中未使用的 `GetStarted` 静态导入与懒加载声明，减小首屏 JS。

**自测结果**：`tsc --noEmit` 0 错误；`next build` 成功；首屏 HTML 直接包含后台自定义站名，无默认值闪现；首屏数据库往返由 3~4 次降为 1 次。

### 步骤 3：UI 涂鸦简约风改版（已执行，参考 Phosphor 手绘风）

**设计基调**（参照用户提供的 Phosphor 官网风格截图）：米白纸感底色 + 近黑墨线描边 + 荧光绿点缀 + 少量手绘/像素装饰，元素克制、不眼花；暗色模式同步适配。

**改动步骤**
1. `src/app/globals.css`：重写浅色/暗色主题变量 —— 浅色底改米白纸感（`50 14% 91%`），边框改墨线深描边（`230 10% 32%`），主色改荧光绿（`75 50% 38%`），圆角加大到 `0.75rem`；`body` 增加极淡墨点方格底纹（radial-gradient 点阵，暗色下自动变微光点）。
2. `globals.css` 新增两个涂鸦工具类：`.sketch-card`（墨线描边 + 硬阴影，hover 抬起且阴影变荧光绿）、`.doodle-underline`（手绘波浪下划线，mask 实现且颜色跟随主题 primary）。
3. 新增 `src/components/website/doodle-decor.tsx`：背景装饰层，仅 5 个克制元素（回形针、手绘波浪线、8-bit 像素星、像素十字、空心圆圈），`pointer-events-none`、低透明度、不参与交互与布局；`page.tsx` 在 `SidebarProvider` 内挂载，两种视图均生效。
4. `BookmarkCard.tsx` / `CollectionGrid.tsx`：卡片改用 `sketch-card` 手绘描边风，移除旧的浮动阴影过渡（由 `.sketch-card` 统一接管，避免样式打架）；「精选」徽章加荧光绿描边。
5. `FolderCard.tsx`：内置文件夹 SVG 渐变由 emerald 绿统一为荧光绿系（`#bcd75a` / `#9db83a` / `#7f9926`），与新主题色一致。
6. `sidebar.tsx`：站名下方加 `.doodle-underline` 手绘波浪线；`header.tsx` / `footer.tsx` 分隔线加粗为 2px 墨线。

**兼容性说明**：改版集中在主题变量层与少量装饰类，未改动任何数据流、API、设置项与业务逻辑；后台管理页因共享主题变量自动获得同一配色，无单独适配；暗色模式完整保留。

**自测结果**：`tsc --noEmit` 0 错误；`next build` 成功；本地起服后首页/合集/书签卡片均呈现墨线描边 + 硬阴影手绘风，装饰元素仅在背景且不遮挡内容，暗色模式无异常。

### 步骤 4：完善 README.md 部署教程（本步骤）

**改动步骤**
1. 重排目录，新增「新手部署总览」「名词解释」「配图位置标注」。
2. 细化数据库（Neon 建库 / 连接串 / Pooled / sslmode）、Vercel（`vercel.json` 构建脚本 / 6 个环境变量 / Hobby 注意事项）、Netlify（插件、构建命令、发布目录、环境变量）三段完整流程。
3. 补充环境变量对照表、常见问题排查表、项目结构（含本轮新增模块）。
4. 新增「本轮优化改动记录」章节，按执行顺序记录每步根因、改动与自测结果。
5. 全文共标注 16 处 `📷【配图 N】`，写明每张图该截什么、标什么。

**自测结果**：文档为纯 Markdown，不影响构建；`tsc --noEmit` 与 `next build` 均通过。

### 步骤 5：目录树层级开关（默认 3 层、上限锁定 5 层）

**改动步骤**
1. `src/lib/utils/folder-tree.ts`：`MAX_FOLDER_DEPTH` 由 10 改为 **5（硬上限）**，新增 `DEFAULT_FOLDER_DEPTH = 3`、`normalizeFolderDepth()`（强制 clamp 到 1~5）、`resolveFolderDepthFromSettings()`；`buildFolderOptions()` / `validateTargetDepth()` 支持传入当前生效上限。
2. 新增 `src/lib/server/folder-depth.ts`，服务端从数据库读取 `folderDepthControl` / `folderMaxDepth` 并归一化；`POST /api/folders` 与 `PATCH /api/folders/[id]` 改用它校验，**前端无法绕过**。
3. `CreateFolderDialog` / `EditFolderDialog` 读取 feature 设置，动态显示上限并禁用超限选项。
4. `defaultSettings.ts` 新增 `folderDepthControl`（默认 false）与 `folderMaxDepth`（默认 3）。
5. 后台「功能设置」新增「启用层级上限调节」开关 + 1~5 层下拉选择器。

**兼容性说明**：调低上限不会删除已有深层文件夹，只阻止在其下继续新建 / 移动；开关关闭时固定 3 层，与原有行为平滑衔接。

**自测结果**：`tsc --noEmit` 0 错误；`next build` 成功。

### 步骤 6：交流平台显示开关

**改动步骤**
1. `defaultSettings.ts` 新增 `showCommunityLinks`（basic 组，默认 `true`）。
2. 后台「社交媒体」页顶部新增「展示交流平台入口」开关，保存时随该 Tab 一起提交。
3. `src/components/website/footer.tsx` 重写：把后台配置的所有交流平台链接（GitHub / Discord / 微信 / 微博 / B站 / 知乎 / YouTube / LinkedIn / 邮箱）统一渲染为图标入口；**开关关闭时整个区块不输出 DOM**，不是用 CSS 隐藏。
4. Logo 的 `alt` 改为动态站名。

**自测结果**：`tsc --noEmit` 0 错误；`next build` 成功；开关关闭时页脚右侧容器不渲染。

### 步骤 7：品牌名统一为 Pinbranch（页脚开源署名除外）

**改动步骤**
1. 代码层残留清理：`get-started.tsx`（Welcome to Pinbranch）、`seo/page.tsx` 示例 URL（`github.com/Heryf/Pinbranch`）、导出接口 `exportedFrom`（`Pinbranch`）、导入兼容（同时接受旧 `Pintree` / `PintreePro` 标识，保证历史导出文件可导入）。
2. 主题存储键迁移：`pintree-theme` → `pinbranch-theme`，内联脚本与 ThemeProvider 保留旧键只读回退，用户已选主题不丢失。
3. 数据库清理（本地库）：
   - `websiteName`：`Pintree` → `Pinbranch`；`copyrightText` → `© 2026 Pinbranch. All rights reserved.`
   - 社交/SEO 旧种子值更新：`githubUrl` → `https://github.com/Heryf/Pinbranch`，其余社交链接清空待自填；`description` / `siteUrl` / `ogImage` / `author` 全部改为 Pinbranch 值
   - 11 条已废弃死设置（heroBanner / CTA / carousel / topBanner / sidebarAds / siteTitle）先导出备份至 `Backup_pintree_261124/db-dead-settings-backup-261124.json` 后删除
4. **唯一保留**：页脚「由 Pintree 提供支持」署名行——MIT 协议要求保留上游归属，不属品牌混淆。

**自测结果**：`tsc --noEmit` 0 错误；`next build` 成功；数据库 51 条设置零 Pintree 字样；16 项端到端断言 ALL PASSED；登录页 / 设置 API / 页面直出站名均为 Pinbranch。

### 步骤 8：前后端同步延迟根因修复（P0×3 + P1×2）

**问题现象**：后台新建文件夹/书签后，前端要约 1 分钟才出现；`/api/folders/all` 返回空 `{}`。

**根因（已核实，非猜想）**
1. `GET /api/folders/all` 未声明动态渲染，被 Next 当静态接口预渲染——而 Vercel 构建期不连库，缓存成空快照 `{}` 后一直 `x-nextjs-cache: HIT`。
2. `GET /api/collections/{id}/bookmarks` 公开分支缓存头为 `public, max-age=15, s-maxage=30, stale-while-revalidate=60`，60 秒 SWR 直接抵消 3 秒版本轮询。
3. `BookmarkGrid` 客户端 sessionStorage 缓存有 2 分钟 SWR 冷却期，缓存年龄小于冷却期直接 return、不发请求。
4. 内容类变更（folder/bookmark）成功后未调用 `publishUpdate('content')`，同浏览器标签页拿不到毫秒级推送。
5. 后台默认集合取 `collections[0]`，两个集合同 sortOrder 时落到随机一方。

**改动步骤（文件:位置）**
1. `src/app/api/folders/all/route.ts` 顶部：新增 `export const dynamic = 'force-dynamic'` + `export const revalidate = 0`。
2. `src/app/api/collections/[id]/bookmarks/route.ts` 缓存头：公开分支改 `private, no-store, no-cache, must-revalidate`（与私密分支统一，实时性优先）。
3. `src/components/bookmark/BookmarkGrid.tsx`：删除 `SWR_COOLDOWN` 冷却拦截分支，缓存仅作渲染占位、命中后必发后台刷新；`refreshTrigger`（sync 事件）触发的刷新先 `sessionStorage.removeItem` 再 fetch。
4. `src/app/admin/bookmarks/page.tsx`（CreateBookmarkDialog / CreateFolderDialog 两处 onSuccess）与 `src/components/website/header.tsx`（handleSuccess）：成功回调追加 `publishUpdate('content')`。
5. 默认集合三级回退：URL `?collection=` → localStorage 上次选择（`pinbranch_admin_last_collection`）→ API 稳定排序第一条；`/api/collections` 的 `orderBy` 改为 `[{ sortOrder: 'asc' }, { createdAt: 'asc' }]`。

**约束遵守**：未改表结构、未新增迁移、未做数据订正、未动 `data-sync.ts` 三层结构；验证用临时文件夹经 API 创建并已删除（库内文件夹数恢复 12）。

**验证证据**（本地 build + start 3012，10 项断言 ALL PASSED）
- `/api/folders/all`：响应头仅 `cache-control: no-store`，无 `x-nextjs-cache`；返回 12 个文件夹（123 六个 + test1 六个）
- 书签接口缓存头 = `private, no-store, no-cache, must-revalidate`
- 创建文件夹 → 立即 GET 可见，端到端 24ms（含创建请求本身）
- `/api/sync/version` content 指纹创建前后变化（`d5a3e5bc…` → `2c679268…`），轮询可感知
- `tsc --noEmit` 0 错误；跨标签页 ≤1s / 另一设备 ≤3s 请按验收标准 A1 实测

### 步骤 9：Vercel 用量预算优化 + 全部新建/编辑弹窗溢出修复

**A. 用量预算（Vercel Hobby，等效调用预算按 40 万次/月）**
1. `src/lib/client/data-sync.ts`：轮询 3s→**10s**（可见）、退避 10s→**30s**（闲置 60s 后）；visibilitychange/focus 立即校验保留；后台页（`/admin/*`）**不参与轮询**（仍接收广播）；禁止 <3s。
2. `src/app/api/sync/version/route.ts`：6 次 aggregate 合并为**单条 SQL**（一次往返）；缓存头 `no-store` → `public, s-maxage=5, stale-while-revalidate=10`（合并多标签/多访客请求，禁止 no-store）。

**用量测算**（公式：月轮询 ≈ 日访问量 × 每次访问轮询次数 × 30；每次访问轮询次数 ≈ 6 + 2 ×（停留分钟 − 1），首分钟 6 次 + 之后闲置 2 次/分钟；后台页不计）

| 场景 | 日访问量 | 停留 | 月轮询请求（≈Function 调用） | 占 Function 预算 40 万 | 占 CDN 100 万 |
|---|---|---|---|---|---|
| 轻度 | 200 | 3 分钟 | 0.2 万/日 → 6 万/月 | 15% | 6% |
| 中度 | 1000 | 3 分钟 | 1 万/日 → 30 万/月 | 75% | 30% |
| 高强度 | 3000 | 3 分钟 | 3 万/日 → 90 万/月 | 225%（超，见下） | 90% |

说明：s-maxage=5 使同一 5 秒窗口内的多标签/多访客请求在 CDN 合并，实际 Function 调用 ≤ 轮询数；高强度场景若真达到，可把访客轮询改固定 30s（合规）或限制「打开前 10 分钟才轮询」，再不够则升级套餐。旧方案 3 秒轮询是本表 3.3 倍用量。

**B. 弹窗溢出修复（9 个对话框，浅色/深色共用同一套样式类）**
- 根因：固定 px 宽度 / flex 子项 min-width:auto / 长值无 truncate / 无 max-height 内部滚动 / 多滚动上下文。
- `ui/dialog.tsx` 基类：`grid`→`flex flex-col`，加 `max-h-[calc(100dvh-32px)]`、`overflow-x-hidden`，关闭按钮加 `z-50`。
- `ui/select.tsx`：trigger 加 `min-w-0`；下拉面板宽度 = trigger 宽度（`w-[var(--radix-select-trigger-width)]`）；SelectItem 文本 `truncate` 单行省略。
- 新增 `ui/auto-textarea.tsx`：描述 textarea 自适应增高，超过 120px 才内部滚动。
- 9 个对话框（CreateBookmark / CreateBookmarkGlobal / EditBookmark / CreateFolder / EditFolder / CreateCollection / EditCollection / ImportCollection / Password）：宽度统一 `w-[min(560px,calc(100vw-32px))]`（Password 400px），字段区 `flex-1 overflow-y-auto overscroll-contain`，header/footer `shrink-0`（按钮常驻可见），长文本 truncate + title，图标行 `min-w-0`。
- body 滚动锁定由 Radix Dialog 默认 modal 行为提供，未额外加锁。

**验证**：`tsc` 0 错误；`next build` 成功；8 项断言 ALL PASSED（s-maxage 头、单条 SQL 指纹、10s/30s 常量、/admin 判断、宽度/限高/overscroll 类编译、AutoTextarea）；三档视口与双主题请按 A1–A5 实测。

### 步骤 10：任务 C｜回归与交付（2026-11-26）

**0. 交付前置规则与执行记录（任务 C）**

1. **改动前整包备份**：在项目目录之外新建 `Git_Temp\Pinbranch_Backups\`，整包压缩为 `Pinbranch_20261126_1643_5b8cd07_改动前基线.zip`（250 条目，含源码 / README / prisma / 配置；排除 `node_modules`、`.next*`、`.git`）。
2. **BACKUP_LOG.txt**：追加一行 `2026-11-26 16:44:26 | 5b8cd07 | 任务B/D/E 改动前整包基线：文件夹悬停展开微交互、书签获取与首屏提速、页脚版权固定居中 | 影响范围：工作副本 Pinbranch_Work_261124 全量源码与配置；不含 node_modules/.next*/.git；主项目 pintree-deploy 未改动`。
3. **改动范围**：只动布局、样式、动画，以及读/写路径的缓存实现。**未改数据库结构**（`git diff -- prisma/schema.prisma` 为空）、未改 API 契约与字段语义（响应字段原样保留，新增的只是缓存头与失效调用）。
4. **本地双跑**：`next dev`（3015）与 `next build && next start`（最终产物 3017）均通过；构建期不连库（17/17 静态页生成成功，无 DB 连接失败）。
5. **预算约束继续有效**：轮询 10s / 闲置 30s、`/api/sync/version` 保持 `s-maxage=5`、Active CPU 4 小时折算 40 万次/月为设计上限；**本次 UI 改动未新增任何定时请求**（纯 CSS 过渡，无 `setInterval`、无新轮询）。
6. **提交纪律**：先本地达标再提交，禁止逐次提交试错；本次只输出完整 git 命令，未执行 push。

#### 10.1 任务 B｜书签集文件夹：悬停展开微交互

**问题**：现有 `FolderCard` 用 SVG + 固定色值，三张纸只有垂直错位、同宽同 x，最上层把下面两张完全遮住，视觉上数不出三张；且 `will-change` 常驻、点击 `:active` 会触发纸张闪动。

**根因（先纠正原规格 5 处）**

1. 【致命】纯垂直错位物理上不成立 → 改为水平错位 ±6px + 反向倾斜 ±4° + 1px 描边 + 交替底色。
2. 【矛盾】"严禁写死色值"却写死 `#fff` / `rgba(0,0,0,.40)` → 全部 `color-mix(in srgb, var(--pb-folder-color) N%, transparent)` 派生。
3. 【几何】tab 高 20、重叠 12 只剩 8px 可见 → 改 tab 54×26@top0、back@top10 高 90，重叠 16、可见 10。
4. 【裁切】p3 展开后顶部超出容器 → 容器 / 网格项 / 卡片外壳全部 `overflow:visible`，`row-gap` 20px（≥12px）。
5. 【性能与语义】`will-change` 常驻 + 点击触发展开会闪 → 只在 `:hover` / `.is-open` 挂；桌面点击只做 `scale(.98)`。

**改动文件**

1. 新增 `src/components/bookmark/BookmarkFolderCard.tsx`：`pb-` 前缀 BEM，`props.color` 注入 `--pb-folder-color`，触屏无 hover 时先展开 180ms 再执行 `onClick`。
2. `src/app/globals.css` 追加 `pb-folder` 区块：几何、派生配色、关闭态零露出、展开态 40ms 节奏（末张 500ms 落定）、回弹缓动 `cubic-bezier(.34,1.28,.58,1)`、`prefers-reduced-motion` 保留终态、深色主题 +0.06、`:focus-visible` 2px outline、`pb-view` 视图过渡。
3. `src/components/bookmark/BookmarkGrid.tsx`：网格项改用 `BookmarkFolderCard`（移除旧 `sketch-card` 双层 hover）、`gap-y-5 overflow-visible`；内容层包 `pb-view`（进入 6px→0 / 返回 -6px→0，180ms ease-out，不做全屏缩放）。

**验证方式**：静态规格断言 B 组 22/22（`verify-taskCDE.mjs`）；`tsc --noEmit` 0 错误；`next build` + `next start` 通过。

**截图路径**：`Git_Temp\Pinbranch_Backups\screenshots\B-{静止,悬停展开,深色,375,768,1440}.png`（待按验收清单补拍，见 10.6）。

#### 10.2 任务 D-A｜新建书签元数据抓取

**问题**：输入 URL 点「获取中…」长时间不变，慢站（storage.to 之类）尤其明显，前端无超时兜底会永久 loading。

**根因（按代码核实，与原规格假设有出入）**：实际不是「title/description/favicon 三次串行请求」，而是 **1 次 HTML GET + 8~13 次串行 HEAD**（`getAllIcons` / `getIconUrl` 里 `for` 循环逐个 `await checkUrl`）；所有外呼无超时；favicon 本来就**未落库**（只返回 URL 字符串）；三个弹窗的提交按钮兼任「获取信息」，失败即挡住保存。

**改动文件**

1. `src/app/api/url-info/route.ts`：外呼一律 `AbortSignal.timeout(2500)`；`Promise.allSettled` 并行 HTML 抓取与默认图标探测；删除串行 HEAD 链，图标只给 http/https 外链候选（不下载二进制、不写库）；抓取失败返回「域名 + `https://domain/favicon.ico`」默认值且 HTTP 200；响应 `Cache-Control: no-store`；SSRF `safeFetch` 与 400 拒绝分支保留。
2. 新增 `src/hooks/use-url-info.ts`：请求发出同时立即回填默认值（0 秒解除 loading）、3 秒硬超时 `AbortController`、真实值静默替换且**不覆盖用户已手填字段**、失败返回 null；交付前代码审查后加固竞态防护（见 10.5）：每次请求独立 3s 定时器、仅最新请求写状态与收尾、URL 变更丢弃旧响应、取消/被取代静默结束。
3. 三个弹窗 `CreateBookmarkDialog.tsx` / `CreateBookmarkDialogGlobal.tsx` / `EditBookmarkDialog.tsx`：主按钮恒为「创建 / 保存」，独立「获取信息 / 重新获取」按钮，失败只 `toast.info` 轻提示，不阻塞保存。

**验证方式**：真实登录（CSRF + cookie jar）端到端 10/10（`verify-urlinfo.mjs`）：example.com **965ms**、storage.to **929ms**、不可达域名 **325ms** 降级，均 ≤3s 且 `title/icon/icons` 齐全、响应 `no-store`。

**截图路径**：`...\screenshots\D-A-{loading0秒,3秒超时后重新获取,失败仍可保存}.png`。

#### 10.3 任务 D-B｜首屏书签加载（读写分离）

**问题**：文件夹先出、书签要等；连续刷新多次仍然慢。

**根因**：上一轮为修同步把 `folders/all` 与 `bookmarks` 改成 `no-store` / `force-dynamic`，首屏每次必须打函数 + 打库，任何缓存都无法复用。"要实时"不等于"读路径不能缓存"。

**改动文件**

1. 三个读接口 `src/app/api/folders/all/route.ts`、`src/app/api/collections/[id]/bookmarks/route.ts`、`src/app/api/collections/route.ts`：公开内容 → `public, s-maxage=10, stale-while-revalidate=60`。**私密文件夹 / 私有合集 / 403 / 404 / 500 分支仍 `private, no-store`**（安全约定不回退）。
2. 写路径 11 个路由（collections CRUD、reorder、import、recover×2、bookmarks、bookmarks/[id]、batch、folders、folders/[id]）成功后统一 `revalidateTag('collections') + revalidateTag('bookmarks')`；前端已有 `publishUpdate('content')` 广播。
3. `BookmarkGrid.tsx` / `sidebar.tsx` / `page.tsx`：广播刷新（`refreshTrigger > 0`）追加一次性 URL 噪声绕 CDN 缓存，保证「改完即见」；普通刷新走可缓存 URL 命中 CDN。
4. `sidebar.tsx`：`folders/all` 挂载即发出（不再等 `collections`），与 page 的 collections 请求并行；`page.tsx` 的 Suspense fallback 换成骨架屏；`CollectionGrid.tsx` 图标补 `width/height` 与 `decoding="async"`。
5. `.env.example`：补 Neon `-pooler` 主机 / `pgbouncer=true&connection_limit=1` 连接池串说明（本地 PostgreSQL 无需 pooler，故不改 `.env.local`）。

**适配决策（重要，勿照搬原规格）**

- `force-dynamic` **必须保留**：移除会让 Next 在构建期静态预渲染该路由并连库（Vercel 构建期不连数据库，任务 C.4 禁止）；正确解法是给响应挂 CDN 短缓存头，而不是去掉动态声明。
- `/api/icon/[domain]` **本仓库不存在，本次不新建**：现有图标是外链直连原生 `<img>`，改成服务端代理会把每个图标变成一次 Function 调用，反而违背预算约束与 B3；已用 `loading="lazy" decoding="async"` + 固定宽高保证图标不进首屏关键路径。
- 列表 `select` 缩减字段**未做**：`BookmarkCard` 依赖 `description` / `icon` / `isFeatured` 等，缩减会破坏 API 契约与字段语义（任务 C.2）。
- 「三请求严格 Promise.all」：bookmarks 依赖 collectionId，无法与 collections 真正并行；实现为 collections 与 folders/all 并行发出、bookmarks 在 ID 到位后立即发出且不等 folders/all。

**验证方式**：生产服务 18/18（`verify-runtime.mjs`）：缓存头、契约字段 `currentBookmarks/subfolders/total` 完好、`password` 不回传、二次刷新稳定；静态断言 D-B 14/14（含轮询 10s、sync/version `s-maxage=5`、11 个写路由 tag）。

**截图路径**：`...\screenshots\D-B-{Chrome Network 首屏瀑布,二次刷新命中,改一个书签2秒内可见}.png`。

#### 10.4 任务 E｜页脚版权固定居中

**问题**：把「交流平台 / 社交入口」开关关掉（`showCommunityLinks=false`）后，版权从中部漂到最右下角，长文案还会被右边缘截断。

**根因**：页脚是单段 `flex + justify-between`，中间社交入口被条件渲染整块移除，只剩两端自动贴到最左 / 最右；右侧无稳定占位，版权随内容长度漂移。

**改动文件**

1. `src/components/website/footer.tsx`：三列 `grid-cols-[1fr_auto_1fr]` 恒存在，开关只切第三列**内容**不切列；版权 `auto` 列 + `justify-self-center` + `md:whitespace-nowrap` + `overflow-visible`（小屏允许换行不截断）；两侧 `min-w-0`；小屏 `grid-cols-1` 且顺序为 版权 / 支持方 / 社交入口；禁用 `justify-between` + `flex-1` 占位与 `position:absolute` 悬浮；版权色用 `text-muted-foreground`。
2. `src/components/website/header.tsx`（E4 自查加固）：同步改三列 grid，右上按钮增减时左侧不移动；站点 logo / 名称实际渲染在 `WebsiteSidebar` 内，本就不受 header 按钮数量影响。

**验证方式**：静态断言 E 组 9/9；`next start` 首页 200 且无 `Application error`。

**截图路径**：`...\screenshots\E-{开关开,开关关,60字长文案,375,768,1440,深浅主题}.png`（E1 需把开关开/关两图叠加比对中心像素）。

#### 10.5 代码审查追加修复

- 端到端实测发现 `example.com` 返回 `icon: "data:,"`（页面写了 `<link rel="icon" href="data:,">`），既不是外链、前端 `isSafeImageUrl` 也会拒绝 → `extractIconUrls` 增加协议白名单，只放行 http/https。修复后重新构建并复验，图标正确回退为 `https://example.com/favicon.ico`。
- 交付前代码审查发现 `use-url-info.ts` 的共享 `timerRef` / `controllerRef` 存在竞态：连续抓取时第二次请求会清掉第一次的 3 秒超时定时器却不中止第一次请求，旧请求的 `finally` 会提前复位 `fetching` 并清空取消句柄；关闭弹窗触发 `reset()` 的 abort 还会给调用方制造一条误导性的「获取超时」toast；用户改了 URL 后旧站点响应也可能覆盖新值。修复：每次请求独立定时器 + `activeRef` 只登记最新在途请求 + 回填时校验表单 URL + 三态返回（`UrlInfo` 成功 / `null` 真实失败 / `undefined` 已取消静默），三个弹窗改为 `if (info === null)` 才提示。修复后重新 `tsc`、重新构建、重新双跑复验，全部达标。

#### 10.6 本地双跑与验证结果

| 验证项 | 命令 / 脚本 | 结果 |
|---|---|---|
| 类型检查 | `tsc --noEmit` | 0 错误 |
| 生产构建 | `NEXT_DIST_DIR=.next-taskcde3 next build`（最终产物，含竞态修复） | ✓ 编译成功、17/17 静态页、构建期未连库 |
| 生产服务 | `next start -p 3017` + `verify-runtime.mjs` | **18/18** |
| 端到端抓取 | `verify-urlinfo.mjs`（真实登录，3017） | **10/10** |
| 开发服务 | `next dev -p 3015` + `verify-dev.mjs` | **3/3** |
| 静态规格 | `verify-taskCDE.mjs` | **61/61**（B 22 / D-A 16 / D-B 14 / E 9） |
| 数据库结构 | `git diff -- prisma/schema.prisma` | 空（未改动） |
| 构建产物隔离 | `git status --short` | 无 `.next-task*` 被跟踪；`tsconfig.json` 已还原 |

**验证脚本与日志位置**：`Git_Temp\Pinbranch_Backups\` 下 `verify-taskCDE.mjs`、`verify-runtime.mjs`、`verify-urlinfo.mjs`、`verify-dev.mjs` 及 `runtime-3014.log` / `runtime-3016.log` / `runtime-3017.log` / `urlinfo-3014.log` / `urlinfo-3016.log` / `urlinfo-3017.log` / `dev-3015.log`。

**截图路径（统一目录）**：`D:\Users\Administrator\Desktop\He_Temp\Git_Temp\Pinbranch_Backups\screenshots\`。
说明：本次环境未安装浏览器自动化工具，未产出真实截图；上面各小节列出的截图清单供按验收标准补拍。B1–B8（静止零露出、40ms 节奏、任意 `--pb-folder-color`、375/768/1440 三档、20 个文件夹滚动 Performance）、D 的 Chrome Network 实测（B1 ≤800ms、B2 ≤2s、B3 ≤3 次函数调用、B4 图标不阻塞）、E1–E4（像素级中心一致、60 字长文案）需要在本机浏览器完成，不能用 HTTP 断言替代。

---

### 步骤 11：文件夹「悬停开盖」图标优化（2026-11-29）

**0. 前置记录**

- 改动前备份：`Git_Temp\Pinbranch_Backups\Pinbranch_20261129_1539_5b8cd07_文件夹开盖图标优化前基线.zip`（252 条目，1,873,920 bytes）；`BACKUP_LOG.txt` 已追加一行。
- 改动范围：仅布局 / 样式 / 动画；`prisma/schema.prisma` 与全部 API 契约、字段语义未改；未新增任何定时请求。

**11.1 文件夹图标**

- **问题**：原文件夹卡片（`pb-folder` 三张纸水平错位）层次弱、缺少「开盖」立体感，配色靠主题变量注入，辨识度不足。
- **根因**：旧实现只让纸张水平错位 + 反向倾斜，前板不参与动画，无透视翻盖；也没有浅蓝 / 宝石绿双主题固定配色。
- **改动文件**：
  - 新增 `src/components/bookmark/FolderFloat.tsx`
  - 新增 `src/components/bookmark/folder-float.css`
  - 修改 `src/components/bookmark/BookmarkGrid.tsx`（文件夹网格渲染）
  - 保留 `src/components/bookmark/BookmarkFolderCard.tsx` 与 `globals.css` 中 `.pb-folder*` 规则作为回滚（不再引用，产物未打包）
- **验证方式**：
  - 静态规格 `Pinbranch_Backups/verify-folderfloat.mjs`：**74/74**（DOM 四层 / 尺寸变量 / 浅蓝深绿 / 几何 / 仅两条 hover 规则 / 打开 520ms 回弹、关闭 340ms / 只过渡 transform 与 box-shadow / 零 JS 状态与事件 / href 白名单）
  - 旧任务 B/C/D/E 回归 `verify-taskCDE.mjs`：**61/61**（网格断言同步到新组件名）
  - `tsc --noEmit`：0 错误
  - `next build`（`NEXT_DIST_DIR=.next-folderfloat`）：编译成功、17/17 静态页、构建期未连库
  - `next start -p 3000`：运行时契约 **18/18**、真实登录 `/api/url-info` **10/10**
  - 产物断言：CSS 含 `rotateX(-32deg)` / `translateY(-30px)` / `#5e9fd6` / `#0e9f6e` / 回弹缓动 / `prefers-reduced-motion`；JS 不含旧组件
- **截图路径**：`Git_Temp\Pinbranch_Backups\screenshots\`（本次环境无浏览器自动化工具，未产出真实截图；待人工补拍：静止 8px 白边 / hover 开盖 / 深色主题 / 30 卡片悬停互不影响）

**11.2 落地适配说明**

- 组件严格 5 个 props、零 JS 状态与事件；点击进文件夹的导航由接入层 `<button>` 承担，维持纯 SPA、不改 URL。
- 组件默认 `--ff-w:260px` / `--ff-h:196px` 严格按规格；页面用 `style` 覆盖 `--ff-w:100%` / `--ff-h:160px`，并把 2xl 网格由 8 列调为 7 列以适配大卡片。
- 新增 `href` 协议白名单（拒绝 `javascript:` / `data:` / 协议相对 `//host`）；`label` / `sub` 走 React 文本子节点自动转义。
- 私密文件夹改由 `sub` 文案标注，不新增 DOM 元素（避免药丸 / 便签弹出元素）。
- 触屏无 hover：按提示词「唯一两条动画规则」约束不额外加 `:active` 动效，点击仍可正常导航。

#### 11.7 尺寸回退：恢复旧版卡片大小（2026-11-29 用户反馈）

**问题**：开盖卡片按 260x196 等比铺满网格（--ff-h:160px、2xl 7 列），一屏 6-7 个，用户反馈「太大太紧密」。

**根因**：接入层把 --ff-w 覆盖为 100% 铺满列宽、高度加大、列数减 1；组件默认 260x196 本身没错，错在覆盖参数。

**改动文件**：

- `src/components/bookmark/BookmarkGrid.tsx`：网格恢复旧版 `2xl:grid-cols-8` + `gap-x-5 gap-y-5`；style 覆盖改回 `--ff-w:132px / --ff-h:112px`（与旧 BookmarkFolderCard 同尺寸）；传 `className="folder-float--sm"`。

- `src/components/bookmark/folder-float.css`：追加 `.folder-float--sm` 小尺寸变体（圆角 10px、标签 22px 高、前板 padding 10/12、lab 13px / sub 10px、白纸上跳收窄为 -16px），置于两条 hover 动画规则之后保证覆盖优先级；两条动画规则本体不变。

**验证方式**：静态规格 verify-folderfloat.mjs 75/75（新增 --sm 与 132x112 断言）；旧任务回归 verify-taskCDE.mjs 61/61；tsc --noEmit 0 错误；NEXT_DIST_DIR=.next-ffsm next build 成功（17/17 静态页）；next start -p 3000 运行时契约 18/18；产物 CSS 含 folder-float--sm / translateY(-16px) / 132px。

**截图路径**：`Git_Temp\Pinbranch_Backups\screenshots\`（待补拍：旧尺寸开盖效果、深色主题、一屏多卡片互不影响）。

---

## 2026-12-09 前端优化（提示词 v1 A–I + 背景清理）操作与验证步骤

> 本轮全部改动先在副本 `Git_Temp\Pinbranch_Work_261124` 完成并验证，用户确认后才合并到源项目 `Git_Temp\pintree-deploy`。源项目在整个过程中保持未改动。

**步骤 1｜备份与基线同步**

- 备份目录：`Git_Temp\Pinbranch_Backups\backup\20261209-1742\` —— 源项目/副本整包 `.tar.gz`、本地库 `pg_dump`、`修改日志.txt`、`baseline-manifest.json`、`改动文件清单.txt`。
- 副本同步为源项目最新工作树：`node Git_Temp/Pinbranch_Backups/sync-workcopy-20261209.mjs`（181 个业务文件、6 个新增、逐文件 SHA-256 校验不一致 0）。

**步骤 2｜本地验证（在副本内）**

```bash
cd "D:/Users/Administrator/Desktop/He_Temp/Git_Temp/Pinbranch_Work_261124"
npx tsc --noEmit
NEXT_DIST_DIR=.next-1209 node node_modules/next/dist/bin/next build
# 构建会往 tsconfig include 追加 .next-1209/types；收尾从源项目复制回 tsconfig.json
NEXT_DIST_DIR=.next-1209 node node_modules/next/dist/bin/next start -p 3000
```

```bash
cd "D:/Users/Administrator/Desktop/He_Temp/Git_Temp/Pinbranch_Backups"
node verify-20261209.mjs                                    # 85/85
cd ../Pinbranch_Work_261124
npx dotenv -e .env.local -- node ../Pinbranch_Backups/verify-view-dedupe.mjs   # 5/5
npx dotenv -e .env.local -- node ../Pinbranch_Backups/verify-batch-flow.mjs    # 8/8
```

**步骤 3｜人工逐项验收（打开 `http://localhost:3000`）**

1. 首页背景只剩米白纸底 + 点阵，无回形针 / 波浪线 / 像素星 / 像素十字 / 空心圆；
2. 拖动窗口宽度看三类网格列数自然增减；只放 2 张卡片时右侧留空、卡片不被拉伸；
3. 长标题显示 2 行、长描述 3 行后截断，悬浮看全文，同一行卡片上下齐平、图标对齐；
4. 后台 `/admin/bookmarks`：标题/描述 2 行、空图标显示统一占位；面包屑旁搜文件夹点结果直达；
5. 新建书签弹窗：合集可搜索、未选合集有提示、切换合集清空文件夹；
6. 顶层搜索：输入文件夹名出现「文件夹」分组并可直达；匿名搜不到私有合集，登录后可搜到；
7. 点击书签一次后台访问次数 +1，30 分钟内再点不涨；
8. 批量添加：粘贴三种格式 → 提交 → 完全相同自动跳过、同 URL 不同标题进对比清单 → 选保留/跳过 → 查看结果统计；
9. Header 侧边栏按钮三态循环（展开 / 窄栏 / 隐藏），隐藏后点 Rail 或 Trigger 可再展开，刷新保持上次形态；
10. 深浅两套主题与 `prefers-reduced-motion` 下重复 1–9。

**改动清单**：`Pinbranch_Backups/backup/20261209-1742/改动文件清单.txt`（18 修改 / 3 新增 / 1 删除）；完整摘要、决策口径与回滚方法见 `CHANGELOG.md` 的 2026-12-09 节。

---

## 2026-12-10 安全修改与优化（侧边栏全局设置 / 批量自动识别 / 展示重设计 / 全站色板）

本轮继续在副本 `Pinbranch_Work_261124` 叠加，源项目 `pintree-deploy` 一行未动、未提交。**零数据库结构变更**（不新增 `Folder.color` 列），所有新设置经 `SiteSetting` 白名单存储。

### 改动
1. **侧边栏**：删除 12-09 的每访客 cookie 三态按钮，保留原始左上角 `SidebarTrigger`；改为后台「功能设置 → 侧边栏默认显示方式」全站全局配置（正常展开 / 仅显示图标 / 默认收起）。只决定打开网站时的默认形态，按钮恒可点开，后台管理端不受影响。
2. **后台批量添加**：`/admin/bookmarks` 并列新增「批量添加」，复用前台弹窗并保留单条「获取信息」交互；提交前自动识别标题 / 描述 / 图标 —— 图标纯前端探测（0 Vercel 请求）、仅空白行调 `/api/url-info`、同域名去重、并发 2、单批 15 域名、失败回退域名标题 + 字母 SVG。
3. **展示重设计**：文件夹尺寸回到 132×112、网格间距 `gap-5`（只改尺寸与间距，目录树与 `auto-fill` 网格不动）；书签卡片收敛为 14px 标题 + 11px 辅助两档字号，描述最多 2 行且不恒高，网址与归属合并一行。
4. **书签夹颜色**：后台「功能设置 → 书签夹颜色」全站统一色板，8 个预设各带浅 / 深色一对 + 自定义 hex（严格 `#RRGGBB`，非法整体回退 classic）；`RootLayout` 首帧注入 `--ff-color-light` / `--ff-color-dark`，`folder-float.css` 用 `color-mix()` 派生全部配色，默认观感与原版一致。
5. **清理与加固**：删除零引用的 `BookmarkFolderCard.tsx`、`.pb-folder*` 死样式段、`sidebar-mode.ts`；修复 `/api/settings` POST 新建键按声明分组落库；自动补全的服务端图标加协议白名单。

### 验证
- `npx tsc --noEmit` 通过；`NEXT_DIST_DIR=.next-1210 next build` 通过（16/16 页面，构建污染已还原）；
- `Pinbranch_Backups/verify-20261210.mjs`：**52/52**（静态契约 + HTTP 8/8）；
- `Pinbranch_Backups/verify-settings-20261210.mjs`：**8/8**（登录 → 保存 → 回显 → 分组落库 → 匿名首帧注入 → 非法 hex 回退 → 自定义色生效 → 恢复默认），4 个设置项已自动还原。

### 人工确认（建议）
- 3000 端口刷新看：明暗主题下文件夹配色、三档侧边栏默认形态、132×112 与 `gap-5` 观感、两档字号卡片；
- 后台「功能设置」保存后切回前台（不同页面会自动重新挂载）查看效果；
- 后台「批量添加」粘贴几个只有网址的行，确认自动补出的标题 / 描述 / 图标。

**清单与回滚**：`Pinbranch_Backups/backup/20261210-1637/改动文件清单.txt`（23 修改 / 3 新增 / 2 删除，含 12-09 全量）与同目录 `pre-change/` 单文件副本；完整决策口径见 `CHANGELOG.md` 的 2026-12-10 节。

---

## 2026-12-13 展示优化（仅图标模式修复 / 文件夹去凸起与双纸展开 / 配色去泛白 / 默认颜色）

本轮继续在副本 `Pinbranch_Work_261124` 叠加，源项目 `pintree-deploy` 一行未动、未提交。**零数据库结构变更、零新增 API、零新增请求**。

### 改动
1. **仅图标模式修复**：`ui/sidebar.tsx` 按钮变体 `!p-4` → `!p-2`（32px 按钮不再被 16px 内边距压成 0 内容区），`SidebarMenuItem` icon 模式收窄为 `px-1`；`website/sidebar.tsx` 分层 padding 同步收窄，并在 icon 模式隐藏网站名、文字、计数、展开箭头、分组标题、分隔线与两处子树容器，只留**标题区一个 logo 图标、每个文件夹项一个文件夹图标**，保持 32px 按钮内 14~32px 居中不压缩。目录树的代码逻辑与数据一行未动，点左上角按钮展开后完整树照常显示。
2. **文件夹视觉**：删除 `.ff-back::before` 凸起标签及配套的 `--ff-tab` / `padding-top`，后板改为纯圆角矩形；白纸由一张改为**两张**（`--1` 前张带地址栏与内容线装饰、`--2` 后张纯白），静止时叠合只露上沿白边，hover 开盖时两张分别上跳并左右错位、反向小角度倾斜，形成前后错开的展开效果；`--sm` 小卡片幅度收窄，不压上一行。
3. **配色去泛白**：8 个预设色值**完全不变**，只调派生公式 —— 前板主色占比从 50%~67% 提到 88%~100%（底部为纯主色），后板改为主色混黑略深，纸页地址栏 / 内容线分别提到 28% / 42% 主色，阴影加深。默认观感更饱和、层次更清楚。
4. **「经典」→「默认颜色」**：`folder-colors.ts` 中 `classic` 的 label 改名，key 保持 `classic` 不变（已保存的设置不失效）；后台两处文案同步，并注明该色可用于恢复原始颜色。
5. **连带对齐**：去掉凸起占用的 `padding-top` 后卡片实际高度变为 112px，骨架屏由 `h-[130px]` 对齐为 `h-[112px]`。

### 验证
- `npx tsc --noEmit` 通过；`NEXT_DIST_DIR=.next-1213 next build` 通过（`BUILD_EXIT=0`，`tsconfig.json` 已还原）；
- `Pinbranch_Backups/verify-20261213.mjs`：**38/38**（A–D 组静态契约 31 项 + HTTP 7/7）；
- 额外核对构建产物 CSS：`data-collapsible=icon` 变体规则 19 条，`!p-2` / `px-1` / `py-2` / `pl-0` 与两张纸的四组 `translate(...)` 全部已编译，`ff-back::before` 残留 0，确认不是「改了源码但 Tailwind 没生成」。

### 人工确认（建议）
- 3000 端口当前库设置为 `sidebarDisplay=icon`、`folderColorTheme=classic`，刷新首页即可直接看**仅图标模式 + 新版默认颜色**；
- 建议再看：切换其他 7 个预设色在明暗主题下的观感、hover 开盖时两张纸的展开、点左上角按钮展开侧边栏后的完整目录树、375px 窄屏。

**清单与回滚**：`Pinbranch_Backups/backup/20261213-1200/pre-change/` 为 7 个改动文件的逐字节副本；完整决策口径见 `CHANGELOG.md` 的 2026-12-13 节。

---

## 2026-12-13 第二轮展示优化（纸张平行完整展开 / logo 指向首个合集 / 色板提亮 / 移动端适配）

本轮继续在副本叠加，源项目 `pintree-deploy` 一行未动、未提交。**零数据库结构变更、零新增 API、零新增请求**。纸张动效会推翻上一轮的「前后错开弹出」，按用户要求先查参考站点、复述理解并得到确认后才动手。

### 改动
1. **纸张同步平行完整展开**：参考 `github.m417.asia/pintree/` 的 `.paper-1`/`.paper-2`（同步纯 `translateY`、上下错开、零旋转），把两张纸改为共用同一条 transition 的 `translateY(-100%)` / `translateY(-20%)`，hover 时收成 20% 高的小纸片并浮于前板之上，两页平铺完整可见、始终在容器内不压上一行；前板 `rotateX(-32deg)` 开盖**不变**。百分比相对纸高，大小卡片自适应。
2. **前后台标题 logo**：前台侧边栏顶部 logo 由 `goHome()` 改为 `handleLogoClick` → 打开第一个合集；后台 logo 已是 `<Link href="/">`，跳前台后首屏自动打开第一个合集；侧边栏「书签集」入口保持不变。
3. **色板提亮提饱和**：7 个非默认预设色值提高饱和度、明度适中（不靠混白提亮，故不泛白）；「默认颜色」保持原浅蓝/宝石绿不变，仍可恢复原始色；派生公式沿用上一轮。
4. **手机白纸发黑修复**：白纸改直接字面 `#FFFFFF` 并声明 `color-scheme: light`；后板/前板/装饰/文字/阴影在**使用处**加双声明纯色回退 —— 自定义属性不做语法校验，老 WebView 不支持 `color-mix()` 时会落到纯主色，不再透出深色底。
5. **移动端自适应**：网格最小列宽 150→140px、卡片宽 `min(132px, 100%)`、内容区加 `pb-grid-pad` 窄屏类并收窄留白到 16px、`@media (max-width:640px)` 下 `overflow-x: clip` 兜底；不动 viewport meta、不禁用用户缩放。

### 验证
- `tsc --noEmit` 通过；`NEXT_DIST_DIR=.next-1213b next build` 通过（`tsconfig.json` 已还原）；
- `Pinbranch_Backups/verify-20261213b.mjs`：**38/38**（静态 31 项 + HTTP 7/7）；
- 额外核对构建产物 CSS：窄屏规则、两纸平移、`height:20%`、`z-index:4`、`color-scheme:light` 全部已编译，旧带 rotate 的错开动效残留 0。

### 人工确认（建议）
手机浅色模式纸页是否为白、375px 窄屏两列是否完整、hover 开盖时两张纸是否同步平行完整展开、切换 7 个新预设色的明暗主题观感、点前后台 logo 是否都到第一个合集。

**清单与回滚**：`Pinbranch_Backups/backup/20261213-1400/pre-change/` 为 5 个改动文件的逐字节副本；完整决策口径见 `CHANGELOG.md` 的 2026-12-13(b) 节。

---

## 2026-12-13 第三轮：按参考站 SVG 结构适配文件夹卡片

以当前项目目录为主要依据，先核查入口与引用链，再参照参考站 `createFolderCard` 的 SVG 结构（5 个 rect / `viewBox="0 0 100 80"`）替换原有的四层 DOM 实现。

**结构与配置核查结论**：

- 唯一入口链：`src/app/page.tsx` → `src/components/bookmark/BookmarkGrid.tsx` → `FolderFloat.tsx` → `folder-float.css`（组件内相对 import，路径不变）；
- 首帧配色由 `src/app/layout.tsx` 注入 `--ff-color-light` / `--ff-color-dark`，取自 `src/lib/folder-colors.ts` 经 `resolveFolderColors()` 解析；后台设置页写入 `SiteSetting`，`/api/settings` 白名单来自 `defaultSettings.ts`；
- `next.config.js`（`distDir`）、`postcss.config.mjs`（仅 tailwindcss）、`tailwind.config.ts`（content 覆盖 `src/components`）、`vercel.json` → `scripts/vercel-build.sh` 均**无需改动**：SVG 内联渲染、纯 CSS hover 动画不经过 Next 图片/资源管线，构建链保持原样。

**改动点**：

1. `FolderFloat.tsx`：四层 DOM 换成用户给定的 5-rect SVG 原文（坐标/尺寸未改）；标签移到 SVG 下方（前板压扁时文字不变形）；保留 `href` 协议白名单、`<a>`/`<div>` 动态标签、`style` 尺寸覆盖与 `folder-float--sm` 类名。
2. `folder-float.css`：动画规则照搬参考站 `css/tailwind.css` 1828–1918 行 —— 前板 `skewY(0deg) scaleY(0.6)` 压扁让位、两纸 `y:12` / `y:22`、整卡 `translateY(-5px)`、`0.3s ease-in-out`；`--folderColor` 映射全站色板变量；后板双声明纯色回退、纸张显式字面色、`prefers-reduced-motion` 保留。SVG 坐标固定，尺寸天然等比缩放，不再需要 sm 动画覆盖。
3. `BookmarkGrid.tsx`：只传 `--ff-w: min(132px, 100%)`（去掉不再使用的 `--ff-h`），骨架屏 `h-[112px]` → `h-[136px]` 对齐新卡片高度；网格 `gap-5`、目录树、`auto-fill` 结构不动。

**验证方式**：`npx tsc --noEmit`、`NEXT_DIST_DIR=.next-1213c next build`、`next start -p 3000`、`Pinbranch_Backups/verify-20261213c.mjs`（43/43，含 HTTP 7/7），并额外核对构建产物 CSS 确认 PostCSS 保留了 `y:12` / `y:22` / `scaleY(.6)` 等 SVG geometry 属性（否则动画会失效）。改动前留档在 `Pinbranch_Backups/backup/20261213-1435/pre-change/`。

---

## 2026-12-13 第四轮：主题切换只渐变颜色，消除「先拉伸再恢复」

**问题定位（CDP 逐帧实测）**：切换深浅色时，旧规则 `html.theme-switching * { transition: none !important; animation: none !important; }` 把 `.pb-view` 的入场动画（`pb-view-enter`，`opacity 0→1` + `translateY(6px)`，`fill-mode: both` 保持终态）一并取消；抑制类仅 rAF×2（实测 1 帧 ≈16ms）就移除，动画随之**从头重播**，整页内容先淡入 / 位移再恢复，并连带 `overflow-y:auto` 容器滚动条出现 / 消失造成 5px 横向布局抖动。实测卡片 `y` 波动 6px、`width` 波动 5px、首尾恢复。

**改动点**：

1. `src/app/globals.css`：`theme-switching` 窗口不再取消 `animation`、不再 `transition:none`，改为把 `transition-property` 用 `!important` 统一约束到颜色类属性（`color` / `background-color` / `border-color` / `fill` / `stroke` / `box-shadow` / `outline-color` / `text-decoration-color`）、统一 `180ms ease-out`、`delay 0`。几何 / `transform` 属性一概不过渡；所有元素同起同止渐变，也保留了原先「避免分批切换闪烁」的效果。
2. `src/components/providers/ThemeProvider.tsx`：`dark` 类与 `colorScheme` 由 `useEffect`（paint 后）改为在 `toggleTheme` 内**同步**落地，确保与约束窗口同帧生效；移除时机由 rAF×2 改为 200ms 定时窗口，覆盖完整 180ms 渐变；保留 `toggleSeqRef` 防连点竞争。
3. `src/components/bookmark/folder-float.css`：`transition: all` 全部收窄为显式属性列表（前板保留 `fill` 颜色渐变 + hover 实际变化的 `y` / `height` / `rx` / `ry` / `transform`；纸张只列 `y` / `transform`；整卡只列 `transform`），杜绝通配过渡把无关尺寸属性带入切换。12-13(c) 的文件夹打开动效与 `prefers-reduced-motion` 均不变。

**验证方式**：`npx tsc --noEmit`、`NEXT_DIST_DIR=.next-1213d next build`（BUILD_EXIT=0、`tsconfig.json` 已还原）、`next start -p 3000`、`Pinbranch_Backups/verify-20261213d.mjs`（**33/33**：源码静态 14 + 构建产物 CSS 7 + HTTP 7 + CDP 运行时 5）。CDP 组逐帧采样确认：卡片 `x/y/w/h` 全程稳定（波动 0）、`.pb-view` 未重播、约束窗口覆盖完整渐变期、背景色出现 ≥3 个中间色（颜色渐变生效）。构建产物 CSS 复核 `transition-property:color,background-color`、`180ms`、`y:12` / `y:22` / `scaleY(.6)` 均已编译，`transition:all` 残留 0。改动前留档在 `Pinbranch_Backups/backup/20261213-1450/pre-change/`。

**未改**：主题变量取值、色板、后台设置、API、数据库结构、构建/部署配置、页面切换逻辑。零新增请求。

---

## 2026-12-13 第五轮：切换深浅色时文字闪烁修复

**根因（CDP 逐帧实测）**：12-13(d) 把 `color` 与 `background-color` 一起纳入 180ms 渐变后，文字色与底色**反向插值**，中间帧标题 `rgb(138,139,141)` / 卡片底 `rgb(130,130,133)`，对比度跌到 **1.12**（首帧 15.29、末帧 13.81），文字几乎消失再出现 = "字体闪一下"。字体族、字重、`opacity` 全程不变，排除字体渲染问题。

**改动点（最小范围，仅 1 个文件 1 处）**：`src/app/globals.css` 的 `theme-switching` 窗口把 `color` / `background-color` 从 `transition-property` 列表移除（= 文字色与底色**同帧瞬切**，无中间态），其余装饰性颜色 `border-color` / `fill` / `stroke` / `box-shadow` / `outline-color` / `text-decoration-color` 仍保留 180ms 渐变。`ThemeProvider.tsx`、`folder-float.css`、字体列表 / 选中状态 / 其他样式交互一律不动。

**验证方式**：`npx tsc --noEmit`、`NEXT_DIST_DIR=.next-1213e next build`（BUILD_EXIT=0、`tsconfig.json` 已还原）、`Pinbranch_Backups/verify-20261213e.mjs`（**30/30**，含 CDP 运行时 8 项）；回归 `verify-20261213d.mjs` 34/34、`verify-20261213c.mjs` 43/43。CDP 复核：修复后文字/底色全程对比度 **13.81~15.29**（最低 13.81，≥4.5 门槛），文字色与底色各仅 2 个值（同帧瞬切），装饰色仍有 ≥3 个中间色（渐变保留），卡片几何波动 0、`.pb-view` 未重播。改动前留档在 `Pinbranch_Backups/backup/20261213-1500/pre-change/`。

---

## 2026-12-13 第六轮：手机端页面横向挤出修复

**根因（CDP 375px 逐元素实测）**：`page.tsx` 的内容区 `div.flex.flex-1.flex-col` 作为 flex 子项默认 `min-width:auto`，会被搜索栏 / header 的 min-content 撑宽；`header.tsx` 的 `grid-cols-[1fr_auto_1fr]` 中 `1fr` 等价 `minmax(auto,1fr)`，同样按 min-content 撑轨道。375px 视口下内容区实测被撑到 **496.4px**（超出 121.4px），header / 搜索栏 / 网格 / footer 全部跟着变宽，文件夹网格变 3 列（第三列 right=475.6px 被裁），body 的 `overflow-x: clip` 又把溢出直接裁掉 —— 即「完全挤出去、无法缩小」。viewport meta 本身正确（`width=device-width, initial-scale=1`，无 `maximum-scale` / `user-scalable=no`），不是缩放被禁用。

**改动点（2 个代码文件 + 1 处注释）**：
1. `src/app/page.tsx`：首页视图与合集浏览视图两处内容区均加 `min-w-0`，切断 flex 子项的 min-content 撑宽链。
2. `src/components/website/header.tsx`：三列 grid 改 `grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]`，允许轨道收缩；桌面宽度充足时表现与原 `1fr` 完全一致。
3. `src/app/globals.css`：仅订正 12-13(b) 注释（明确 `clip` 只裁溢出、不消除溢出），规则本身不动。

**验证方式**：`npx tsc --noEmit`、`NEXT_DIST_DIR=.next-1213f next build`（BUILD_EXIT=0、`tsconfig.json` 已还原）、`Pinbranch_Backups/verify-20261213f.mjs`（**35/35**：源码静态 9 + 构建产物 CSS 5 + HTTP 8 + CDP 运行时 13）。CDP 375px 实测：`doc/body.scrollWidth` 均 496→**375**、header 宽 **375**、越界元素 179→**0**、文件夹网格 3 列→**2 列**、切换主题后仍零溢出；真实登录态（4 个顶部按钮）全部落在视口内；1280px 桌面 header / 6 列网格 / 按钮位置与修复前逐项一致。回归 12-13(e) 30/30、(d) 34/34、(c) 43/43。改动前留档在 `Pinbranch_Backups/backup/20261213-1515/pre-change/`。

**未改**：viewport meta、按钮文字与功能、搜索栏 / 网格 / 色板 / 主题规则、API、数据库结构、构建与部署配置。零新增请求。

---

## 致谢 / 许可 / 免责声明

- **[Pintree](https://github.com/Pintree-io/pintree)** — 本项目的上游开源项目
- 所有开源依赖的作者与维护者

本项目采用 **MIT License**，详见 [LICENSE](./LICENSE)（保留原作者 Copyright (c) 2024 Pintree.io）。

Pinbranch 是基于 Pintree 的独立衍生作品，原项目及其作者不对本衍生版本的修改负责。软件按「原样」提供，不附带任何明示或暗示的担保。
