# Pinbranch 安全代码审阅报告

- 审阅日期：2026-09-05
- 审阅范围：`src/app/api/**` 全部 API 路由、`src/actions/**`、`src/components/**` 中的渲染/数据流、`next.config.js`、`prisma/schema.prisma`
- 审阅方式：静态代码审阅 + 路由鉴权矩阵比对 + 类型检查 → Vercel 等价构建验证

---

## 一、鉴权矩阵（审阅前）

| 路由 | 方法 | 审阅前鉴权 | 风险 |
| --- | --- | --- | --- |
| `/api/admin/collections/[id]/bookmarks` | GET | ❌ 无 | 匿名可拖走后台全部书签 |
| `/api/collections` | GET | ❌ 无 | 匿名可拿全部合集（含密码明文） |
| `/api/collections/import` | POST | ❌ 无 | 匿名可批量写库 |
| `/api/collections/import-recover-data/recover-folders` | POST | ❌ 无 | 匿名可批量写库 |
| `/api/collections/import-recover-data/recover-bookmarks` | POST | ❌ 无 | 匿名可批量写库 |
| `/api/settings/initSettings` | GET | ❌ 无 | 匿名触发写库 + Referer SSRF |
| `/api/url-info` | POST | ❌ 无 | SSRF / 免费代理 |
| `/api/search/bookmarks` | GET | ⚠️ 部分 | `scope=current` 越权读私密内容 |
| `/api/images/[id]` | GET | ❌ 无 | IDOR，可读非公开图片 |

---

## 二、已修复问题

### P0 — 严重

#### 1. 硬编码 JWT 回退密钥
- **文件**：`src/app/api/auth/[...nextauth]/options.ts`
- **原代码**：`secret: process.env.NEXTAUTH_SECRET || "QmJBzzN86SFfUw4MNRg6e3AngucQZhjMP/sOfvqeP6M="`
- **影响**：该密钥随开源仓库公开。任何人都可离线签发一个合法管理员 JWT，**完全绕过登录**。
- **修复**：删除回退值，改由 `src/lib/auth/secret.ts` 延迟解析（见下方「构建回归修复」）。
- ⚠️ **修复过程中的一次回归（已修正）**：第一版把缺失密钥写成**模块顶层 `throw`**，Next.js 在 `next build` 的「收集页面数据」阶段会 import 该模块，导致 Vercel 构建直接失败（本地因 `.env.local` 有该变量而未暴露）。现已改为延迟解析且任何环境下都不抛异常。

#### 1.1 构建回归修复：会话密钥延迟解析（2026-09-27）
- **文件**：`src/lib/auth/secret.ts`（新增）、`src/app/api/auth/[...nextauth]/options.ts`
- **问题**：模块顶层抛错 → Vercel 报 `NEXTAUTH_SECRET 未配置` + `无法收集 /api/admin/collections/[id]/bookmarks 的页面数据`，构建退出码 1。
- **修复**：
  1. `authOptions` 改用 **getter** 延迟求值（`get secret() { return getAuthSecret(); }`），模块导入阶段不触碰环境变量；
  2. `getAuthSecret()` **永不抛异常**，取值优先级：`NEXTAUTH_SECRET` → 由服务端私有变量（`DATABASE_URL`，或 `ADMIN_EMAIL:ADMIN_PASSWORD`）SHA-256 派生 → 进程内随机兜底；
  3. 密钥在同一进程内缓存，保证会话不漂移；派生结果在同一部署环境变量不变时恒定，重新部署不会强制掉线。
- **安全取舍**：派生值不在开源仓库中，且需要 `DATABASE_URL` 这类服务端私有变量才能复现，因此不构成「公开密钥可伪造 JWT」。但仍**强烈建议显式配置 `NEXTAUTH_SECRET`**，以独立掌控会话密钥生命周期；改动 `DATABASE_URL` 或管理员账号会使既有会话失效（需重新登录）。
- **验证**：8 个场景单元测试全通过（含 `NODE_ENV=production` 且缺全部变量时「仅导入模块不抛异常」），并完成一次缺少 `NEXTAUTH_SECRET` 的真实 `next build`。

#### 2. 匿名可读取所有合集（含密码明文）
- **文件**：`src/app/api/collections/route.ts`
- **原逻辑**：仅当显式传 `?publicOnly=true` 才过滤 `isPublic`；响应 `...collection` 展开整行。
- **影响**：`curl https://<site>/api/collections` 即可拿到**全部私密合集及其密码明文**。
- **修复**：未登录一律强制 `{ isPublic: true }`；响应剥离 `password`，改返回 `isPrivate: boolean`。

#### 3. 匿名可读取后台书签数据接口
- **文件**：`src/app/api/admin/collections/[id]/bookmarks/route.ts`
- **影响**：完全无鉴权，返回该合集下全部书签与子文件夹。
- **修复**：加 `getServerSession` 鉴权；剥离子文件夹密码；`sortField` 加字段白名单防探测。

#### 4. 搜索结果越权（私密合集/文件夹可被检索）
- **文件**：`src/app/api/search/bookmarks/route.ts`
- **原逻辑**：`scope === 'current'` 分支只按 `collectionId` 过滤，未校验合集 / 文件夹是否公开。
- **影响**：匿名用户构造 `?q=a&scope=current&collectionId=<私密合集ID>` 即可检索私密内容。
- **修复**：未登录一律附加「公开合集 + 非私密文件夹」约束（`publicVisibilityCondition()`）。

#### 5. 三个批量写入接口无鉴权
- **文件**：
  - `src/app/api/collections/import/route.ts`
  - `src/app/api/collections/import-recover-data/recover-folders/route.ts`
  - `src/app/api/collections/import-recover-data/recover-bookmarks/route.ts`
- **影响**：匿名访客可调用并批量创建合集 / 文件夹 / 书签，污染或撑爆数据库。
- **修复**：三个接口均加鉴权 + 入参数组类型校验。

#### 6. SSRF + 匿名抓取
- **文件**：`src/app/api/url-info/route.ts`
- **原逻辑**：无鉴权；直接 `fetch(userUrl)` 且 `redirect: 'follow'`。
- **影响**：探测内网服务、读取云厂商元数据（`169.254.169.254`）、把本站当免费代理。
- **修复**：新增 `src/lib/utils/ssrf.ts`——协议白名单、内网 IP / 域名拦截、DNS 解析后逐条校验、手动逐跳重定向校验；接口加鉴权。

### P1 — 高

#### 7. `initSettings` 匿名写库 + Referer 驱动的 SSRF
- **文件**：`src/app/api/settings/initSettings/route.ts`、`src/actions/init-settings.ts`
- **原逻辑**：无鉴权；用请求头 `Referer` / `Host` 拼出 `baseUrl` 再服务端 `fetch`。
- **影响**：伪造 `Referer` 即让服务端请求任意外部地址。
- **修复**：接口加鉴权；默认图片改为直接读 `public/` 磁盘文件，**彻底移除 HTTP 抓取**。

#### 8. 私密文件夹内容进入共享 / CDN 缓存
- **文件**：`src/app/api/collections/[id]/bookmarks/route.ts`
- **原逻辑**：无论公开或私密，一律 `Cache-Control: public, max-age=15, s-maxage=30`。
- **影响**：同一 CDN 节点可能把已被解锁的私密书签返回给其他访客。
- **修复**：命中私密文件夹时改 `private, no-store, no-cache, must-revalidate`。

#### 9. 文件夹口令通过 URL 查询串传输
- **文件**：`src/components/bookmark/BookmarkGrid.tsx`、`src/app/api/collections/[id]/bookmarks/route.ts`
- **影响**：口令残留在浏览器历史、Vercel / NGINX 访问日志、Referer 头中。
- **修复**：新增 `src/lib/utils/folder-password.ts`，改用 `x-folder-password` 请求头；服务端保留查询串作为旧客户端兼容回退。

#### 10. 批量赋值（Mass Assignment）
- **文件**：`src/app/api/collections/[id]/route.ts`（PATCH）
- **原代码**：`data: { name, slug, ...restData }`
- **影响**：请求体里任意字段都会写库（可篡改 `viewCount`、`createdAt` 等）。
- **修复**：改为显式字段白名单；无可更新字段时返回 400。

#### 11. 设置项任意键注入
- **文件**：`src/app/api/settings/route.ts`（POST）
- **原逻辑**：请求体任意 `key` 都会被 upsert 落库。
- **修复**：只允许 `defaultSettings` 中声明过的 key；值统一字符串化（对象走 `JSON.stringify`）；移除 `maxDuration = 60`。

#### 12. 图片接口越权访问（IDOR）
- **文件**：`src/app/api/images/[id]/route.ts`
- **原逻辑**：完全不校验 `Image.isPublic`，知道 id 即可读取任意图片。
- **修复**：非公开图片需登录；MIME 白名单（排除 SVG）；补 `X-Content-Type-Options: nosniff` 与 CSP `sandbox`。

#### 13. 会话对象写入服务端日志
- **文件**：`src/app/api/collections/[id]/export/route.ts`
- **原代码**：`console.log('session', session)`
- **修复**：移除，并加注释禁止再次引入。

#### 14. SVG + 通配域名的图片优化 XSS 面
- **文件**：`next.config.js`
- **原配置**：`dangerouslyAllowSVG: true` + `remotePatterns: [{ hostname: '**' }]`，无缓解措施。
- **修复**：补 `contentDispositionType: 'attachment'` 与 `contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;"`。

#### 15. 统计 ID 直接拼进 `<script>`
- **文件**：`src/components/analytics/Analytics.tsx`、`src/app/api/settings/route.ts`
- **修复**：`googleAnalyticsId` / `clarityId` 落库前白名单过滤 `[A-Za-z0-9-]`；组件侧二次过滤。

---

## 三、审阅后确认安全的部分

- `src/app/layout.tsx` 的 `dangerouslySetInnerHTML` 是硬编码主题初始化脚本，不含任何用户输入。
- `bookmarks` / `bookmarks/batch` / `bookmarks/[id]` / `collections/[id]` / `folders` / `folders/[id]` / `upload` / `collections/reorder` 均已鉴权，且写入字段为显式挑选。
- `collections/slug/[slug]` 已限定 `isPublic: true`（本次补齐密码剥离）。
- `/api/collections/[id]/folders/[folderId]/path` 仅返回文件夹名称，与首页文件夹卡片已展示的信息一致，无额外泄露。
- 全部 Prisma 查询使用参数化 API，不存在 SQL 注入面。

---

## 四、建议后续处理（本次未改动，涉及 schema / 架构，需确认后再动）

| 项 | 说明 | 风险 |
| --- | --- | --- |
| 密码明文存储 | `Collection.password`、`Folder.password` 为明文 | 数据库泄露即全量口令泄露 |
| `ADMIN_PASSWORD` 明文比对 | `authorize()` 中 `credentials.password !== process.env.ADMIN_PASSWORD` | 建议改存 bcrypt hash |
| 无速率限制 | 登录接口、`url-info` 均无频率限制 | 可被暴力破解 / 资源耗尽 |
| `revalidateTag` 空转 | 项目未使用 `unstable_cache`，所有调用均为 no-op | 性能噪音，非安全项 |
| 文件夹层级无数据库级约束 | 依赖应用层校验（本次已加 10 层上限） | 直接改库可绕过 |

---

## 五、验证

- `npx tsc --noEmit` → 0 errors
- Vercel 等价构建（`prisma generate` → `prisma format` → `next build`）
- 本地实测：登录流程、逐层打开文件夹、创建文件夹、图标显示、文件夹移动、搜索结果路径与开关

---

# 追加审阅（2026-10-04）：合集级公开/私有访问控制

## 问题

「公开/私有」切换看似无效，根因有两层：

1. **编辑合集对话框没有 isPublic 开关**：`EditCollectionDialog.tsx` 只有名称/排序/描述，合集创建后可见性永远无法修改（只有创建时能选）。
2. **私有合集内容接口无服务端校验**：`isPublic=false` 只是个标签。匿名用户知道合集 ID 即可直接拉取私有合集全部内容：
   - `GET /api/collections/[id]/bookmarks`（只校验文件夹密码，不看合集可见性）
   - `GET /api/collections/[id]/folders`（泄露文件夹结构/名称/私密标记）
   - `GET /api/collections/[id]/folders/[folderId]/path`（泄露文件夹名称链）

## 修复

| 文件 | 改动 |
| --- | --- |
| `EditCollectionDialog.tsx` | 新增「公开访问」Switch（与创建对话框一致），打开时同步最新数据 |
| `bookmarks/route.ts` | 查内容前先做合集级校验：不存在 → 404；私有且未登录 → 403（`collectionPrivate: true`，`Cache-Control: private, no-store`）；另补「folderId 必须属于该合集」的跨合集探测防护；500 响应不再回传内部错误细节 |
| `folders/route.ts` | 同上合集级 404/403 守卫 |
| `path/route.ts` | 同上合集级 404/403 守卫 |
| `BookmarkGrid.tsx` | 区分两类 403：`collectionPrivate` → 展示「仅管理员可见」页（不弹密码框）；文件夹密码 → 维持原解锁流程 |

## 验证（处理器级运行时测试，真实数据库）

因本机环境无法跑完整 `next build`/`next dev`（见 MEMORY.md 已知问题），采用编译产物 handler 直调 + `request-async-storage` 注入伪造会话的方式实测，**8/8 PASS**：

- 匿名 GET bookmarks/folders/folders?all=true（私有合集）→ 403 + `collectionPrivate` + `no-store` + 无数据泄露
- 匿名 GET bookmarks（不存在的合集）→ 404
- 管理员（真实 next-auth JWT）GET bookmarks/folders（私有合集）→ 200
- PATCH 私有→公开后匿名立即 200；PATCH 公开→私有后匿名立即 403（切换即时生效）
- 测试改动的数据已全部恢复
