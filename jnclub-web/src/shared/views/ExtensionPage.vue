<script setup lang="ts">
/**
 * DownloadCenter (ExtensionPage.vue) — JNClub 下载中心（公开页，无需登录）
 * 同时承载两类下载：
 *   1) 浏览器插件「JNClub 收藏助手」（zip + 图文安装步骤）
 *   2) 桌面工具箱「JNX」（macOS dmg / Windows exe，来自 GitHub Release）
 */
import { NButton, NIcon, NSteps, NStep, NAlert } from 'naive-ui'
import {
  Download, MousePointerClick, ListChecks, MousePointer, ShieldCheck,
  ChevronRight, FileText, AppWindow, Boxes, TerminalSquare, ClipboardList, Keyboard, Database,
  History, Search, Tags, Image, RefreshCw, MonitorSmartphone,
} from 'lucide-vue-next'
import BrandLogo from '../components/BrandLogo.vue'

/* ---------- 浏览器插件 ---------- */
const EXT_VERSION = '1.1.0'
// zip 为 public/extension.zip 单文件：不用 extension/ 目录，避免与 SPA 路由 /extension 冲突（nginx 403）
const zipUrl = `${import.meta.env.BASE_URL}extension.zip`

const features = [
  { icon: MousePointerClick, title: '当前页一键收藏', desc: '点工具栏图标，自动带出当前页标题/网址，选目录即收藏' },
  { icon: ListChecks, title: '批量收藏标签页', desc: '列出全部打开的标签页，勾选批量收藏，已收藏自动去重' },
  { icon: MousePointer, title: '右键菜单收藏', desc: '任意网页右键 →「收藏到 JNClub」，收藏后桌面通知' },
  { icon: FileText, title: '网页转 Markdown 便签', desc: '右键或弹窗一键把文章正文转为 Markdown 便签，自动去导航/广告' },
]

const steps = [
  { title: '下载插件包', desc: '点击下方按钮下载 zip 压缩包' },
  { title: '解压到固定目录', desc: '解压到本地目录（建议 ~/Extensions/jnclub-extension），不要删除' },
  { title: '打开扩展管理', desc: '浏览器地址栏输入 chrome://extensions 并回车' },
  { title: '开启开发者模式', desc: '页面右上角打开「开发者模式」开关' },
  { title: '加载已解压的扩展', desc: '点「加载已解压的扩展程序」，选择刚才解压的目录' },
]

const downloadZip = () => {
  const a = document.createElement('a')
  a.href = zipUrl
  a.download = `jnclub-extension-v${EXT_VERSION}.zip`
  a.click()
}

/* ---------- JNX 桌面工具箱 ---------- */
const JNX_VERSION = '0.1.0'
const JNX_TAG = 'master'
// 资产 URL 在 GitHub Release 就绪后确认；tag 保留为 master（流水线产物）
const jnxReleaseUrl = `https://github.com/JNNarrator/jnx/releases/tag/${JNX_TAG}`
const jnxAsset = {
  mac: 'https://github.com/JNNarrator/jnx/releases/download/master/jnx_0.1.0_aarch64.dmg',
  macIntel: 'https://github.com/JNNarrator/jnx/releases/download/master/jnx_0.1.0_x64.dmg',
  win: 'https://github.com/JNNarrator/jnx/releases/download/master/jnx_0.1.0_x64-setup.exe',
  msi: 'https://github.com/JNNarrator/jnx/releases/download/master/jnx_0.1.0_x64_en-US.msi',
}

/* ---------- jn-clipboard 剪贴板 ---------- */
/**
 * 桌面端安装包走的是站内镜像（/clipboard-update/），不是 GitHub Release：
 * 本地网络访问 GitHub 常被墙，桌面端 updater 也先查这个目录（见 fork 的
 * scripts/sync-update-mirror.sh，由本地 rsync 上传）。版本号与 latest.json 一致。
 */
const CLIP_VERSION = '1.0.10'
const clipAsset = {
  mac: `/clipboard-update/jn-clipboard_${CLIP_VERSION}_aarch64.dmg`,
  macIntel: `/clipboard-update/jn-clipboard_${CLIP_VERSION}_x64.dmg`,
  win: `/clipboard-update/jn-clipboard_${CLIP_VERSION}_x64-setup.exe`,
  msi: `/clipboard-update/jn-clipboard_${CLIP_VERSION}_x64_en-US.msi`,
  portable: '/clipboard-update/jn-clipboard-portable.zip',
}
/** 网页版就是工作台里那个标签页，同源、同一份历史，无需安装 */
const clipWebUrl = `${import.meta.env.BASE_URL}clipboard`

const clipFeatures = [
  { icon: History, title: '自动记录剪贴板', desc: '后台监听系统剪贴板，文字 / 图片 / 文件路径全部留存' },
  { icon: Search, title: '全文搜索与筛选', desc: '按内容搜索，按类型、标签、时间过滤，结果高亮' },
  { icon: Tags, title: '多色标签', desc: '给常用片段打彩色标签，置顶常用项，支持拖拽排序' },
  { icon: Image, title: '富文本与图片预览', desc: '保留 HTML 富文本快照，图片直接缩略图预览' },
  { icon: RefreshCw, title: '跨端同步', desc: '登录 JNClub 账号后，桌面端与网页版共用一份历史' },
  { icon: Keyboard, title: '快捷键唤起', desc: '全局快捷键呼出，⌘/Ctrl+1~0 直接粘贴前 10 条' },
]

const jnxFeatures = [
  { icon: Boxes, title: 'JSON 工具', desc: '格式化/压缩/校验 + 树形浏览、搜索、路径导航' },
  { icon: TerminalSquare, title: 'HTTP 客户端', desc: 'GET/POST/PUT/DELETE、cURL 导入、响应预览' },
  { icon: ClipboardList, title: '格式互转', desc: 'JSON / YAML / TOML / XML / CSV / Properties 双向转换' },
  { icon: Keyboard, title: '高频工具', desc: 'Cron 表达式可视化、JSON⇄JavaBean、剪贴板历史、全局快捷键' },
  { icon: AppWindow, title: '桌面体验', desc: 'Tauri 原生壳 · 语法高亮编辑器 · 浅色/深色主题' },
  { icon: Database, title: '本地数据', desc: '设置与历史记录存于本地 SQLite，不上传云' },
]
</script>

<template>
  <div class="ext-page">
    <div class="ext-texture"></div>

    <div class="ext-inner">
      <!-- 品牌 -->
      <header class="brand">
        <BrandLogo :size="64" :show-text="false" class="brand-mark" />
        <h1 class="brand-name">JNClub 下载中心</h1>
        <p class="brand-slogan">浏览器扩展 · 桌面工具箱 · 一站式下载</p>
      </header>

      <!-- ============ 浏览器插件 JNClub 收藏助手 ============ -->
      <section class="dl-section">
        <div class="section-head">
          <div class="section-icon"><NIcon :component="MousePointerClick" size="20" /></div>
          <div>
            <h2 class="section-title">JNClub 收藏助手</h2>
            <p class="section-sub">浏览器扩展 · 把网页一键收进 JNClub 工作台</p>
          </div>
        </div>

        <div class="features">
          <div v-for="f in features" :key="f.title" class="feature-card">
            <div class="feature-icon"><NIcon :component="f.icon" size="22" /></div>
            <div>
              <div class="feature-title">{{ f.title }}</div>
              <div class="feature-desc">{{ f.desc }}</div>
            </div>
          </div>
        </div>

        <div class="download-box">
          <NButton type="primary" size="large" class="download-btn jnclub-bouncy" @click="downloadZip">
            <template #icon><NIcon :component="Download" /></template>
            下载插件包 v{{ EXT_VERSION }}
          </NButton>
          <p class="jn-hint">zip 约 60KB · 免费 · 支持 Chrome / Edge（基于 Chromium）</p>
          <NAlert type="warning" :bordered="false" class="install-alert">
            <template #icon><NIcon :component="ShieldCheck" /></template>
            安装后在「开发者模式」下加载，无需发布到商店；登录使用 JNClub 既有 SSO 账号。
          </NAlert>
        </div>

        <div class="steps">
          <h3 class="steps-title">安装步骤</h3>
          <NSteps vertical size="small">
            <NStep
              v-for="(s, i) in steps"
              :key="i"
              :title="s.title"
              :description="s.desc"
              :status="'process'"
            >
              <template #icon>
                <span class="step-num">{{ i + 1 }}</span>
              </template>
            </NStep>
          </NSteps>
        </div>
      </section>

      <!-- ============ JNX 开发者桌面工具箱 ============ -->
      <section class="dl-section">
        <div class="section-head">
          <div class="section-icon jnx"><NIcon :component="AppWindow" size="20" /></div>
          <div>
            <h2 class="section-title">JNX 开发者桌面工具箱</h2>
            <p class="section-sub">本地桌面工具集 · macOS / Windows · v{{ JNX_VERSION }}</p>
          </div>
        </div>

        <div class="features">
          <div v-for="f in jnxFeatures" :key="f.title" class="feature-card">
            <div class="feature-icon jnx"><NIcon :component="f.icon" size="22" /></div>
            <div>
              <div class="feature-title">{{ f.title }}</div>
              <div class="feature-desc">{{ f.desc }}</div>
            </div>
          </div>
        </div>

        <div class="download-box">
          <div class="jnx-btns">
            <NButton tag="a" :href="jnxAsset.mac" target="_blank" rel="noopener" size="large" class="download-btn jnclub-bouncy">
              <template #icon><NIcon :component="Download" /></template>
              macOS · Apple 芯片
            </NButton>
            <NButton tag="a" :href="jnxAsset.macIntel" target="_blank" rel="noopener" size="large" class="download-btn jnclub-bouncy">
              <template #icon><NIcon :component="Download" /></template>
              macOS · Intel
            </NButton>
            <NButton tag="a" :href="jnxAsset.win" target="_blank" rel="noopener" size="large" class="download-btn jnclub-bouncy">
              <template #icon><NIcon :component="Download" /></template>
              Windows
            </NButton>
          </div>
          <p class="jn-hint">免费桌面端 · 数据存本地 SQLite · Windows 另提供 <a :href="jnxAsset.msi" target="_blank" rel="noopener" class="inline-link">MSI 安装包</a></p>
          <NAlert type="info" :bordered="false" class="install-alert">
            <template #icon><NIcon :component="ShieldCheck" /></template>
            Windows 首次运行如遇 SmartScreen 提示，选择「更多信息 → 仍要运行」；下载前可
            <a :href="jnxReleaseUrl" target="_blank" rel="noopener" class="inline-link">查看 GitHub Release</a> 校验版本与变更。
          </NAlert>
        </div>
      </section>

      <!-- ============ jn-clipboard 剪贴板 ============ -->
      <section class="dl-section">
        <div class="section-head">
          <div class="section-icon"><NIcon :component="ClipboardList" size="20" /></div>
          <div>
            <h2 class="section-title">jn-clipboard 剪贴板</h2>
            <p class="section-sub">桌面端 v{{ CLIP_VERSION }} · 网页版随工作台直接可用</p>
          </div>
        </div>

        <div class="features">
          <div v-for="f in clipFeatures" :key="f.title" class="feature-card">
            <div class="feature-icon"><NIcon :component="f.icon" size="22" /></div>
            <div>
              <div class="feature-title">{{ f.title }}</div>
              <div class="feature-desc">{{ f.desc }}</div>
            </div>
          </div>
        </div>

        <div class="download-box">
          <div class="jnx-btns">
            <NButton tag="a" :href="clipAsset.mac" size="large" class="download-btn jnclub-bouncy">
              <template #icon><NIcon :component="Download" /></template>
              macOS · Apple 芯片
            </NButton>
            <NButton tag="a" :href="clipAsset.macIntel" size="large" class="download-btn jnclub-bouncy">
              <template #icon><NIcon :component="Download" /></template>
              macOS · Intel
            </NButton>
            <NButton tag="a" :href="clipAsset.win" size="large" class="download-btn jnclub-bouncy">
              <template #icon><NIcon :component="Download" /></template>
              Windows
            </NButton>
            <NButton tag="a" :href="clipWebUrl" size="large" class="download-btn jnclub-bouncy">
              <template #icon><NIcon :component="MonitorSmartphone" /></template>
              网页版 · 免安装
            </NButton>
          </div>
          <p class="jn-hint">
            桌面端免费 · 历史存本地 SQLite ·
            <a :href="clipAsset.portable" class="inline-link">Windows 便携版 zip</a> ·
            <a :href="clipAsset.msi" class="inline-link">MSI 安装包</a>
          </p>
          <NAlert type="info" :bordered="false" class="install-alert">
            <template #icon><NIcon :component="ShieldCheck" /></template>
            网页版就在左侧「剪贴板」标签页，登录 JNClub 后与桌面端看到同一份历史；桌面端首次运行如遇
            SmartScreen 提示，选择「更多信息 → 仍要运行」。
          </NAlert>
        </div>
      </section>

      <footer class="foot">
        <NIcon :component="ChevronRight" size="14" style="color: var(--text-3)" />
        <router-link to="/" class="foot-link">返回 JNClub 工作台</router-link>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.ext-page {
  position: relative;
  min-height: 100vh;
  padding: 40px 20px 60px;
  display: flex;
  justify-content: center;
  /* 玻璃升级版：独立页自带极光背景 */
  background:
    radial-gradient(1200px 600px at 15% -5%, var(--aurora-top), transparent 55%),
    radial-gradient(1000px 500px at 105% 105%, var(--aurora-bottom), transparent 50%),
    radial-gradient(800px 400px at 50% 50%, var(--aurora-center), transparent 60%),
    var(--bg-page);
  overflow-x: hidden;
}
.ext-texture {
  position: fixed;
  inset: 0;
  pointer-events: none;
  /* P2-17：原为硬编码 rgba(236, 91, 142, 0.08) —— 与 --brand-soft 同值，
     改用 token 后「硬编码粉色 rgba = 0」才成立（此前的 hex 检查只覆盖 #RRGGBB 形态）。 */
  background-image: radial-gradient(var(--brand-soft) 1px, transparent 1px);
  background-size: 24px 24px;
  opacity: 0.5;
}
.ext-inner {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 680px;
  display: flex;
  flex-direction: column;
  gap: 28px;
}

.brand { text-align: center; }
.brand-mark { margin: 0 auto 14px; filter: drop-shadow(0 8px 18px var(--brand-soft)); }
.brand-name {
  font-size: var(--fs-6xl); font-weight: 800; color: var(--text-1); letter-spacing: 0.5px; margin-bottom: 8px;
}
.brand-slogan { font-size: var(--fs-base); color: var(--text-2); }

.dl-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px;
  /* 玻璃升级版：平铺区块改磨砂玻璃 */
  background: var(--glass-surface-bg);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--glass-surface-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--glass-surface-shadow);
}
.section-head { display: flex; align-items: center; gap: 12px; }
.section-icon {
  width: 40px; height: 40px; border-radius: var(--radius-sm);
  background: var(--brand-soft); color: var(--brand-text);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.section-icon.jnx { background: var(--brand-soft); color: var(--brand-text); }
.section-title { font-size: var(--fs-2xl); font-weight: 700; color: var(--text-1); }
.section-sub { font-size: var(--fs-md); color: var(--text-2); }

.features { display: flex; flex-direction: column; gap: 10px; }
.feature-card {
  display: flex; align-items: center; gap: 14px; padding: 14px 16px;
  /* 内嵌 L2 块：--hover-bg 底 + 中性描边 */
  background: var(--hover-bg);
  border: 1px solid var(--surface-border);
  border-radius: var(--radius-md);
}
.feature-icon {
  width: 44px; height: 44px; border-radius: var(--radius-sm);
  background: var(--brand-soft); color: var(--brand-text);
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.feature-icon.jnx { background: var(--brand-soft); color: var(--brand-text); }
.feature-title { font-size: var(--fs-lg); font-weight: 600; color: var(--text-1); margin-bottom: 3px; }
.feature-desc { font-size: var(--fs-md); color: var(--text-2); }

.download-box {
  padding: 20px;
  /* 玻璃升级版：下载盒改磨砂玻璃 */
  background: var(--glass-surface-bg);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--glass-surface-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--glass-surface-shadow);
  text-align: center;
  display: flex; flex-direction: column; align-items: center; gap: 12px;
}
.jnx-btns { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
.download-btn { min-width: 200px; border-radius: var(--radius-pill); background: var(--gradient-btn); border: none; }
.jn-hint { font-size: var(--fs-sm); color: var(--text-3); }
.install-alert {
  width: 100%; text-align: left;
  --n-color: var(--brand-soft) !important;
  --n-title-text-color: var(--text-1) !important;
  --n-close-color: var(--text-3) !important;
}
.inline-link { color: var(--link); text-decoration: none; }
.inline-link:hover { text-decoration: underline; }

.steps-title { font-size: var(--fs-lg); font-weight: 700; color: var(--text-1); margin-bottom: 14px; }
.step-num {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  border-radius: 50%; background: var(--hover-bg); color: var(--text-2);
  font-size: var(--fs-sm); font-weight: 700; line-height: 1;
}
:deep(.n-step) {
  --n-title-text-color: var(--text-1) !important;
  --n-description-text-color: var(--text-2) !important;
  --n-indicator-color: var(--hover-bg) !important;
  --n-indicator-text-color: var(--text-2) !important;
  --n-line-color: var(--glass-border) !important;
  --n-indicator-size: 28px !important;
  --n-indicator-icon-size: 28px !important;
  --n-indicator-index-font-size: var(--fs-sm) !important;
}

.foot { display: flex; align-items: center; justify-content: center; gap: 4px; padding-top: 8px; }
.foot-link { font-size: var(--fs-md); color: var(--link); text-decoration: none; }
.foot-link:hover { text-decoration: underline; }

/* 窄屏：压缩边距、下载按钮撑满，避免小屏拥挤 */
@media (max-width: 767px) {
  .ext-page { padding: 24px 12px 40px; }
  .ext-inner { gap: 20px; }
  .dl-section { padding: 18px 14px; }
  .download-box { padding: 16px 14px; }
  .brand-name { font-size: var(--fs-4xl); }
  .download-btn { min-width: 0; width: 100%; }
}
</style>
