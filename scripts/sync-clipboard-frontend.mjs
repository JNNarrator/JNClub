#!/usr/bin/env node
/**
 * 同步网页端源码：jn-clipboard（桌面端仓库） → JNClub/clipboard-frontend（可独立构建的镜像）
 *
 * 为什么要有镜像：网页端与桌面端共用一份 React 源码，桌面端仍在 jn-clipboard 发版；
 * 而 JNClub 的构建/发布链路要求源码在单仓里（见 docs/PLAN-2026-20-clipboard-web-embed.md）。
 * 双写的止血办法就是这个脚本 + --check 守卫：镜像永远由这里生成，不要手改。
 *
 * 用法：
 *   node scripts/sync-clipboard-frontend.mjs                  # 生成/刷新镜像
 *   node scripts/sync-clipboard-frontend.mjs --check          # 落后则非零退出（可挂 CI）
 *   node scripts/sync-clipboard-frontend.mjs --source <dir>   # 指定上游目录
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEST = join(ROOT, "clipboard-frontend");

/** 白名单：网页端构建需要什么就带什么。src-tauri / e2e / node_modules 一律不带。 */
const FILES = [
  "index.html",
  "vite.config.ts",
  "tsconfig.json",
  "tsconfig.node.json",
  "package.json",
  "package-lock.json",
  "eslint.config.js",
  "scripts/gen-default-settings.mjs",
  "scripts/strip-embed-sw.mjs",
  // 唯一的构建期外部资源：SettingsAbout 直接 import 这张应用图标。
  // 只带这一张图，不为它保留整个 src-tauri（默认设置已改走 default-settings.json）。
  "src-tauri/icons/128x128@2x.png",
];
const DIRS = ["src", "public"];

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const SRC = resolve(argValue("--source") ?? process.env.CLIPBOARD_SRC ?? join(ROOT, "..", "jn-clipboard", "tiez-clipboard-fork"));
const CHECK = process.argv.includes("--check");

if (!existsSync(join(SRC, "vite.config.ts"))) {
  console.error(`[clipboard-sync] 找不到上游源码：${SRC}`);
  console.error("  用 --source <dir> 或环境变量 CLIPBOARD_SRC 指定 jn-clipboard 仓库里的 tiez-clipboard-fork 目录");
  process.exit(2);
}

/** 需要同步的每个文件的相对路径（文件 + 目录内所有文件）。 */
function collectFiles(base, rel) {
  const abs = join(base, rel);
  if (!existsSync(abs)) return [];
  if (!statSync(abs).isDirectory()) return [rel];
  return readdirSync(abs).flatMap((name) => collectFiles(base, join(rel, name)));
}

const wanted = [...FILES, ...DIRS.flatMap((dir) => collectFiles(SRC, dir))].sort();
const digest = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

function describeDrift() {
  const drift = [];
  for (const rel of wanted) {
    const from = join(SRC, rel);
    const to = join(DEST, rel);
    if (!existsSync(to)) drift.push(`新增 ${rel}`);
    else if (digest(from) !== digest(to)) drift.push(`变更 ${rel}`);
  }
  // 镜像里多出来的、上游已删除的文件（只查白名单目录，README/SYNCED_FROM 不受影响）
  for (const dir of DIRS) {
    for (const rel of collectFiles(DEST, dir)) {
      if (!wanted.includes(rel)) drift.push(`删除 ${rel}`);
    }
  }
  return drift;
}

if (CHECK) {
  const drift = describeDrift();
  if (drift.length === 0) {
    console.log("[clipboard-sync] 镜像与上游一致");
    process.exit(0);
  }
  console.error(`[clipboard-sync] 镜像落后上游（${drift.length} 处）：`);
  for (const line of drift.slice(0, 20)) console.error(`  - ${line}`);
  if (drift.length > 20) console.error(`  … 其余 ${drift.length - 20} 处`);
  console.error("  运行 node scripts/sync-clipboard-frontend.mjs 重新生成");
  process.exit(1);
}

mkdirSync(DEST, { recursive: true });
for (const dir of DIRS) rmSync(join(DEST, dir), { recursive: true, force: true });
for (const rel of wanted) {
  const to = join(DEST, rel);
  mkdirSync(dirname(to), { recursive: true });
  cpSync(join(SRC, rel), to);
}

let commit = "unknown";
try {
  commit = execFileSync("git", ["-C", SRC, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
} catch {
  /* 上游不是 git 工作区时保持 unknown */
}

writeFileSync(
  join(DEST, "SYNCED_FROM"),
  `${JSON.stringify(
    {
      upstream: relative(ROOT, SRC) || SRC,
      commit,
      syncedAt: new Date().toISOString(),
      files: wanted.length,
      note: "由 scripts/sync-clipboard-frontend.mjs 生成，勿手改",
    },
    null,
    2,
  )}\n`,
);

console.log(`[clipboard-sync] ${wanted.length} 个文件 -> clipboard-frontend/（上游 ${commit}）`);
