<script setup lang="ts">
/**
 * ClipboardLayout.vue — 剪贴板网页端内嵌页
 *
 * 网页端（React PWA）由 nginx 在 /jnclub/clipboard-app/ 静态托管，这里全出血内嵌。
 * 与 Music.vue 的差别：音乐是全屏无壳页，本页必须套 MainLayout —— 左侧标签页要常驻且高亮。
 *
 * 视觉统一（PLAN-2026-20 §五）：剪贴板是 class 制主题 + CSS token，主站只递 token 过去，
 * 不碰它的布局与圆角体系。两条通道各司其职：
 *   1. 首帧走 `?theme=` —— 首帧就要用对底色，postMessage 来不及；
 *   2. 之后走 postMessage —— 换 src 会重载 iframe，主题切换不能走那条路。
 *
 * ⚠ 本组件必须保持**单根**：App.vue 的 `<Transition mode="out-in">` 只能作用于单根，
 *   多根会让状态机卡死（据 DevtoolsLayout 注释，曾是整页白屏的真凶）。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import MainLayout from '@/shared/layout/MainLayout.vue'
import type { ModuleKey } from '@/shared/types/nav'

const props = defineProps<{ isDark: boolean }>()
defineEmits<{ 'toggle-theme': [] }>()

type ThemeMode = 'light' | 'dark'

/** 主站主题落在 `<html data-theme>`（见 themes/tokens.generated.css），读属性即可 */
function readTheme(): ThemeMode {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
}

/**
 * 递给 iframe 的 token：剪贴板侧对应 `--accent-color` / `--bg-window` / `--text-*` / `--font-main` / `--line-*`。
 * 只取必要项，且值一律来自主站 token（别硬编码色值：主站有 126 个 token，改色时这边自动跟）。
 */
const BRIDGE_TOKENS: ReadonlyArray<readonly [string, string]> = [
  ['accent', '--brand'],
  ['accentHover', '--brand-hover'],
  ['bgWindow', '--bg-page'],
  ['surface', '--surface-1'],
  ['hoverBg', '--hover-bg'],
  ['textPrimary', '--text-1'],
  ['textSecondary', '--text-2'],
  ['textMuted', '--text-3'],
  ['lineSoft', '--surface-border'],
  ['lineStrong', '--surface-border-strong'],
  ['fontMain', '--font-sans'],
  ['radiusSm', '--radius-sm'],
  ['radiusMd', '--radius-md'],
  ['radiusLg', '--radius-lg'],
]

function readTokens(): Record<string, string> {
  const cs = getComputedStyle(document.documentElement)
  const out: Record<string, string> = {}
  for (const [key, cssVar] of BRIDGE_TOKENS) {
    const value = cs.getPropertyValue(cssVar).trim()
    if (value) out[key] = value
  }
  return out
}

const router = useRouter()
const goModule = (module: ModuleKey) => router.push({ path: '/', query: { module } })

const frameRef = ref<HTMLIFrameElement | null>(null)
/** 首帧主题只取一次，此后由 postMessage 接管 */
const src = `/jnclub/clipboard-app/?embed=1&theme=${readTheme()}`
const loaded = ref(false)

function pushTheme() {
  const target = frameRef.value?.contentWindow
  if (!target) return
  target.postMessage({ type: 'jn:theme', mode: readTheme(), tokens: readTokens() }, window.location.origin)
}

let observer: MutationObserver | null = null
let fallbackTimer: number | undefined

/** 加载完成 → 渐显并补推一次主题（主题可能在 iframe 就绪前就切过了） */
function onFrameLoad() {
  loaded.value = true
  window.clearTimeout(fallbackTimer)
  pushTheme()
}

onMounted(() => {
  observer = new MutationObserver(pushTheme)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  // 兜底：load 事件若因故丢失，不能让 iframe 永远停在透明态
  fallbackTimer = window.setTimeout(() => {
    loaded.value = true
  }, 3000)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  window.clearTimeout(fallbackTimer)
})
</script>

<template>
  <MainLayout :is-dark="props.isDark" active-module="bookmarks" @module-change="goModule">
    <div class="clipboard-page">
      <iframe
        ref="frameRef"
        class="clipboard-frame"
        :class="{ 'is-loaded': loaded }"
        :src="src"
        title="剪贴板"
        loading="eager"
        allow="clipboard-read; clipboard-write"
        @load="onFrameLoad"
      />
    </div>
  </MainLayout>
</template>

<style scoped>
.clipboard-page {
  height: 100%;
  display: flex;
  /* 剪贴板自带底色，这里跟随主站明暗，避免加载瞬间透出冲突底色 */
  background: var(--bg-page);
}

.clipboard-frame {
  flex: 1;
  width: 100%;
  border: none;
  background: var(--bg-page);
  /* 渐显代替白屏：主题由 ?theme= 首帧决定，加载期间不该看到白 */
  opacity: 0;
  transition: opacity var(--dur-slow) var(--ease);
}

.clipboard-frame.is-loaded {
  opacity: 1;
}
</style>
