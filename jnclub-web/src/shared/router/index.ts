/**
 * router/index.ts — 应用路由表
 *
 * M4-1 豁免：本文件对 modules/* 的引用（AppWrapper / NoteEditorPage / RecycleLayout）
 * 全部属于「路由聚合」——路由表本就位于应用装配层，按 URL 路径把各模块的入口视图
 * 挂上树是它的职责，不存在可内聚的方向。其余 shared 层文件已不再依赖 modules/*。
 */
import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '../stores/user'

const router = createRouter({
  history: createWebHistory('/jnclub/'),
  routes: [
    {
      path: '/',
      name: 'app',
      component: () => import('../../modules/bookmark/views/AppWrapper.vue'),
    },
    {
      path: '/welcome',
      name: 'welcome',
      component: () => import('../views/Welcome.vue'),
    },
    {
      path: '/extension',
      name: 'extension',
      component: () => import('../views/ExtensionPage.vue'),
    },
    {
      path: '/share/:token',
      name: 'share',
      component: () => import('../views/ShareView.vue'),
    },
    {
      path: '/sso/login',
      name: 'sso-callback',
      component: () => import('../views/SsoCallback.vue'),
    },
    // 便签独立页面（新标签页打开）：新建 / 查看（编辑+预览一体，页内切换）
    {
      path: '/notes/new',
      name: 'note-create',
      component: () => import('../../modules/bookmark/views/NoteEditorPage.vue'),
    },
    {
      path: '/notes/:id',
      name: 'note-view',
      component: () => import('../../modules/bookmark/views/NoteEditorPage.vue'),
    },
    // 概览看板（套用主壳：MainLayout 侧栏/TabBar + 顶栏）
    {
      path: '/overview',
      name: 'overview',
      component: () => import('../layout/OverviewLayout.vue'),
    },
    // 回收站独立页面（套用与主界面一致的壳：MainLayout 侧栏/TabBar + 模块顶栏）
    {
      path: '/recycle',
      name: 'recycle',
      component: () => import('../../modules/bookmark/layout/RecycleLayout.vue'),
    },
    // 音乐播放器内嵌页（iframe /music/，登录后经侧边栏入口进入）
    {
      path: '/music',
      name: 'music',
      component: () => import('../views/Music.vue'),
    },
    // 开发者工具（套用主壳 + 页内多标签，标签状态由 pinia + 用户偏好持久化）
    {
      path: '/devtools',
      name: 'devtools',
      component: () => import('../../modules/devtools/views/DevtoolsLayout.vue'),
    },
    // 剪贴板网页端（iframe 内嵌 /jnclub/clipboard-app/，套主壳保留左侧标签页）
    {
      path: '/clipboard',
      name: 'clipboard',
      component: () => import('../../modules/clipboard/views/ClipboardLayout.vue'),
    },
  ],
})

// 路由守卫
router.beforeEach(async (to, _from, next) => {
  const userStore = useUserStore()

  // SSO 回调页不需要登录
  if (to.name === 'sso-callback') {
    next()
    return
  }

  // 欢迎页：已登录直达首页；未登录可停留（引导去登录）
  if (to.name === 'welcome') {
    if (userStore.isLoggedIn) {
      next({ path: '/' })
      return
    }
    try {
      await userStore.fetchUserinfo()
      next({ path: '/' })
    } catch {
      next()
    }
    return
  }

  // 下载中心页：公开，无需登录
  if (to.name === 'extension') {
    next()
    return
  }

  // 公开分享页：免登录查看
  if (to.name === 'share') {
    next()
    return
  }

  // SSO 登录失败
  if (to.query.error) {
    next({ name: 'sso-callback', query: { error: to.query.error } })
    return
  }

  // SSO 登录成功后 URL 带有 token 参数
  if (to.query.token) {
    userStore.initToken()
    next({ path: '/', query: {}, replace: true })
    return
  }

  // 检查登录状态：未登录先到欢迎页，其他操作引导去登录
  if (!userStore.isLoggedIn) {
    try {
      await userStore.fetchUserinfo()
    } catch (e) {
      next({ name: 'welcome' })
      return
    }
  }

  next()
})

// 动态页面标题：按路由名设置「模块 · JNClub」（此前全程静态「JNClub - 个人工作台」）
const TITLE_BY_NAME: Record<string, string> = {
  app: 'JNClub - 个人工作台',
  welcome: '欢迎 - JNClub',
  overview: '概览 - JNClub',
  extension: '下载中心 - JNClub',
  share: '分享 - JNClub',
  recycle: '回收站 - JNClub',
  music: '音乐 - JNClub',
  devtools: '开发者工具 - JNClub',
  clipboard: '剪贴板 - JNClub',
  'note-create': '新建便签 - JNClub',
  'note-view': '便签 - JNClub',
  'sso-callback': '登录 - JNClub',
}
router.afterEach((to) => {
  document.title = TITLE_BY_NAME[to.name as string] || 'JNClub - 个人工作台'
})

export default router
