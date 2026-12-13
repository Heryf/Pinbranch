# CHANGELOG

## 2026-12-01 ｜ 七项优化 + 书签图标自动获取

### 改动文件清单与摘要

**新增文件（3 个）**

| 文件 | 摘要 |
|---|---|
| `src/lib/favicon.ts` | 探测纯函数模块：探测源顺序表（可配置数组）、`parseDomain`（补协议/去 www./校验）、`probeImage`（`new Image()` 探测、单源 4000ms 超时、`naturalWidth>=32` 校验）、`collectCandidates`（串行探测、凑满 4 个候选停止、按 w 降序去重）、`createFallbackIcon`（本地 SVG 字母兜底图标、域名哈希固定色板、128×128）、`readCache/writeCache/clearCache`（`favicon_cache_v1` 7 天有效期，全部 try/catch 静默降级）。零依赖。 |
| `src/app/api/favicon/route.ts` | `GET /api/favicon?domain=xxx`：域名正则校验 + 内网黑名单（localhost/127./0.0.0.0/10./192.168./172.16–31./169.254./::1）双重拦截 SSRF，校验不通过直接返回 `{icons:[]}` 且零请求；抓 HTML（`safeFetch` + `AbortSignal.timeout(6000)` + UA Mozilla/5.0，经项目 SSRF 防护逐跳校验）用正则解析 `<link>` 的 icon/shortcut icon/apple-touch-icon/mask-icon 与 sizes 首数字；尝试 `manifest.json` 合并 icons[]；按 size 降序去重最多 8 条；全局 try/catch 任何失败返回 `{icons:[]}` + 200；响应 `Cache-Control: public, max-age=86400`。未引入 cheerio。 |
| `src/components/bookmark/FaviconPicker.tsx` | 「获取图标」子模块 UI：按钮三态（获取图标 / 获取中…带转圈 / 强制刷新图标）、解析失败按钮置灰 + 「网址格式不正确」提示且零请求、候选九宫格（flex-wrap、每格 ≥84×84px、中性浅底 `#f8fafc`、`{w}×{h}` + 来源标识两行小字、按 w 降序去重）、选中态（主色边框 + 右上角打勾 + 回填表单 icon，不自动提交表单）、48×48 选中预览 + 「清除图标」按钮、兜底字母图标放九宫格第一位（来源 fallback）+「未获取到原站图标，已生成本地字母图标」轻提示、缓存命中直接复用且再次点击按钮即强制刷新。`forwardRef` 暴露 `fetch()` 供 url 输入框回车触发。所有异步回调带 `seqRef` 过期判空，组件卸载不 setState。 |

**修改文件（10 个）**

| 文件 | 摘要 |
|---|---|
| `src/components/bookmark/CreateBookmarkDialog.tsx` | url 输入框下方嵌入 `FaviconPicker`（回车触发获取图标，不提交表单）；删除旧的「选择图标」小网格（由九宫格取代）。 |
| `src/components/bookmark/CreateBookmarkDialogGlobal.tsx` | 同上。 |
| `src/components/bookmark/EditBookmarkDialog.tsx` | 同上。 |
| `src/components/bookmark/BookmarkCard.tsx` | 新增 `id` prop 与 `trackBookmarkView()`：点击书签时 `navigator.sendBeacon` 上报访问计数（降级 keepalive fetch），不阻塞跳转。 |
| `src/components/bookmark/BookmarkGrid.tsx` | 两处 `BookmarkCard` 传 `id`（访问计数生效）；文件夹卡片尺寸 `132×112 → 100×70`，网格按钮改为 flex 居中，小卡片观感更协调且不遮挡内容。 |
| `src/components/bookmark/folder-float.css` | `--sm` 变体按 100×70 同步缩放（圆角 8px、标签 18px 高、纸张 top 22% 保证静止露出约 6px 白边、文字 12px/9px、hover 白纸上跳收窄为 `-8px` 防越界遮挡）；深色主题块显式声明 `--ff-paper: #FFFFFF`。 |
| `src/components/website/footer.tsx` | 移除 `LinkedIn` 入口（`linkedinUrl` 配置项及其图标）：老数据库残留的 linkedin 值不再渲染，页脚只显示真实配置的平台。 |
| `src/components/search/SearchBar.tsx` | 搜索引擎/AI 搜索选择行从「absolute 底部 + 固定 3rem + clipPath 裁切」改为输入框下方正常流布局：flex-wrap 自适应换行、高度自适应，手机端 5 个 AI 搜索选项完整可见可点，不再遮挡/被裁切；输入框展开高度 8rem→6rem，发送按钮恒居中。 |
| `src/components/providers/ThemeProvider.tsx` | 切换主题时同步 `document.documentElement.style.colorScheme`，声明页面已适配深浅色，阻止微信/夸克等 WebView「强制暗黑」把白色纸张反成黑色。 |
| `src/app/layout.tsx` | 新增 `export const viewport = { colorScheme: "light dark" }`，文档级 `<meta name="color-scheme">` 双保险。 |
| `src/app/globals.css` | `html` 增加 `overflow-y: scroll`：滚动条出现/消失不再挤动布局，消除主题切换时「左右收缩」的顿挫感。 |

**新增 API（1 个）**

| 路由 | 摘要 |
|---|---|
| `POST /api/bookmarks/[id]/view` | 访问计数：`viewCount` 原子自增并持久化；`Cache-Control: no-store`；任何失败静默返回 204；不做 revalidateTag（统计值不进前台缓存，避免额外函数调用消耗 Vercel 预算）。 |

### 探测源顺序表（R2，`src/lib/favicon.ts` 的 `SOURCES`，可配置数组）

| 顺序 | 源 | 来源标识 |
|---|---|---|
| 1 | `https://favicon.im/{domain}?larger=true` | im |
| 2 | `https://www.google.com/s2/favicons?domain={domain}&sz=128` | google |
| 3 | `https://icons.duckduckgo.com/ip3/{domain}.ico` | ddg |
| 4 | `https://api.faviconkit.com/{domain}/128` | faviconkit |
| 5 | `https://logo.clearbit.com/{domain}` | clearbit |
| 6 | `https://{domain}/apple-touch-icon.png` | site |
| 7 | `https://{domain}/favicon.ico` | site |
| 8 | `/api/favicon?domain={domain}`（本站自建） | api |

串行探测，命中（`naturalWidth>=32`）即继续下一个，累计 4 个候选或无源可试停止；全部失败进入本地字母兜底图标（fallback）。

### 数据库级别缓存

**本次未做（可选二期）**：候选图标目前只做前端 localStorage 缓存（7 天）；DB 级缓存需新增表或字段，与本次「不改数据库结构」约束冲突，留待二期。

### 已知限制

- **本地开发环境特例**：本机 DNS/hosts 把 `github.com` 解析为 `127.0.0.1`，`safeFetch` 的 SSRF 校验会正确拒绝「解析到回环地址的域名」，故本地请求 `/api/favicon?domain=github.com` 返回空数组 —— 这是安全防线的正确行为而非缺陷；部署到 Vercel（真实公网 DNS）后不受影响。本地验证正常域名请用 `nodejs.org` / `vitejs.dev`（已实测分别返回 3 条 / 1 条绝对 URL 图标）；
- Google（s2/favicons）与 DuckDuckGo 图标服务在国内网络可能超时（单源 4s 封顶），会自动落到下一探测源，不影响最终兜底；
- `favicon.im` / `faviconkit` 等第三方服务的可用性不受本站控制，失效时按失败处理并继续下一源；
- `/api/favicon` 抓取目标页使用正则解析，极少数把 `<link>` 写在注释或 JS 字符串里的站点可能解析出无效候选（前端 Image 探测会再过滤）；
- 兜底字母图标的色板共 10 色，同一域名永远同色，不同域名可能撞色；
- 微信/夸克等 WebView 的「强制暗黑」依赖其内核尊重 `color-scheme` 声明，极老内核可能仍反色；
- 访问计数依赖浏览器 sendBeacon，个别隐私插件可能拦截上报（表现为计数偏少而非错误）。

### 回滚方法

1. 改动前整包备份：`Git_Temp\Pinbranch_Backups\Pinbranch_20261201_1600_110626b_七项优化与favicon功能前基线.zip`（592 条目，含 `.git`）——解压覆盖 `pintree-deploy` 即可整体回滚；
2. 单文件恢复：`Git_Temp\Pinbranch_Backups\backup\20261201-1600\` 下按原目录结构存放了全部 11 个被修改文件的改动前副本，直接复制回项目对应路径即可；
3. git 方式（如已提交）：`git revert <本次提交>` 或 `git reset --hard 110626b`（会丢弃本次全部改动）。

---

## 2026-12-09 ｜ 前端优化提示词 v1（A/B/C/D/E/F/H/I 全量）+ 背景清理

**执行基线**：全部改动只在副本 `Git_Temp\Pinbranch_Work_261124` 上进行；动手前先把副本同步为源项目 `pintree-deploy` HEAD `110626b` 的最新工作树（含 12-01 的 17 项未提交改动），本地验证达标后**等用户确认才合并到源项目**。

### 改动前备份（`Git_Temp\Pinbranch_Backups\backup\20261209-1742\`）

| 文件 | 内容 |
|---|---|
| `Pinbranch_20261209-1742_源项目_改动前完整备份.tar.gz` | 600 条目（含 .git/.env.local，排除 node_modules 与 .next*） |
| `Pinbranch_20261209-1742_工作副本_改动前完整备份.tar.gz` | 432 条目 |
| `pinbranch_20261209-1742.sql` | 本地库 `pg_dump` 逻辑备份，10 张 CREATE TABLE |
| `修改日志.txt` / `baseline-manifest.json` / `改动文件清单.txt` | 时间/基线/摘要/影响范围、文件哈希快照、本轮精确改动清单 |

### 决策口径（逐项向需求方确认，未自行猜测）

| 项 | 结论 |
|---|---|
| 任务 G（Folder.color + DB 迁移） | **跳过**。评估结论：Vercel 构建脚本 `vercel-build.sh` 不跑迁移，加字段会让线上所有 Folder 查询 500；本轮零数据库变更、零迁移 |
| 任务 F | 沿用现有 `/api/bookmarks/[id]/view`，补 30 分钟同浏览器去重；不新建 `/visit`、不接合集计数 |
| D3 取数 | 复用现成 `/api/folders/all`（已有脱敏 + CDN 短缓存），不新增聚合接口 |
| D3 权限 | 匿名仅公开合集（`public, s-maxage=10`）；登录返回全部（`private, no-store`）；两种响应均带 `Vary: Cookie` |
| 背景 | `DoodleDecor` 5 个装饰元素全删并移除挂载；配色、点阵、卡片阴影保持不动 |
| H 录入格式 | 按提示词默认三种（纯 URL / `标题 | URL` / Markdown `[标题](url)`），不加 Tab/CSV |
| 验证 | 3000 端口 + `pg_dump` 数据库备份 |

### 改动摘要（按任务）

- **背景**：删除 `src/components/website/doodle-decor.tsx`，移除 `page.tsx` 的 import 与 `<DoodleDecor />` 挂载；`globals.css` 的米白纸底、22px 墨点点阵、`.sketch-card` 墨线硬阴影、荧光绿强调色全部原样保留。
- **A**：书签/文件夹/合集及两处骨架网格统一 `repeat(auto-fill, minmax(min(240|150|200px, 100%), 1fr))` + `gap-4`；`min(…,100%)` 保证窄屏不溢出；auto-fill 保证条目少时保留空列、卡片不拉伸。
- **B**：标题 `line-clamp-2`、描述 `line-clamp-3` + `min-h-[3.6rem]` 恒占 3 行、根节点 `h-full` 拉伸、图标容器固定 36px 与文本首行对齐。
- **C**：后台标题/描述 `line-clamp-2` 且补齐 `title` 悬浮全文；图标列空值与加载失败统一回退 `/assets/default-icon.svg`；列宽重排为 20% / 26% / 14%。
- **E**：前台 36px、后台 32px，统一 `object-contain` + `rounded-md` + 浅底框，不再 `cover` 裁切透明 favicon。
- **D1**：单条弹窗合集由普通 Select 改为可搜索 Command+Popover；文件夹按名称 + 全路径匹配；未选合集给「请先选择合集」；切换合集清空已选文件夹。
- **D2**：后台书签页面包屑旁加文件夹搜索直达，基于已有 `allFolders` 前端过滤并复用 `handleFolderClick`。
- **D3**：顶层搜索增加「文件夹」分组，点击 `handleFolderSelect(id, collectionId)` 跨合集直达；`/api/folders/all` 用 `getServerSession` 分流权限与缓存头。
- **F**：`/view` 用 HttpOnly Cookie `pb_bm_view`（只存 bookmarkId + 时间戳，不落库、不记访客标识）做 30 分钟去重；响应 `no-store`、不触发 `revalidateTag`。
- **H1**：新增 `POST /api/bookmarks/batch` 与既有 DELETE/PATCH 并存；鉴权、URL 规范化校验、同批/同合集两级去重、ambiguous 确认前不写入、`force` 二次补写、每批 20 条 `createMany`、部分失败不回滚、写后 `revalidateTag`。
- **H2**：新增 `BatchCreateBookmarkDialog`（粘贴/行表单、预检、左右对比确认、全部保留/跳过、结果统计与失败展开）；Header 并列「批量添加」；`ImportCollectionDialog` 与 `/api/collections/import*` 完全未动。
- **I**：新增 `lib/client/sidebar-mode.ts`（cookie `sidebar:mode` / `sidebar:last-collapsed`，沿用底层 `sidebar:state`）；前台 `page.tsx` 与后台 `AdminShell` 受控 `SidebarProvider`；`<Sidebar collapsible="icon"|"offcanvas">`；整条隐藏态挂 `SidebarRail`；前后台 Header 常驻三态循环按钮（保留 `SidebarTrigger` 与 Ctrl/Cmd+B）；`prefers-reduced-motion` 关闭侧边栏过渡。

### 验证结果

| 项目 | 结果 |
|---|---|
| `npx tsc --noEmit` | 0 错误 |
| `NEXT_DIST_DIR=.next-1209 … next build` | 成功，路由表含 `/api/bookmarks/batch`、`/api/folders/all`、`/api/bookmarks/[id]/view`；构建后已从源项目复制回 `tsconfig.json`，无污染 |
| `next start -p 3000`（副本产物） | `verify-20261209.mjs` **85/85**（静态 + HTTP 运行时） |
| 计数真实数据 | `verify-view-dedupe.mjs` **5/5**：首次 +1、重复不累加、验证后恢复原值 |
| 批量登录态链路 | `verify-batch-flow.mjs` **8/8**：写入 → 完全相同自动跳过 → ambiguous 确认前不写入 → force 补写 → 数据清理；复核最近 1 小时新增书签数 0 |
| 回归 | `/api/favicon` 200（3 条）、SSRF 内网仍拦截、`s-maxage=5` / `no-store` 缓存头未变、首页 200 无 Application error |

### 已知限制 / 需人工补测

- 本机无浏览器自动化，以下需在 3000 页面人工确认：深浅主题下三态切换观感、375px 窄屏网格与搜索面板、卡片等高观感、icon 态图标 tooltip、`prefers-reduced-motion` 降级；
- 登录态 `/api/folders/all` 返回私有合集文件夹的 `private, no-store` 已做代码断言与匿名态实测，建议登录后再实测一次；
- D2 后台搜索框只覆盖**当前合集**的 `allFolders`（与提示词口径一致），不跨合集；
- 折叠/窄栏态下 sidebar 内个别「hover 才可见」的隐藏操作未逐一适配，沿用 shadcn 默认隐藏规则；
- D3 前台文件夹结果最多 20 条。

### 回滚方法

1. 整包恢复：解压 `backup/20261209-1742/` 下两个 `.tar.gz` 覆盖对应目录；
2. 数据库：本轮**零数据库变更**，通常无需恢复；如需，`psql -f pinbranch_20261209-1742.sql`；
3. 单文件：按 `backup/20261209-1742/改动文件清单.txt`（18 修改 / 3 新增 / 1 删除）从备份 tar 挑文件还原；新增 3 个文件直接删除，被删的 `doodle-decor.tsx` 还原即可；
4. 合并前源项目未受任何改动，`git status` 仍为 12-01 的 17 项待提交。

---

## 2026-12-10 ｜ 安全修改与优化（侧边栏全局设置 / 批量自动识别 / 展示重设计 / 全站色板）

**基线**：继续在 `Pinbranch_Work_261124` 副本叠加（已含 12-09 全部改动）；源项目 `pintree-deploy` 未改动、未提交。改动前完整备份：`backup/20261210-1637/`（源项目 600 条目 / 副本 442 条目 `.tar.gz` + `pre-change/` 20 个单文件逐字节副本 + `pinbranch_20261210-1637.sql`，10 张表）。

### 决策口径（用户确认）
- 侧边栏是「全站全局配置」，不是每访客 cookie；「完全隐藏」纠正为「默认收起、仍可点开」，只删上一轮新增的按钮，原始 `SidebarTrigger` 保留，访客与管理员都能点开，后台不受影响。
- 文件夹颜色「保险一点，不动其他结构」：全站统一色板、管理员设置一次所有访客可见、不加数据库列；每色区分浅色 / 深色显示色；只需几个合理颜色。
- 自动识别「自动补 + 三层节流」，且「不增加大量 Vercel 请求量」。
- 需求 3：文件夹「只改尺寸和间距、图标不变、不动目录树」；书签卡片选 B「两档字号」。
- 清理范围「只删确定死代码」。
- 第 5 条「安全修改铁律」已定为后续所有修改的长期规则（写入用户级 MEMORY.md）。

### 修改 / 新增 / 删除
完整清单见 `backup/20261210-1637/改动文件清单.txt`：**23 修改 / 3 新增 / 2 删除**（相对源项目，含 12-09 全量差异）。
本轮新增 `src/lib/folder-colors.ts`；删除 `src/components/bookmark/BookmarkFolderCard.tsx`、`src/lib/client/sidebar-mode.ts` 与 `globals.css` 的 `.pb-folder*` 死样式段。

### 关键实现
- `lib/folder-colors.ts`：8 预设（默认 classic 沿用浅蓝 `#5E9FD6` / 宝石绿 `#0E9F6E`）+ `resolveFolderColors()`，纯常量纯函数，非法 hex 整体回退，绝不把后台原始字符串拼进 CSS。
- `RootLayout` 用 `resolveFolderColors()` 首帧注入两个 CSS 变量到 `<body>`；`folder-float.css` 全部派生色改 `color-mix()`，`--sm` 与两条 hover 动画结构保持不变。
- `SidebarProvider` 改用非受控 `defaultOpen`（shadcn 只写不读 cookie），管理员设置不会被历史 cookie 覆盖，左上角按钮仍可自由切换；`collapsible` 由 `sidebarDisplay` 决定（collapsed → offcanvas，其余 → icon）。
- 批量自动补全：前端 `new Image()` + 7 天 localStorage 缓存（0 Vercel 请求）、只对空白标题行调 `/api/url-info`（2.5s 硬超时）、同域名去重、并发 2、单批 15 域名、图标协议白名单、失败回退域名标题 + 字母 SVG。

### 代码审查发现并修复
1. `/api/settings` POST 新建设置项原用 `body.group` 兜底成 `basic`，而后台保存并不传 `group` → 本轮 4 个 `feature` 新键会被建到 `basic` 组 → `GET ?group=feature` 查不到、后台设置页永远回显默认值。改为按 `defaultSettings` 声明的 key→group 映射落库（`SETTING_GROUP_BY_KEY`）。
2. 自动补全拿到的服务端 `icon` 增加协议白名单（仅 `http(s)://` 与 `data:image/`），避免非图片协议写入书签图标字段。

### 验证
- `tsc --noEmit`：通过（exit 0）；
- `NEXT_DIST_DIR=.next-1210 next build`：通过（BUILD_EXIT=0，16/16 页面，`tsconfig.json` 已还原）；
- `verify-20261210.mjs`：**52/52**（A–F 组静态契约 + HTTP 8/8：`/`、`/api/settings?group=feature`、`/api/folders/all`、`/login`、`/api/favicon`）；
- `verify-settings-20261210.mjs`：**8/8** 全链路（登录 → 保存 → 回显 → 分组落库 → 匿名首帧注入 violet 浅深一对 → 非法 hex 回退 classic 且不进 body 内联样式 → 合法自定义色生效 → 恢复默认），4 个设置项已在 `finally` 精确还原；
- 数据库：零结构变更；验证脚本只临时改设置值，不写业务数据。

### 已知限制 / 需人工确认
- 侧边栏设置保存后需刷新前台页面生效（前台与后台是不同页面，切换会自动重新挂载）；同一标签页通过 data-sync 收到设置广播不会重置 `defaultOpen`，属预期。
- 自动识别最坏情况（15 个域名图标源全部超时）约 20s，UI 有「自动识别中… done/total」进度提示。
- 自定义 hex 为「宽松保存、严格渲染」：非法值会存进设置表但服务端回退 classic，后台有红色校验提示。
- 需人工浏览器确认：明暗主题配色观感、三档侧边栏默认形态、132×112 + `gap-5` 间距、两档字号卡片、后台批量自动补全实际效果、375px 窄屏。

### 回滚方法
1. 整包：`backup/20261210-1637/` 下两个 `.tar.gz` 覆盖对应目录；
2. 单文件：`pre-change/`（20 个逐字节一致副本）挑文件还原；新增的 `folder-colors.ts` 直接删除，被删的两个文件从 `pre-change/` 还原；
3. 数据库：零结构变更，通常无需恢复；如需 `psql -f pinbranch_20261210-1637.sql`；
4. 合并前源项目未受任何改动，`git status` 仍为 12-01 的 17 项待提交。

### 合并（未执行，等用户确认）
`Pinbranch_Backups/merge-20261210.mjs` 按 `merge-manifest.json` 精确复制 23 个修改 + 3 个新增、删除 2 个文件，删除前留档到 `pre-merge/`，逐文件 SHA-256 校验并生成 `merge-report.txt`。**本轮未运行合并、未提交、未 push**。

---

## 2026-12-13 展示优化（仅图标模式修复 / 文件夹去凸起与双纸展开 / 配色去泛白 / 默认颜色）

在副本 `Pinbranch_Work_261124` 叠加，源项目 `pintree-deploy` 一行未动、未提交。**零数据库结构变更、零新增 API、零新增请求**。

### 需求与确认口径
用户给 3 张截图 + 5 项诉求，其中 3 处属「不影响运行但有多种合理做法」的取舍，经确认后均按推荐口径执行：
1. 配色去泛白 → **只调派生公式**，8 个预设色值不变；
2. 两张白纸 → **前后错开弹出**（静止叠合露白边，hover 分别上跳 + 左右错位 + 反向小角度倾斜）；
3. 仅图标模式下子文件夹树 → **隐藏子树**，只留顶层单图标（目录树代码逻辑与数据不动，展开侧边栏后完整树照常显示）。

### 根因
- **仅图标模式挤压**：`ui/sidebar.tsx` 的 `SidebarMenuButton` 变体写 `group-data-[collapsible=icon]:!size-8 !p-4` —— 32px 按钮塞 16px 内边距，内容区被压成 0；`website/sidebar.tsx` 自定义内容（logo+网站名、箭头+文件夹图标+文字+计数、分组标题、子树）全无 icon 模式收敛规则，且 Header/Content/Group 的 `px-3`/`px-2`/`p-2` 层层 padding 吃掉 48px 窄栏。
- **改色泛白**：`folder-float.css` 前板为 `color-mix(主色 50%~67%, white)`，纸页装饰条仅 13% / 25% 主色，预设色一混白就发灰。
- **凸起与单纸**：`.ff-back::before` 即截图红框凸起，`--ff-tab` padding 专为它留位；`.ff-paper` 仅一张，hover 单纸上跳。

### 改动文件（7 个）
| 文件 | 改动 |
|---|---|
| `src/components/ui/sidebar.tsx` | `!p-4`→`!p-2`；`SidebarMenuItem` icon 模式 `px-1` |
| `src/components/website/sidebar.tsx` | 分层 padding 收窄 + 15 处 icon 模式收敛规则（隐藏文字/箭头/计数/标题/分隔线/两处子树） |
| `src/components/bookmark/FolderFloat.tsx` | 新增 `.ff-paper--2` 与 `.ff-paper--1` 两张纸；更新结构注释 |
| `src/components/bookmark/folder-float.css` | 删凸起与 `--ff-tab`；派生色去泛白；两张纸静止叠合 + hover 错开弹出；`--sm` 幅度收窄；`z-index` 调整 |
| `src/lib/folder-colors.ts` | `classic` 的 label「经典」→「默认颜色」（key 不变） |
| `src/app/admin/settings/basic/page.tsx` | 两处文案同步，注明可恢复原始颜色 |
| `src/components/bookmark/BookmarkGrid.tsx` | 骨架屏 `h-[130px]`→`h-[112px]`，与去凸起后实际卡片高度对齐 |

### 配色派生公式（旧 → 新）
| 变量 | 旧 | 新 |
|---|---|---|
| `--ff-back` | `var(--ff-color)` | `color-mix(主色 85%, black)` |
| `--ff-front-top` | `color-mix(主色 50%, white)` | `color-mix(主色 88%, white)` |
| `--ff-front-bottom` | `color-mix(主色 67%, white)` | `var(--ff-color)`（纯主色） |
| `--ff-bar` | `color-mix(主色 13%, white)` | `color-mix(主色 28%, white)` |
| `--ff-line` | `color-mix(主色 25%, white)` | `color-mix(主色 42%, white)` |
| `--ff-shadow` | 主色 30%（深色 45%）| 主色 35%（深色 50%）|

### 验证
- `tsc --noEmit`：通过（exit 0）；
- `NEXT_DIST_DIR=.next-1213 next build`：`BUILD_EXIT=0`，`tsconfig.json` 已还原；
- `verify-20261213.mjs`：**38/38**（A 组仅图标模式 10 项、B 组文件夹视觉 12 项、C 组改名 4 项、D 组连带与回归 5 项、E 组 HTTP 7/7）；
- 额外核对构建产物 CSS：`data-collapsible=icon` 变体规则 19 条，`!p-2`/`px-1`/`py-2`/`pl-0` 与两张纸的四组 `translate(...)` 全部已编译，`ff-back::before` 残留 0，`color-mix` 8 处 —— 排除「源码改了但 Tailwind 未生成」的假修复；
- 当前库设置 `sidebarDisplay=icon`、`folderColorTheme=classic`，3000 端口首页即为修复后的仅图标模式 + 新版默认颜色。

### 回滚方法
`Pinbranch_Backups/backup/20261213-1200/pre-change/` 下 7 个文件逐字节副本，按需覆盖还原；`修改日志.txt` 记录哈希。整包回滚仍可用 12-10 的两个 `.tar.gz` + 本轮 7 个副本组合。

### 待确认
本轮未生成新的合并脚本；12-10 的 `merge-20261210.mjs` 清单需叠加本轮 7 个文件后才会完整。**源项目未动、未合并、未提交、未 push**，等用户明确确认后再处理。

---

## 2026-12-13(b) 第二轮展示优化（纸张平行完整展开 / logo 指向首个合集 / 色板提亮 / 移动端适配）

在副本 `Pinbranch_Work_261124` 叠加，源项目 `pintree-deploy` 一行未动、未提交。**零数据库结构变更、零新增 API、零新增请求**。

### 需求与确认口径
用户给 3 张截图 + 4 项诉求；其中纸张动效会推翻 12-13(a) 刚确认的「前后错开弹出」，故按用户要求**先查参考站点并复述理解、得到明确确认后才动手**。经 AskUserQuestion 确认：
1. 纸张形态：**同步、纯垂直平移、上下错开、完全平行、完整展开**；参考 `https://github.m417.asia/pintree/` 的打开方式，前板 `rotateX(-32deg)` 开盖**不变**；
2. 配色：**改 7 个非默认预设色值**（推翻上一轮「色值不变」口径），派生公式沿用；
3. 左上角 logo：**前台与后台**标题 logo 点击都直接到「第一个合集」页面；
4. 移动端：**加窄屏 CSS 适配**，不动 viewport、不禁用缩放。

### 参考站点查证（`css/tailwind.css` 1828–1918 行）
文件夹为 SVG（`.folder__svg` 100×80），两张纸 `.paper-1` / `.paper-2` 各带 3 层由灰到白的叠纸质感；hover 时 `.paper-1 { y:12 }`、`.paper-2 { y:22 }`，两者都 `transform: translateY(0%)` —— 同步、纯垂直平移、上下错开、零 rotate/skew；前板 `skewY(0deg) scaleY(0.6)` 压扁让出空间，整卡 `translateY(-5px)`。

### 改动文件（5 个）
| 文件 | 改动 |
|---|---|
| `src/components/bookmark/folder-float.css` | 纸张 hover 改为共用同一条 transition 的 `translateY(-100%)` / `translateY(-20%)`（百分比自适应，无 sm 覆盖），收成 `height:20%` 小纸片并 `z-index:4` 浮于前板之上，两页上下错开平铺完整可见；基础 transition 加 height 平滑收回；删除旧带 rotate 的错开动效与 sm hover 规则。白纸改直接字面 `#FFFFFF` + `color-scheme: light`；后板/前板/装饰/文字色/阴影在各**使用处**加双声明纯色回退（自定义属性不做语法校验，回退不能写在变量声明处）。 |
| `src/components/website/sidebar.tsx` | 新增 `handleLogoClick`：`collections[0]` 走 `handleCollectionSelect`（SPA、不改 URL），无合集时退回 home；Header logo 的 onClick 改用它，侧边栏「书签集」入口保持不变。 |
| `src/lib/folder-colors.ts` | 7 个非默认预设色值提高饱和度、明度适中；`classic`（默认颜色）色值不动。 |
| `src/components/bookmark/BookmarkGrid.tsx` | 文件夹网格最小列宽 `150px→140px`（2 处）；卡片 `--ff-w: 132px → min(132px, 100%)`；4 处内容区容器加 `pb-grid-pad` 类。 |
| `src/app/globals.css` | 追加 `@media (max-width: 640px)`：`html/body max-width:100%`、`body overflow-x: clip`、`.pb-grid-pad.px-8` 左右留白 32px→16px。 |

### 配色（旧 → 新）
| 预设 | light | dark |
|---|---|---|
| 翡翠 | `#34B98A` → `#12C48C` | `#0B8A5E` → `#00B37A` |
| 青碧 | `#3FA9C4` → `#16B6D8` | `#1E7E97` → `#0A9CC4` |
| 紫罗兰 | `#8E7BD6` → `#8A5CF6` | `#6A54B8` → `#7D4AE8` |
| 琥珀 | `#E0A33E` → `#F5A623` | `#B8791F` → `#DE8A00` |
| 珊瑚 | `#E0805E` → `#FF6B4A` | `#B85A38` → `#E8502F` |
| 玫瑰 | `#DB7A92` → `#F2508A` | `#B34A66` → `#DB2F73` |
| 石墨 | `#7C8AA0` → `#5B84AB` | `#4A576B` → `#3F6C99` |
| 默认颜色 | `#5E9FD6` 不变 | `#0E9F6E` 不变 |

### 手机纸页发黑的根因与修法
`viewport` 与 `color-scheme` 已按 12-01 方案配好（`width=device-width, initial-scale=1`、`ThemeProvider` 同步 `root.style.colorScheme`），故问题不在 meta。真正隐患是 `folder-float.css` 全靠 `color-mix()` 派生：部分移动 WebView 不支持时，自定义属性仍「有效」但展开到 `background` / `linear-gradient` / `box-shadow` 时整条声明失效 → 透出深色底，看起来像白纸变黑。修法：白纸用不依赖变量的显式 `#FFFFFF` 并声明 `color-scheme: light`；在使用处写双声明（前一条纯色、后一条派生），老 WebView 自动落到纯主色。

### 验证
- `tsc --noEmit`：通过（exit 0）；
- `NEXT_DIST_DIR=.next-1213b next build`：`BUILD_EXIT=0`，`tsconfig.json` 已还原；
- `verify-20261213b.mjs`：**38/38**（A 组纸张 9 项、B 组白纸修复 5 项、C 组 logo 5 项、D 组配色 5 项、E 组移动端 5 项、F 组留档回归 2 项、G 组 HTTP 7/7）；期间 1 次 FAIL 为断言误报（源码 CRLF 行尾导致 `\n` 匹配失败），已修正断言后全绿；
- 额外核对构建产物 CSS：`max-width:640px`、`pb-grid-pad`、`overflow-x:clip`、`translateY(-100%)`/`translateY(-20%)`、`height:20%`、`z-index:4`、`color-scheme:light` 全部已编译，旧 `rotate(-2deg)` / `translate(3px,-30px)` 残留 0。

### 回滚方法
`Pinbranch_Backups/backup/20261213-1400/pre-change/` 下 5 个文件逐字节副本，按需覆盖还原；`修改日志.txt` 记录哈希。

### 待确认
累积合并清单需重新生成（12-13(a) 的 `merge-manifest.json` 不含本轮 5 个文件的最终状态）。**源项目未动、未合并、未提交、未 push**，等用户明确确认后再处理。

---

## 2026-12-13(c) 按参考站 SVG 结构适配文件夹卡片

### 背景
前两轮用自造的四层 DOM 硬套参考站效果，方向做反（把纸压扁 + 前板 `rotateX` 向后翻开，出现白色梯形斜开口）。本轮以用户给出的 SVG 原文与参考站 `createFolderCard` 为准，先分析项目现状再适配。

### 目录结构 / 入口 / 配置 / 引用关系（分析结论）
- 入口链：`src/app/page.tsx` → `src/components/bookmark/BookmarkGrid.tsx`（唯一使用点 ~743 行）→ `FolderFloat.tsx` → `folder-float.css`；组件内相对 import，路径无需调整。
- 配色链：`src/app/layout.tsx` 首帧注入 `--ff-color-light` / `--ff-color-dark`（`resolveFolderColors()` ← `src/lib/folder-colors.ts` ← `getSiteConfig()` ← `SiteSetting`）；后台 `/admin/settings/basic` 保存，`/api/settings` 白名单来自 `defaultSettings.ts`。
- 配置核查：`next.config.js`（`distDir: process.env.NEXT_DIST_DIR || '.next'`）、`postcss.config.mjs`（仅 tailwindcss）、`tailwind.config.ts`（content 覆盖 `src/components/**`）、`vercel.json` → `scripts/vercel-build.sh`（generate / format / next build，不跑迁移）——**均无需改动**，SVG 内联渲染与纯 CSS hover 不经过图片/资源管线。

### 改动点
| 文件 | 改动 |
|---|---|
| `src/components/bookmark/FolderFloat.tsx` | 四层 DOM → 用户给定 5-rect SVG 原文（`viewBox 0 0 100 80`，所有 x/y/width/height 未改）；标题移到 SVG 下方 `.ff-caption`；保留 `isSafeHref` 白名单、`<a>`/`<div>` 动态标签、`style` / `--ff-w`、`folder-float--sm` 类名与 `folder-card` 挂载 |
| `src/components/bookmark/folder-float.css` | 换为参考站原样动画：`.folder-card:hover` 上移 5px、`.paper-1 {y:12}` / `.paper-2 {y:22}`、`.folder__front {skewY(0deg) scaleY(0.6)}`（`.right` 变体 `y:0`）、`transition: all .3s ease-in-out`；`--folderColor` 映射 `--ff-color-light/dark` 保持后台色板生效；后板双声明纯色回退、纸张显式字面色（防手机变黑）、`prefers-reduced-motion`、`.folder__svg` 宽 100% + `height:auto` 等比缩放；sm 只调标题字号不覆盖动画 |
| `src/components/bookmark/BookmarkGrid.tsx` | `style` 只传 `--ff-w: min(132px, 100%)`（移除 `--ff-h`）；骨架屏 `h-[112px]` → `h-[136px]`；注释更新。网格 `gap-5`、目录树、`auto-fill`、点击导航不变 |

**未改**：`layout.tsx` 注入变量名与取值、`folder-colors.ts` 色板、后台设置页、`/api/*`、数据库结构、所有构建/部署配置。**零数据库结构变更、零新增 API、零新增请求**。

### 验证
- `npx tsc --noEmit`：exit 0
- `NEXT_DIST_DIR=.next-1213c next build`：`BUILD_EXIT=0`，`tsconfig.json` 已还原
- `verify-20261213c.mjs`：**43/43**（静态 36 + HTTP 7/7：`/`、`/login`、`/api/folders/all`、`/api/settings?group=feature`、`/api/favicon`、首帧色板变量）
- **构建产物 CSS 复核**（关键）：`y:12`、`y:22`、`y:10`、`height:80`、`scaleY(.6)`、`skewY(0deg)`、`translateY(-5px)`、`rx/ry:10`、`--folderColor`、`fill:var(--folderColor)`、`prefers-reduced-motion` 均已编译进 CSS；`rotateX`、`ff-paper--1`、`ff-folder` 残留 0 —— 排除「PostCSS 吞掉 SVG geometry 属性导致动画失效」的假修复
- 期间 1 次静态 FAIL 为断言误报（`vercel-build.sh` 注释里出现 "migrate deploy"），修正断言后全绿

### 回滚
`Pinbranch_Backups/backup/20261213-1435/pre-change/` 下 6 个文件的逐字节副本 + `修改日志.txt`（含 SHA-256），按需覆盖还原。

### 待确认
累积合并清单在 `Pinbranch_Backups/backup/20261213-1400/merge-manifest.json` 基础上叠加本轮 3 个文件；`merge-20261210.mjs` 为旧清单，不可直接运行。**源项目未动、未合并、未提交、未 push**。

---

## 2026-12-13(d) 主题切换「先拉伸再恢复」修复

### 背景 / 根因
用户反馈切换深浅色主题时页面或组件先被拉伸再恢复，要求保留颜色渐变过渡、去掉尺寸变化与布局抖动。用 CDP 对 3000 端口预览做 48 帧逐帧采样（`.sketch-card` 的 `getBoundingClientRect()` + 祖先链 `transform` + 根元素 class），定位到：

- 旧 `html.theme-switching *` 规则含 `animation: none !important`，把 `.pb-view` 的 `pb-view-enter`（180ms，`opacity 0→1` + `translateY(6px)`，`fill-mode: both` 保持终态）一并取消；
- 抑制类由 rAF×2 移除，实测**只存在 1 帧**（≈16ms），移除后该 animation 被重新应用并**从头重播**（帧 4 起 `matrix(1,0,0,1,0,6)` → 帧 15 回到 0），整页内容先淡入 / 位移再恢复；
- 帧 4–13 卡片宽度由 272.33 → 267.33（差 5px），来自 `flex-1 overflow-y-auto` 容器在内容位移期间滚动条出现 / 消失的横向抖动；`y` 波动 6px 完全对应 `translateY(6px)`；首尾均恢复原值 —— 即「先拉伸再恢复」。
- 另：旧 `transition: none` 让颜色瞬切（无渐变），`dark` 类与 `colorScheme` 放在 `useEffect`（paint 后）执行，可能落在抑制窗口之外而让元素改用自身 `transition-all duration-500`。

### 改动点（3 文件，均在副本）
| 文件 | 改动 |
|---|---|
| `src/app/globals.css` | `theme-switching` 窗口去掉 `animation:none` 与 `transition:none`；改为 `transition-property` 用 `!important` 限定颜色类属性（color / background-color / border-color / fill / stroke / box-shadow / outline-color / text-decoration-color），统一 `180ms ease-out`、`delay 0`；几何 / transform 属性一概不过渡 |
| `src/components/providers/ThemeProvider.tsx` | `dark` 类、`colorScheme`、localStorage 由 `useEffect` 改为 `toggleTheme` 内同步落地；移除时机 rAF×2 → `setTimeout(..., 200)`，覆盖完整 180ms 渐变；保留 `toggleSeqRef` 防连点；`useEffect` 原逻辑保留（幂等，负责 mount 首次同步） |
| `src/components/bookmark/folder-float.css` | 4 处 `transition: all` 收窄为显式属性列表：前板 `fill` + `y/height/rx/ry/transform`、纸张 `y/transform`、整卡 `transform`；12-13(c) hover 打开动效与 `prefers-reduced-motion` 不变 |

**未改**：主题变量取值、色板、后台设置、API、数据库结构、构建/部署配置、页面切换逻辑。零数据库结构变更、零新增 API、零新增请求。

### 验证
- `npx tsc --noEmit`：exit 0
- `NEXT_DIST_DIR=.next-1213d next build`：BUILD_EXIT=0，`tsconfig.json` 已还原
- `verify-20261213d.mjs`：**33/33**（A 源码静态 14 + B 构建产物 CSS 7 + C HTTP 7 + D CDP 运行时 5）
- **CDP 逐帧复核**：修复后 48 帧内卡片 `x/y/w/h` 恒为 `288/598.75/272.33/136.25`（波动 0），`.pb-view` transform 恒为 `matrix(1, 0, 0, 1, 0, 0)` 无重播；`theme-switching` 窗口覆盖帧 3–8；背景色出现 ≥3 个中间色，确认颜色渐变生效而非瞬切
- **构建产物 CSS 复核**：`transition-property:color,background-color`、`transition-duration:.18s`、`y:12` / `y:22` / `scaleY(.6)` / `translateY(-5px)` 均已编译；`transition:all`、`animation:none!important` 残留 0

### 回滚
`Pinbranch_Backups/backup/20261213-1450/pre-change/` 下 3 个文件逐字节副本 + `修改日志.txt`（含 SHA-256），按需覆盖还原。

### 待确认
累积差异仍为 25 修改 / 3 新增 / 2 删除（本轮 3 个文件均在既有清单内）；合并清单以 `backup/20261213-1435/merge-manifest.json` 为准。**源项目未动、未合并、未提交、未 push**，等用户明确确认后再处理。

---

## 2026-12-13(e) 切换深浅色时文字闪烁修复

### 背景 / 根因
用户澄清上一条的「切换字体」为输入错误，实际是**切换深浅色模式时页面文字闪烁一下**。CDP 逐帧采样标题文字色、卡片底色、字体族、字重、opacity 与对比度，定位到 12-13(d) 引入：

- `color` 与 `background-color` 同在 180ms 颜色渐变列表中，文字色由深→浅、底色由浅→深（或反向）**反向线性插值**，中间帧必然撞色：帧 5 标题 `rgb(138,139,141)` / 卡片底 `rgb(130,130,133)`，对比度 **1.12**；首帧 15.29、末帧 13.81 —— 文字在切换中点几乎消失再出现，即「字体闪一下」。
- `title.font` 唯一值始终为 `ui-sans-serif, system-ui, sans-serif, ...`，`font-weight` 恒 600，`opacity` 恒 1 → **排除字体族/字重/抗锯齿重绘**，纯粹是颜色插值撞色。

### 改动点（最小范围：1 文件 1 处）
| 文件 | 改动 |
|---|---|
| `src/app/globals.css` | `theme-switching` 的 `transition-property` 列表移除 `color`、`background-color`（两者同帧瞬切，无中间态）；保留 `border-color` / `fill` / `stroke` / `box-shadow` / `outline-color` / `text-decoration-color` 的 180ms 渐变；注释补充 12-13(e) 说明 |

**未改**：`ThemeProvider.tsx`（同步落地 dark 类 / 200ms 窗口 / 防连点）、`folder-float.css`、字体列表、选中状态、hover 等其它样式交互、主题变量取值、色板、API、数据库结构、构建/部署配置。零数据库结构变更、零新增 API、零新增请求。

### 验证
- `npx tsc --noEmit`：exit 0
- `NEXT_DIST_DIR=.next-1213e next build`：BUILD_EXIT=0，`tsconfig.json` 已还原
- `verify-20261213e.mjs`：**30/30**（源码静态 9 + 构建产物 CSS 6 + HTTP 7 + CDP 运行时 8）
- **CDP 逐帧复核**：修复后标题文字色仅 `rgb(232,232,227)` → `rgb(30,32,41)` 两个值（同帧瞬切）、卡片底色与 body 底色各仅 2 个值；全程对比度 **13.81 ~ 15.29**（原最低 1.12 → 现最低 13.81，远超 4.5 门槛）；装饰色（边框 / SVG fill）仍有 ≥3 个中间色，确认「颜色渐变过渡」未丢失；卡片 `x/y/w/h` 波动 0、`.pb-view` 未重播
- 回归：`verify-20261213d.mjs` **34/34**（A3 断言更新为装饰色列表 + 新增 A3b 文字/底色不在列表；D4 改为同帧瞬切断言）、`verify-20261213c.mjs` **43/43**

### 回滚
`Pinbranch_Backups/backup/20261213-1500/pre-change/src/app/globals.css` 逐字节副本 + `修改日志.txt`（含 SHA-256），按需覆盖还原。

### 待确认
累积差异仍为 25 修改 / 3 新增 / 2 删除（本轮仅 `globals.css`，在既有 modified 列表内）；合并清单以 `backup/20261213-1435/merge-manifest.json` 为准。**源项目未动、未合并、未提交、未 push**，等用户明确确认后再处理。

---

## 2026-12-13(f) 手机端页面横向挤出修复

### 背景 / 根因
375px 手机浏览器下页面「完全挤出去了，而且无法缩小」。CDP 设 `width=375, mobile=true` 逐元素实测：

| 项 | 修复前 | 修复后 |
|---|---|---|
| `body.scrollWidth` | **496**（视口 375） | 375 |
| 内容区 `div.flex.flex-1.flex-col` | 496.4px（`min-width:auto`） | 375px |
| header 宽度 / 三列轨道 | 496.4px / 224-0-224 | 375px / 163.5-0-163.5 |
| 右越界元素数 | 179 | 0 |
| 文件夹网格 | 3 列（第三列 right=475.6 被裁） | 2 列（161.5px × 2） |

链路：`page.tsx` 内容区作为 flex 子项默认 `min-width:auto`，其 min-content 由搜索栏 / header 决定；`header.tsx` 的 `grid-cols-[1fr_auto_1fr]` 中 `1fr` = `minmax(auto,1fr)`，轨道同样被 min-content 撑宽。两者叠加把内容区撑到 496.4px，`body { overflow-x: clip }` 把超出部分直接裁掉且不生成滚动容器 → 既看不到完整内容，也无法横向滚动/缩放找回。`meta viewport` 为 `width=device-width, initial-scale=1`（无 `maximum-scale` / `user-scalable=no`），**不是缩放被禁用**。

### 改动点（2 代码文件 + 1 处注释订正）
| 文件 | 改动 |
|---|---|
| `src/app/page.tsx` | 首页视图与合集浏览视图两处内容区 `div` 加 `min-w-0`（切断 flex 子项 min-content 撑宽链）；补一处说明注释 |
| `src/components/website/header.tsx` | `grid-cols-[1fr_auto_1fr]` → `grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]`，允许轨道收缩；桌面宽度充足时与 `1fr` 等价 |
| `src/app/globals.css` | 仅订正 12-13(b) 注释（明确 `clip` 只裁溢出、不消除溢出），CSS 规则一字未动 |

**未改**：viewport meta、按钮文字与功能、搜索栏结构、`BookmarkGrid` 的 `auto-fill` / `min(140px,100%)` 网格、色板、主题切换规则、API、数据库结构、构建/部署配置。零新增请求、零数据库变更。

### 验证
- `npx tsc --noEmit`：exit 0；`NEXT_DIST_DIR=.next-1213f next build`：BUILD_EXIT=0，`tsconfig.json` 已还原
- `verify-20261213f.mjs`：**35/35**（源码静态 9 + 构建产物 CSS 5 + HTTP 8 + CDP 运行时 13），含构建产物 CSS 复核 `grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)` 与 `.min-w-0{min-width:0}` 已编译
- `verify-mobile-login.mjs`：真实登录态（`/api/auth/callback/credentials` 登录 admin）375px 下 `doc/body.scrollWidth` 均 375、越界元素 0，顶部 Toggle Sidebar / 新建书签 / 批量添加 / 设置 / 主题按钮全部在视口内
- CDP 1280px 桌面回归：header 宽 > 900、网格 ≥5 列、零异常溢出，按钮位置与修复前逐项一致
- 回归：`verify-20261213e.mjs` **30/30**、`verify-20261213d.mjs` **34/34**、`verify-20261213c.mjs` **43/43**
- 主题切换后复测：仍零溢出

### 回滚
`Pinbranch_Backups/backup/20261213-1515/pre-change/` 下 3 个文件逐字节副本 + `修改日志.txt`（前后 SHA-256），按需覆盖还原。

### 待确认
累积差异仍为 25 修改 / 3 新增 / 2 删除（本轮 3 个文件均在既有 modified 列表内）；合并清单以 `backup/20261213-1435/merge-manifest.json` 为准，以当前副本内容为准。**源项目未动、未合并、未提交、未 push**，等用户明确确认后再处理。
