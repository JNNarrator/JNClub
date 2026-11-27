# clipboard-frontend（网页端镜像）

jn-clipboard 网页端（React 19 + Vite）在 JNClub 里的**可独立构建副本**，由
[../scripts/sync-clipboard-frontend.mjs](../scripts/sync-clipboard-frontend.mjs) 从
`jn-clipboard` 仓库生成。

> **不要手改本目录。** 下次同步会覆盖，改动请去上游仓库改，然后重新同步。

## 为什么是镜像而不是子模块

桌面端与网页端共用同一份 `src/`，桌面端仍在 `jn-clipboard` 仓库发版；而 JNClub 的自动部署
只认单仓源码（`/home/jiangnan/JNClub-src`）。镜像 + `--check` 守卫是成本最低的做法，
完整取舍见 [../docs/PLAN-2026-20-clipboard-web-embed.md](../docs/PLAN-2026-20-clipboard-web-embed.md)。

## 构建

```bash
npm ci
npm run build:jnclub   # tsc && VITE_TARGET=web VITE_BASE_PATH=/jnclub/clipboard-app/ vite build -> dist/pwa
```

产物 `dist/pwa` 由发布链路拷进 `jnclub-web/dist/clipboard-app/`，再由 nginx 的 `/jnclub` alias 托管
（不新增 location）。本地联调用 `npx vite preview --port 4174`，JNClub 的 dev server 已把
`/jnclub/clipboard-app` 代理过去。

## 与上游的差异

- `src/web/default-settings.json` 是构建期默认设置，由上游 `npm run gen:defaults` 从 Rust
  的 `seed_defaults` 生成后随源码同步过来。本目录**没有完整 `src-tauri`**（只保留
  `src-tauri/icons/128x128@2x.png` 这一张被 `SettingsAbout` 直接 import 的图标），
  因此 `gen:defaults` 在这里会直接报错并提示回上游生成——这是预期的。
- `?embed=1` 是宿主（JNClub）注入的内嵌契约：隐藏窗口级 chrome、不注册 Service Worker、
  首帧接受 `?theme=`、之后由 `postMessage({type:'jn:theme'})` 接收主站设计 token。
  实现见 `src/web/embed.ts`、`src/web/theme-bridge.ts`、`src/styles/embed.css`。
