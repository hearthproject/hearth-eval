import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'
import sidebar from './sidebar.mts'

const searchTranslations = {
  button: { buttonText: '搜索文档', buttonAriaLabel: '搜索文档' },
  modal: {
    noResultsText: '没有找到结果',
    resetButtonTitle: '清除查询',
    footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' }
  }
}

export default withMermaid(
  defineConfig({
    lang: 'zh-CN',
    title: 'Hearth Eval 文档',
    titleTemplate: ':title · Hearth Eval 文档',
    description: '个人 Agent 的评测控制面：任务目录、实验、评分、人工复核、Benchmark 与证据。',
    base: '/hearth-eval/',
    cleanUrls: false,
    lastUpdated: true,
    head: [
      ['link', { rel: 'icon', type: 'image/svg+xml', href: '/hearth-eval/logo.svg' }],
      ['meta', { name: 'theme-color', content: '#2f7fa8' }],
      ['meta', { property: 'og:type', content: 'website' }],
      ['meta', { property: 'og:title', content: 'Hearth Eval 文档' }],
      ['meta', { property: 'og:description', content: 'Hearth Eval 的中文文档站：评测方法、契约、结果与证据。' }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }]
    ],
    sitemap: { hostname: 'https://hearthproject.github.io/hearth-eval/' },
    themeConfig: {
      logo: { src: '/logo.svg', width: 28, height: 28 },
      returnToTopLabel: '回到顶部',
      sidebarMenuLabel: '文档目录',
      darkModeSwitchLabel: '外观',
      lightModeSwitchTitle: '切换到浅色模式',
      darkModeSwitchTitle: '切换到深色模式',
      langMenuLabel: '语言',
      skipToContentLabel: '跳到正文',
      externalLinkLabel: '在新窗口打开',
      siteTitle: 'Hearth Eval 文档',
      nav: [
        { text: '开始使用', link: '/getting-started/', activeMatch: '^/getting-started/' },
        { text: '指南', link: '/guides/', activeMatch: '^/guides/' },
        { text: '架构', link: '/architecture/', activeMatch: '^/architecture/' },
        { text: '公开基准', link: '/benchmark/', activeMatch: '^/benchmark/' },
        { text: '证据', link: '/evidence/', activeMatch: '^/evidence/' },
        { text: '结果', link: '/results/', activeMatch: '^/results/' },
        { text: '参考', link: '/reference/', activeMatch: '^/reference/' },
        { text: '归档', link: '/archive/', activeMatch: '^/archive/' }
      ],
      sidebar,
      socialLinks: [{ icon: 'github', link: 'https://github.com/hearthproject/hearth-eval' }],
      search: { provider: 'local', options: { translations: searchTranslations } },
      outline: { level: [2, 3], label: '本页目录' },
      docFooter: { prev: '上一篇', next: '下一篇' },
      lastUpdated: { text: '最后更新', formatOptions: { dateStyle: 'medium', timeStyle: 'short' } },
      editLink: {
        pattern: 'https://github.com/hearthproject/hearth-eval/edit/main/docs/:path',
        text: '在 GitHub 上编辑此页'
      },
      footer: {
        message: '真实任务、真实轨迹、真实复核。',
        copyright: 'Apache-2.0 · Hearth Project'
      }
    }
  })
)


