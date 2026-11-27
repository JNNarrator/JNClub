# 剪贴板网页端并入 JNClub 实施规划（v2 · 已定方案）

> 目标：把现在单独部署在 `https://jiangnan.88933.vip/clipboard/` 的 jn-clipboard 网页端（React PWA），
> 变成 JNClub 左侧导航**最后一项**的标签页，静态产物**收进 `/jnclub/`**，构建与发布并入 JNClub 现有流水线，
> 服务端不再有独立的剪贴板部署。
>
> 日期：2026-11-27　状态：已定，可开工　影响仓库：`JNClub/`、`server-ops/`、`jn-clipboard/`
>
> **v2 相对 v1 的四处改动（按你的决定）**：路径收进 `/jnclub/`、导航放末尾、做视觉统一（含主题桥）、
> 网页端源码搬进 JNClub 仓库。改完之后两个新代价必须认：**外层 SW 必须加导航 deny 名单**（否则上线后偶发白屏），
> 以及**源码双写**（用生成脚本 + 漂移检查兜住）。

---

## 一、定稿决策

| # | 决策 | 选择 | 关键理由 |
| --- | --- | --- | --- |
| 1 | 集成形态 | **iframe 内嵌** | React 19 应用（`src/` 238 文件 / 2.1M）重写成 Vue 不现实；同源 iframe 白拿 `jn-token`、IndexedDB |
| 2 | 路由 | `/clipboard`（URL `/jnclub/clipboard`），页面**套 `MainLayout`** | 左侧栏常驻且高亮；`/music` 是**无壳**全屏页，不能照抄 |
| 3 | 静态挂载 | **`/jnclub/clipboard-app/`**（产物进 `jnclub-web/dist/clipboard-app/`） | 收进 `/jnclub/` 后**nginx 零改动**（现有 alias 直接覆盖）；目录名避开 SPA 路由 `/jnclub/clipboard`，否则刷新该 URL 会被 301 到裸应用 |
| 4 | 导航位置 | `DEFAULT_ORDER` **末尾**（`extension` 之后） | 老用户 `nav.order` 缺项时 `completeOrder()` 会直接追加到末尾，无需迁移 |
| 5 | 视觉 | **做统一**：隐藏其窗口级 chrome + 主题/token 桥 | 见 §五；只注入 8~9 个 token，不整体替换 |
| 6 | 源码归属 | **搬进 `JNClub/clipboard-frontend/`** | 你的决定；代价是双写，用 `scripts/sync-clipboard-frontend.mjs` 生成 + `--check` 守卫（§四.1） |
| 7 | 内层 SW | **JNClub 构建里不注册** | 双层 SW 嵌套 + 已有「缓存 API 导致游标卡死」前科；离线交给外壳 |
| 8 | 发布 | 并入 `auto-deploy` 的 `jnclub` 项目 | 一次 push 跑完 jar + jnclub-web + 剪贴板 PWA；单一产物目录 |

---

## 二、现状核实（代码里查过的证据）

### 2.1 JNClub 侧（`jnclub-web`）

| 事实 | 位置 |
| --- | --- |
| 导航注册表：`NavKey` + `NAV_META` + `DEFAULT_ORDER` | `jnclub-web/src/shared/layout/navConfig.ts:10-31` |
| `kind:'module'` 走 module-change；`kind:'route'` 走 `router.push(target)` | `navConfig.ts:14-17`、`SideNav.vue:109-116` |
| 路由项高亮 = `route.name === key`，**路由 name 必须等于 nav key** | `SideNav.vue:118-122` |
| 老用户 `nav.order` 缺项由 `completeOrder()` 按锚点补插；放末尾 = 直接追加 | `navConfig.ts:33-58` |
| 移动端只渲染 `MOBILE_KEYS`，其余自动进底部「更多」抽屉 | `navConfig.ts:29`、`MobileTabBar.vue:42-55` |
| 侧栏副标题按 `route.name` 硬编码分支 | `SideNav.vue:47-58` |
| 路由表 + `TITLE_BY_NAME` | `shared/router/index.ts` |
| iframe 先例（`?theme=` 首帧 + `postMessage jn:theme`） | `shared/views/Music.vue:18-70` |
| 带壳路由页写法（`MainLayout` + `JPageShell` + `active-module` 占位） | `modules/devtools/views/DevtoolsLayout.vue:269-282` |
| 内容区无左右 padding，可全出血；移动端留 TabBar 高度 | `shared/layout/MainLayout.vue:97-113` |
| 粒子背景按路由名排除 | `shared/components/ParticlesBackground.vue:24` |
| **自有 SW：`navigateFallback: '/jnclub/index.html'`，denylist 只有 `/jnclub/sso/`、`/jnclub/api/`** | `jnclub-web/vite.config.ts:70-74` |
| dev 代理只有 `/api` `/sso` `/jnclub/api` `/jnclub/sso` | `jnclub-web/vite.config.ts:115-138` |

### 2.2 剪贴板网页端（`tiez-clipboard-fork`）

| 事实 | 位置 |
| --- | --- |
| 一份源码两个产物：`build`（桌面 UI）/ `build:pwa`（base `/clipboard/`） | `package.json`、`vite.config.ts:13-63` |
| Web 目标靠别名把 8 个 tauri 模块换成 `src/web/shims/*` | `vite.config.ts:17-26` |
| **构建时读 Rust**：默认设置从 `src-tauri/src/database.rs` 正则提取 | `vite.config.ts:35-53` |
| 资源全走相对 base：`${BASE_URL}sw.js`、manifest `start_url/scope = ./` | `src/web/pwa.ts:13`、`public/manifest.webmanifest` |
| 同步 API 默认 `${origin}/jnclub` + `/api/clipboard/*`，头 `jn-token` 取 localStorage | `src/web/sync/panel.tsx:23-29`、`src/web/sync/api.ts:66-118` |
| 主题是 class 制：`theme-{mica|macos|acrylic}` + `light-mode/dark-mode`，token 为 `--accent-color` `--bg-window` `--text-*` `--font-main` `--shell-radius` | `src/shared/config/themes.ts:29-48,132-142`、`src/styles/themes/macos.css:3-45` |
| 自己的窗口级 chrome 在 `AppHeader`（品牌、主题、置顶窗口、检查更新、同步按钮） | `src/features/app/components/AppHeader.tsx`、`App.tsx:1170-1209` |
| SW 是运行时缓存同源 GET（API 已排除），导航 network-first | `public/sw.js:31-60` |
| 体量：`src/` 2.1M / 238 文件；`dist/pwa` 1.3M | 实测 |

### 2.3 部署链路（`server-ops`）

| 事实 | 位置 |
| --- | --- |
| `PROJECTS=(sso jnclub)`；`jnclub` 一次构建 jar + `jnclub-web` + `music-frontend` | `auto-deploy/config.conf:79-133` |
| 音乐并入范式：源码入单仓、产物 rsync 到独立目录、nginx 静态托管 | `config.conf:85,99-104`、`AUTO-DEPLOY.md:61-63` |
| nginx 同一 server 块：`/api/`、`/jnclub/api/`、`/jnclub/sso/`、`/jnclub`（alias → `jnclub-web/dist`） | `server-ops/AGENTS.md:327-350` |
| **仓库里没有 `/clipboard/` 的 nginx 规则与部署条目** | 全仓 grep 无命中 → 现网是手工维护，需先取证（§四.0） |

---

## 三、目标架构

```
浏览器（同源 jiangnan.88933.vip）
│
├── /jnclub/                          jnclub-web SPA（nginx alias → JNClub/jnclub-web/dist/）
│     ├── 路由 /clipboard  →  ClipboardLayout.vue（MainLayout：左侧标签页常驻、末尾一项）
│     │                         └── <iframe src="/jnclub/clipboard-app/?embed=1&theme=dark">
│     └── /jnclub/clipboard-app/      剪贴板 PWA 静态产物（同一 alias 目录下，nginx 零改动）
│
├── /jnclub/api/clipboard/*   → 19005 /api/clipboard/*（pull / push / state / blob）
├── /jnclub/sso/*             → 19005 /sso/*（登录回跳）
└── /clipboard/*              301 → /jnclub/clipboard-app/*（过渡期，旧链接/旧 PWA 不死）

发布（一次）：
  git push JNClub → auto-deploy(jnclub)
    mvn(jar) → jnclub-web build → clipboard-frontend build:pwa → 拷入 dist/clipboard-app
    → rsync 整个 dist → systemctl restart jnclub → 健康检查（含 /jnclub/clipboard-app/）
```

**为什么挂 `clipboard-app` 而不是 `clipboard`**：路由 `/clipboard` 的 URL 是 `/jnclub/clipboard`。
若静态目录也叫 `/jnclub/clipboard/`，用户在 `/jnclub/clipboard` 刷新时，nginx 的 `try_files $uri/` 会命中目录并 301 到
`/jnclub/clipboard/`——直接落在**没有外壳的裸剪贴板**上。目录名错开一位即可根治，不用加 nginx 规则。

---

## 四、实施清单

### 4.0 前置取证（0.5h，先做）

1. `nginx -T | grep -n -A6 "clipboard"` → 现网 `location /clipboard/` 与 alias 目标目录。
2. 产物谁在写：手工 rsync / 独立脚本 / 独立部署条目？（要删的是它）
3. 全局 `X-Frame-Options` / CSP `frame-ancestors`：若为 `DENY`/`'none'`，同源 iframe 也会被拦，先放开 `'self'`。
4. 记录 `curl -I /clipboard/` 基线，切换后逐条对比。

### 4.1 源码搬进 JNClub 仓库（`JNClub/clipboard-frontend/`）

**目录内容（白名单，实测体积）**

| 项 | 说明 |
| --- | --- |
| `src/`（238 文件，2.1M） | 全量；Web 目标依赖 `src/web/shims/*` 与共享 UI，不能只挑一部分 |
| `public/`（64K） | 图标、`manifest.webmanifest`、`sw.js` |
| `index.html`、`vite.config.ts`、`tsconfig.json`、`tsconfig.node.json` | 构建必需 |
| `package.json` + `package-lock.json` | 服务器 `npm ci` 必需 |
| **`src/web/default-settings.json`（新增）** | 见下，用来**切断对 Rust 源码的构建期依赖** |
| `README.md`（新增） | 声明「本目录由脚本生成，勿手改」，附同步命令 |

**必须同时做的一处解耦**：`vite.config.ts:35-53` 现在构建时读 `./src-tauri/src/database.rs` 提取默认设置。
不改的话，搬到 Vue 仓库后要么被迫带上一个 Rust 文件（困惑且易被"清理"掉），要么构建直接失败。做法：

1. 在 fork 里加 `scripts/gen-default-settings.mjs`，解析 `database.rs` → 写 `src/web/default-settings.json`（一次性生成，入库）。
2. `vite.config.ts` 改为：优先读 `src/web/default-settings.json`，读不到再回退解析 Rust（fork 保持兼容）。
3. JNClub 副本只带 JSON，**不带任何 Rust 文件**。

**同步脚本** `JNClub/scripts/sync-clipboard-frontend.mjs`（决策 6 的止血措施）：

- 从 `../jn-clipboard/tiez-clipboard-fork` 按白名单 rsync 到 `clipboard-frontend/`，顺带刷新 `default-settings.json`。
- 写 `clipboard-frontend/SYNCED_FROM`（上游 commit hash + 日期 + 脚本版本）。
- `--check` 模式：只比对不写，落后就非零退出（可挂 CI / pre-push）。

**构建脚本**：`clipboard-frontend/package.json` 加
`"build:jnclub": "tsc && VITE_TARGET=web VITE_BASE_PATH=/jnclub/clipboard-app/ vite build"`，产物仍是 `dist/pwa`。

### 4.2 前端接入（`jnclub-web`，7 处）

| # | 文件 | 改动 |
| --- | --- | --- |
| 1 | `src/shared/layout/navConfig.ts` | `NavKey` 加 `'clipboard'`；`NAV_META` 加 `{ icon: ClipboardList, label: '剪贴板', kind: 'route', target: '/clipboard' }`；`DEFAULT_ORDER` **末尾追加** |
| 2 | `src/shared/router/index.ts` | 加 `{ path: '/clipboard', name: 'clipboard', component: () => import('@/modules/clipboard/views/ClipboardLayout.vue') }`；`TITLE_BY_NAME.clipboard = '剪贴板 - JNClub'` |
| 3 | **新增** `src/modules/clipboard/views/ClipboardLayout.vue` | `MainLayout` + 全出血 iframe + token 桥（§五） |
| 4 | `src/shared/layout/SideNav.vue` | `moduleLabel` 加 `if (n === 'clipboard') return '剪贴板'` |
| 5 | `src/shared/components/ParticlesBackground.vue` | `EXCLUDED_ROUTES` 加 `'clipboard'` |
| 6 | `src/shared/shortcuts/index.ts` + `composables/useAppShortcuts.ts` | `module.clipboard` = `⌘6` → `router.push('/clipboard')` |
| 7 | `vite.config.ts` | **PWA 配置加 deny 名单**（见 §4.3，这条是硬性）+ dev 代理 `'/jnclub/clipboard-app': { target: 'http://localhost:4174', changeOrigin: true, rewrite: p => p.replace(/^\\/jnclub/, '') }` |

### 4.3 硬性改动：外层 SW 必须放行 iframe 导航（**不做必白屏**）

`jnclub-web/vite.config.ts:74`：

```ts
navigateFallbackDenylist: [
  /^\/jnclub\/sso\//,
  /^\/jnclub\/api\//,
  // 剪贴板网页端在 iframe 里，不能让它被 SPA 兜底成 JNClub 的 index.html
  /^\/jnclub\/clipboard-app\//,
],
// 防御性：万一哪天产物先拷进 dist 再跑 vite build，别把 1.3M 打进 JNClub 的预缓存
globIgnores: ['clipboard-app/**'],
```

不做的后果：SW 已激活的浏览器里，iframe 请求 `/jnclub/clipboard-app/` 会命中 `navigateFallback`，
拿回一份 JNClub 的 `index.html` → iframe 里套壳、白屏、或无限递归。**且只在装了 SW 的浏览器复现**，极易漏测。

### 4.4 剪贴板端的 embed 契约（4 处，属 §五 的载体）

| # | 文件 | 改动 |
| --- | --- | --- |
| 1 | 新增 `src/web/embed.ts` | 解析 `?embed=1&theme=light|dark`；给 `<html>` 加 `embed-mode`；导出 `isEmbedded()` |
| 2 | `src/main.tsx:69-76` | `if (__WEB_TARGET__ && !isEmbedded())` 才注册 SW（决策 7）；embed 模式顺带跳过 manifest 相关 install 提示 |
| 3 | `src/features/app/components/AppHeader.tsx` + 样式 | embed 模式隐藏窗口级控件：品牌标题、主题切换、置顶窗口、检查更新、安装/独立运行入口；**保留搜索、筛选、同步按钮** |
| 4 | 新增 `src/web/theme-bridge.ts` | 见 §五.2：首帧读 `theme` 参数定明暗；`message` 收 `jn:theme` 后写 token |

### 4.5 nginx（只加一段过渡 301，其余零改动）

```nginx
# 旧入口过渡：已安装的 PWA / 旧书签 / README 链接
location /clipboard/ {
    return 301 /jnclub/clipboard-app/;
}

# 其余不用动：/jnclub 的 alias 已经把 dist/clipboard-app 一起托管了。
# 但要确认没有给 /jnclub/ 加 X-Frame-Options: DENY（同源嵌入需要 SAMEORIGIN 或不设）。
```

缓存策略**沿用** `/jnclub` 现状即可；若后续发现 `index.html` 被浏览器启发式缓存导致发版不生效，
再按「`assets/` 长缓存 + 入口 no-cache」拆（注意 `alias` 的 location 里不要嵌 regex location，会丢 alias）。

### 4.6 发布链路（`server-ops/auto-deploy/config.conf`）

关键点：**vite build 会清空 dist**，所以剪贴板产物必须在 `npm run build` **之后**拷进 `dist/clipboard-app`，
再由现有那一条 `rsync -a --delete` 一次带走——产物目录仍是"一个 dist"，不新增 nginx 目录、不新增部署目标。

```bash
CLIPBOARD_SRC="$JNCLUB_SRC/clipboard-frontend"

# build_jnclub()，jnclub-web 构建之后、rsync 之前：
echo "    [jnclub] 构建剪贴板网页端 (npm ci + build:jnclub)..."
( cd "$CLIPBOARD_SRC" && timeout -k 30 "${NPM_CI_TIMEOUT:-900}" npm ci --no-audit --no-fund >/dev/null \
    && timeout -k 30 "${NPM_BUILD_TIMEOUT:-900}" npm run build:jnclub >/dev/null ) || return 1

echo "    [jnclub] 并入 dist/clipboard-app..."
rm -rf "$src/jnclub-web/dist/clipboard-app" \
  && cp -a "$CLIPBOARD_SRC/dist/pwa" "$src/jnclub-web/dist/clipboard-app" || return 1
```

`health_jnclub()` 加三条：
- `curl :80/jnclub/` 200（已有）
- `curl :80/jnclub/clipboard-app/` 200
- `curl :80/jnclub/clipboard-app/` 的 HTML 里能 grep 到 `/jnclub/clipboard-app/assets/`（证明 base 打对了，防"拷错目录"这类静默故障）

**删掉旧的单独部署**：独立脚本 / 独立条目 / 手工 rsync 习惯一并清理，并在 `AUTO-DEPLOY.md` 写「剪贴板并入说明」
（照音乐那段格式：并入了什么、产物去哪、哪个端口/路径废弃了）。

### 4.7 文档

- `JNClub/docs/DEPLOYMENT.md`：组件表加「剪贴板网页端（静态，/jnclub/clipboard-app/）」。
- `server-ops/AUTO-DEPLOY.md`：项目表补构建产物与健康检查 + 并入说明。
- `jn-clipboard/README*.md`：网页端入口改成「JNClub 左侧『剪贴板』标签」，旧 URL 标注 301。

---

## 五、视觉统一（决策 5 的具体做法）

原则：**只换"皮"，不碰它的功能布局**。剪贴板自己是 class 制主题（`theme-macos|mica|acrylic` + `light-mode/dark-mode`），
token 集中在 `--accent-color`、`--bg-window`、`--text-primary/secondary/muted`、`--line-soft/strong`、`--font-main`、`--shell-radius`
（`src/styles/themes/macos.css:3-45`）。所以桥就是"把主站的几个 token 递过去"，不是重做主题。

### 5.1 隐藏它自己的窗口级 chrome

`embed-mode` 下用 CSS 干掉 `AppHeader` 里这几块：品牌标题、主题切换、置顶窗口、检查更新、安装入口。
保留：搜索框、类型/标签筛选、排序、手动同步（`onSyncPush`/`onSyncPull`）——这些是标签页里的日常操作。

### 5.2 token 桥（双向各一次，别搞成协议大工程）

- **首帧**：iframe `src="/jnclub/clipboard-app/?embed=1&theme=dark"` → 剪贴板在 render 前给 `<html>` 加 `dark-mode`
  （等价 `theme-macos`+`dark-mode`），避免先亮后暗的闪屏。
- **之后**：`ClipboardLayout` 用 `MutationObserver` 盯 `<html data-theme>`，变化就 `postMessage({type:'jn:theme', mode, tokens})`
  给 iframe（`targetOrigin` 用 `window.location.origin`，别用 `'*'`）。剪贴板侧校验 `event.origin === location.origin` 后
  `document.documentElement.style.setProperty('--accent-color', tokens.accent)` 等 8~9 个键。
- **取 token**：`getComputedStyle(document.documentElement).getPropertyValue('--brand')` 之类，别硬编码色值
  （主站有 126 个设计 token，改色时这边自动跟）。
-  注意：剪贴板仓库有 `src/styles/contrast.test.ts` 对比度测试。桥是运行时注入、不参与该测试，但注入的 accent
  可能让它自己某些文字对比度下降——**取值前用主站的 `--brand` 而不是随手挑色**，并在验收里过一遍明暗两态。

### 5.3 边界（明确不做）

- 不重做它的列表/详情布局，不改它的圆角体系与动效节奏（工作量会失控）。
- 不在 iframe 内做 JNClub 的玻璃背景透传（它的窗口有自己的 backdrop，透传会打架）。

---

## 六、验收清单

| 类别 | 检查项 | 判据 |
| --- | --- | --- |
| 入口 | 侧栏**末尾**出现「剪贴板」，进入 `/jnclub/clipboard`，侧栏保持且高亮 | 手动 |
| 老用户 | 存过 `nav.order` 的老账号自动多出该项（追加到末尾） | 老账号登录 |
| 刷新 | 在 `/jnclub/clipboard` **硬刷新**仍落在外壳里（不被 301 到裸应用） | F5 三次 |
| SW | 装过 SW 的浏览器里 iframe 正常加载，不出白屏/套娃；Console 无两 SW 抢控制 | 清缓存 & 已激活两种状态各测一次 |
| 视觉 | 明暗切换下与外壳色调/字体/圆角一致；无双重标题栏、无双重滚动条 | 1280/1440/1920 + 390 |
| 移动端 | 底部「更多」抽屉能进；iframe 高度不吃掉 TabBar | 390 宽 |
| 登录 | 外壳已登录时 iframe 内直接可同步，不弹二次登录 | `/jnclub/api/clipboard/sync/state` 200 |
| 数据 | 壳内与直接访问静态页看到同一份历史（同源 IndexedDB） | 双向写入 |
| base | `index.html` 里资源全部是 `/jnclub/clipboard-app/assets/...` | curl + grep |
| 旧链接 | `/clipboard/` 301 到新地址 | curl -I |
| 发版 | 一次 push 后产物更新且入口不缓存（新 hash 生效） | 改文案验证 |
| 回滚 | 健康检查失败能回滚 jar/dist 且站点可用 | 人为制造失败 |
| 下线 | 旧单独部署路径/脚本/条目已删 | grep + curl |

---

## 七、风险与对策（v2 新增项标 ★）

| # | 风险 | 影响 | 对策 |
| --- | --- | --- | --- |
| 1 ★ | 外层 SW 兜底劫持 iframe 导航 | 已装 SW 的浏览器偶发白屏/套娃，且难复现 | §4.3 的 `navigateFallbackDenylist` 必做；验收里专门测"SW 已激活"状态 |
| 2 ★ | 路由 `/jnclub/clipboard` 与静态目录同名 | 刷新被 301 到裸应用 | 目录命名 `clipboard-app`，从命名上错开 |
| 3 ★ | 双层 SW 嵌套 | 更新错位、双缓存 | 决策 7：embed 模式不注册内层 SW；离线交给外壳 |
| 4 ★ | 源码双写（决策 6 的代价） | JNClub 副本与 fork 漂移 | 生成脚本 + `SYNCED_FROM` + `--check` 守卫；README 声明"勿手改" |
| 5 ★ | 构建顺序陷阱 | vite build 清空 dist，剪贴板被删或被打进预缓存 | 产物在 build 之后拷入；`globIgnores` 兜底 |
| 6 ★ | 主题注入破坏它自己的对比度 | 视觉反而更差 | 只注入 8~9 个 token，取值来自主站 `--brand` 等，明暗两态各验一遍 |
| 7 | iframe 内剪贴板权限 | 「读剪贴板」部分浏览器需 Permissions Policy | `allow="clipboard-read; clipboard-write"`；失败降级为手动粘贴（它本来就有收录栏） |
| 8 | iframe 内 token 过期 | 同步 401，看着像坏了 | 监听 401 提示「登录已过期」；或进标签页时比对 token 变化后重载 iframe |
| 9 | 双端同开（旧 PWA + 壳内） | 重复同步请求 | 协议幂等 + rev 乐观锁，不丢数据；P2 加 visibility 暂停 |
| 10 | 1.3M 进 dist | dist 从 4.6M → ~5.9M | 不影响 `/jnclub/` 首屏：iframe 按需请求，资源走 hash；不参与外层预缓存 |

---

## 八、工作量

| 阶段 | 内容 | 估时 |
| --- | --- | --- |
| P0-1 | §4.0 取证 + §4.1 源码搬入（含 Rust 解耦、同步脚本） | 0.5 人日 |
| P0-2 | §4.2 前端接入（7 处）+ §4.3 SW deny 名单 | 0.5 人日 |
| P0-3 | §4.4 embed 契约（隐藏 chrome、不注册 SW） | 0.4 人日 |
| P0-4 | §5 token 桥 + 明暗两态调色 | 0.4 人日 |
| P0-5 | §4.5 301 过渡 + §4.6 构建/健康检查/回滚 + 删旧部署 | 0.5 人日 |
| P0-6 | §6 全量验收（含 SW 已激活场景、老账号、移动端、发版） | 0.5 人日 |
| | **合计** | **≈ 2.8 人日** |

---

## 九、开工顺序（建议）

1. §4.0 取证 → 直接把现网 nginx 规则贴到这份文档末尾（否则删旧部署无从下手）。
2. §4.1 源码搬入 + `build:jnclub` 能出产物（先不动 JNClub 前端）。
3. §4.2 + §4.3 接入 + SW deny（此时能点进去，但观感粗糙）。
4. §4.4 + §5 embed 与 token 桥（观感对齐）。
5. §4.6 并发布链路，用一次真实 push 验证；最后删旧部署、补文档。

---

## 十、已定（原「待确认」项）

1. 旧 `/clipboard/` **不保留 301**，直接下线（旧 PWA 安装随之失效，这是接受过的代价）。
2. 快捷键 `⌘6` **要**：`module.clipboard` 已进 `GLOBAL_SHORTCUTS` 并注册到 `useAppShortcuts`。

---

## 十一、实施记录（2026-11-27）

### 11.1 已落地

| 范围 | 改动 |
| --- | --- |
| JNClub 导航 | `navConfig.ts`：`NavKey` 加 `clipboard`、`NAV_META` 加「剪贴板」、`DEFAULT_ORDER` **末尾**追加；老数据由 `completeOrder()` 自动补位 |
| JNClub 路由 | `router/index.ts`：新增 `/clipboard`（name `clipboard`）+ 页面标题 |
| JNClub 页面 | 新增 `modules/clipboard/views/ClipboardLayout.vue`：`MainLayout` + 全出血 iframe + `?embed=1&theme=` + `postMessage` token 桥 |
| JNClub 细节 | `SideNav.vue` 副标题分支；`ParticlesBackground` 排除 `clipboard`；`⌘6`；`vite.config.ts` 加 SW deny 名单 / `globIgnores` / dev 代理 |
| 源码镜像 | `JNClub/clipboard-frontend/`（259 文件，含 README）；`scripts/sync-clipboard-frontend.mjs` 生成 + `--check` 防漂移 |
| 网页端改造 | `src/web/embed.ts`（`?embed=1`、首帧主题、`embed-mode` 类）；`src/web/theme-bridge.ts`（`jn:theme` → CSS 变量）；`src/styles/embed.css`（隐藏品牌/交通灯/置顶/关闭/拖拽区）；`main.tsx` 内嵌时跳过 SW 注册 |
| 构建解耦 | `scripts/gen-default-settings.mjs` → `src/web/default-settings.json`（57 条）；`vite.config.ts` 优先读 JSON、回退解析 Rust；镜像里没有 `src-tauri` 也能构建 |
| 内嵌构建 | `npm run build:jnclub`（base `/jnclub/clipboard-app/`）+ `scripts/strip-embed-sw.mjs` 删除产物里的 `sw.js` |
| 发布链路 | `server-ops/auto-deploy/config.conf`：构建 clipboard-frontend → 拷进 `jnclub-web/dist/clipboard-app` → 统一 rsync；健康检查加 200 + base 断言；`AUTO-DEPLOY.md`、`DEPLOYMENT.md` 已更新 |
| 文档 | 桌面端 README 中英双语的浏览器入口改为 JNClub 标签页；本文件 |

### 11.2 构建验证（本地已跑）

| 校验 | 结果 |
| --- | --- |
| `jnclub-web: npm run build`（含 vue-tsc） | ✅ 通过，产出 `ClipboardLayout-*.js/.css` |
| `clipboard-frontend: npm run build:jnclub` | ✅ 通过，`index.html` 内资源全部重写为 `/jnclub/clipboard-app/assets/…` |
| 产物 `sw.js` | ✅ 已剔除（`strip-embed-sw`） |
| `sync-clipboard-frontend.mjs --check` | ✅ 首次运行即"与上游一致" |
| `config.con` 语法（`bash -n`） | ✅ 通过 |

### 11.3 还差服务器侧（本机无 SSH 权限，需人工执行一次）

1. `nginx -T | grep -n -A6 clipboard` 找到旧 `/clipboard/` 的 location，**备份后删除**（不再保留 301）。
2. `nginx -t && systemctl reload nginx`。
3. `/opt/auto-deploy/deploy.sh jnclub`，在 `logs/deploy-jnclub.log` 里确认三步：clipboard 的 `npm ci`、`build:jnclub`、拷进 `dist/clipboard-app`。
4. 验收：`curl -I :80/jnclub/clipboard-app/` = 200 且 HTML 含 `/jnclub/clipboard-app/assets/`；登录后点侧栏末尾「剪贴板」；明暗切换；390 宽底部「更多」抽屉；已装 SW 的浏览器里刷三次不白屏。
5. 删除旧产物目录（原 `/clipboard/` 的 alias 目标）与任何手工部署脚本/条目。

### 11.4 尚未验证（需要浏览器）

- iframe 内的剪贴板权限、主题桥的实际观感、`⌘6` 与 iframe 内快捷键的相互影响、移动端高度与 TabBar 让位。
- 本地联调方式：`cd clipboard-frontend && npx vite preview --port 4174`，再 `cd jnclub-web && npm run dev`（dev 代理已配）。

