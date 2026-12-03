import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";

const searchTranslations = {
  button: { buttonText: "搜索文档", buttonAriaLabel: "搜索文档" },
  modal: {
    noResultsText: "没有找到结果",
    resetButtonTitle: "清除查询",
    footer: { selectText: "选择", navigateText: "切换", closeText: "关闭" }
  }
};

export default withMermaid(defineConfig({
  lang: "zh-CN",
  title: "Hearth Eval Agent",
  titleTemplate: ":title · Hearth Eval",
  description: "Hearth 独立评测 Agent：53 个离线任务、5 个 live-only 冒烟、实验编排、评分复核、全周期轨迹、Benchmark 与对比。",
  base: "/hearth-eval/",
  cleanUrls: false,
  lastUpdated: true,
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/hearth-eval/logo.svg" }],
    ["meta", { name: "theme-color", content: "#2f7fa8" }],
    ["meta", { property: "og:type", content: "website" }],
    ["meta", { property: "og:title", content: "Hearth Eval Agent" }],
    ["meta", { property: "og:description", content: "为个人 Agent 建立可重复、可复核、可对比的评测闭环。" }],
    ["meta", { name: "twitter:card", content: "summary_large_image" }]
  ],
  sitemap: { hostname: "https://hearthproject.github.io/hearth-eval/" },
  themeConfig: {
    logo: { src: "/logo.svg", width: 28, height: 28 },
    siteTitle: "Hearth Eval",
    nav: [
      { text: "指南", link: "/guide/getting-started", activeMatch: "^/guide/" },
      { text: "任务集", link: "/guide/task-catalog" },
      { text: "Benchmark", link: "/guide/terminal-bench-2-1" },
      { text: "证据", link: "/evidence/capability-matrix" },
      { text: "结果", link: "/reference/results" },
      { text: "控制面 API", link: "/reference/api" }
    ],
    sidebar: [
      {
        text: "开始使用",
        items: [
          { text: "快速开始", link: "/guide/getting-started" },
          { text: "启动评测台", link: "/guide/local-start" },
          { text: "系统架构", link: "/guide/architecture" },
          { text: "评测全周期", link: "/guide/lifecycle" }
        ]
      },
      {
        text: "评测方法",
        items: [
          { text: "任务集", link: "/guide/task-catalog" },
          { text: "评分与复核", link: "/guide/scoring" },
          { text: "live-only 冒烟", link: "/guide/live-smoke" },
          { text: "独立 LLM 评测", link: "/guide/native-evaluation" },
          { text: "外部 Agent 评测", link: "/guide/external-agent-evaluation" },
          { text: "交付验收", link: "/guide/delivery-acceptance" },
          { text: "诊断 Agent", link: "/diagnosis-agent" },
          { text: "证据控制台", link: "/guide/evidence-console" },
          { text: "失败挖掘", link: "/guide/failure-mining" }
        ]
      },
      {
        text: "公开 Benchmark",
        items: [
          { text: "Terminal-Bench 2.1", link: "/guide/terminal-bench-2-1" },
          { text: "Benchmark 证据", link: "/guide/benchmark-provenance" },
          { text: "Leaderboard 提交", link: "/guide/leaderboard-submission" }
        ]
      },
      {
        text: "质量与证据",
        items: [
          { text: "校准", link: "/guide/calibration" },
          { text: "人工盲评工具", link: "/guide/human-review" },
          { text: "统计口径", link: "/guide/statistics" },
          { text: "Provenance", link: "/guide/provenance" },
          { text: "Case 作者指南", link: "/evaluation/case-author-guide" },
          { text: "能力证据矩阵", link: "/evidence/capability-matrix" },
          { text: "评测统计报告", link: "/reports/eval-statistics" },
          { text: "Wave 7 A/B fixture", link: "/reports/wave-7-memory-tool-ab" }
        ]
      },
      {
        text: "基线与决策",
        items: [
          { text: "基线 2026-11-29", link: "/evaluation/baseline-2026-11-29" },
          { text: "Judge 校准报告", link: "/evaluation/judge-calibration" },
          { text: "Knip 基线", link: "/evaluation/knip-baseline-2026-11-29" },
          { text: "架构决策记录 (ADR)", link: "/adr/" }
        ]
      },
      {
        text: "参考",
        items: [
          { text: "Case Manifest", link: "/reference/case-schema" },
          { text: "控制面 API", link: "/reference/api" },
          { text: "白盒场景", link: "/reference/scenarios" },
          { text: "评测结果", link: "/reference/results" },
          { text: "第一阶段验收", link: "/reference/legacy-mvp" }
        ]
      }
    ],
    socialLinks: [{ icon: "github", link: "https://github.com/hearthproject/hearth-eval" }],
    search: {
      provider: "local",
      options: { translations: searchTranslations }
    },
    outline: { level: [2, 3], label: "本页目录" },
    docFooter: { prev: "上一篇", next: "下一篇" },
    lastUpdated: { text: "最后更新", formatOptions: { dateStyle: "medium", timeStyle: "short" } },
    editLink: {
      pattern: "https://github.com/hearthproject/hearth-eval/edit/main/docs/:path",
      text: "在 GitHub 上编辑此页"
    },
    footer: {
      message: "真实任务、真实轨迹、真实复核。",
      copyright: "Apache-2.0 · Hearth Project"
    }
  }
}));
