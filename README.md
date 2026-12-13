# Pinbranch

<div align="center">

**Version 1.0.0**


<h3>Pinbranch - 把浏览器书签变成导航网站</h3>
<p>基于 Pintree 二次开发，文件管理器式浏览、前后端近实时同步、部署友好的书签站点。</p>

</div>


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
13. [致谢 / 许可 / 免责声明](#致谢--许可--免责声明)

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
├── scripts/                       # vercel-build.sh
├── vercel.json                    # Vercel 构建配置
└── README.md                      # 本文件
```

---

---

## 致谢 / 许可 / 免责声明

- **[Pintree](https://github.com/Pintree-io/pintree)** — 本项目的上游开源项目
- 所有开源依赖的作者与维护者

本项目采用 **MIT License**，详见 [LICENSE](./LICENSE)（保留原作者 Copyright (c) 2024 Pintree.io）。

Pinbranch 是基于 Pintree 的独立衍生作品，原项目及其作者不对本衍生版本的修改负责。软件按「原样」提供，不附带任何明示或暗示的担保。
