---
title: Markdown 扩展功能
published: 1970-01-01
updated: 1970-01-01
description: "了解 Firefly 中的 Markdown 功能"
image: ""
tags: [演示, 示例, Markdown, Firefly]
category: "文章示例"
slug: markdown-extended
series: "Firefly 功能示例2"
seriesOrder: 2
---

## GitHub 卡片

通过 `::github` 指令插入 GitHub 卡片。`type` 指定资源类型，省略时默认为 `repo`：

| `type` | 必填属性 | 可选属性 | 说明 |
| --- | --- | --- | --- |
| `repo` | `repo` | - | 仓库卡片（默认） |
| `issue` | `repo`、`number` | - | Issue 卡片 |
| `pr` | `repo`、`number` | - | Pull Request 卡片 |
| `release` | `repo` | `tag` | Release 卡片，省略 `tag` 取最新 |
| `commit` | `repo` | `ref` | Commit 卡片，省略 `ref` 取默认分支最新提交 |
| `user` | `user` | - | 用户 / 组织卡片 |

原有的 `::github{repo="CuteLeaf/Firefly"}` 写法保持兼容：

::github{repo="CuteLeaf/Firefly"}

::github{type="issue" repo="CuteLeaf/Firefly" number="529"}

::github{type="user" user="CuteLeaf"}

完整写法（属性顺序不限）：

```markdown
::github{repo="CuteLeaf/Firefly"}
::github{type="issue" repo="CuteLeaf/Firefly" number="1"}
::github{type="pr" repo="CuteLeaf/Firefly" number="344"}
::github{type="release" repo="CuteLeaf/Firefly"}
::github{type="release" repo="CuteLeaf/Firefly" tag="v6.17.0"}
::github{type="commit" repo="CuteLeaf/Firefly" ref="master"}
::github{type="commit" repo="CuteLeaf/Firefly"}
::github{type="user" user="CuteLeaf"}
```

GitHub 数据通过 GitHub API 获取，可配置 `GITHUB_TOKEN` 提高限额。卡片数据缓存到 `src/constants/code-host-card-data.json`，新增或修改卡片后运行 `pnpm cards`（或 `pnpm build`）重新生成。GitHub 仓库卡片的 star/fork 还会在页面加载时由浏览器实时更新。

## CNB 卡片

通过 `::cnb` 指令插入 CNB 卡片。`type` 与属性的含义同 GitHub 卡片，省略 `type` 时默认为 `repo`；CNB 的 `repo` 支持多级路径（例如 `cnb/plugins/market`）：

::cnb{repo="cnb/feedback"}

::cnb{type="issue" repo="cnb/feedback" number="1"}

::cnb{type="release" repo="cnb/feedback" tag="1.0"}

::cnb{type="commit" repo="cnb/feedback"}

::cnb{type="pr" repo="cnb/feedback" number="138"}

完整写法（属性顺序不限）：

```markdown
::cnb{repo="cnb/feedback"}
::cnb{type="issue" repo="cnb/feedback" number="1"}
::cnb{type="pr" repo="cnb/feedback" number="138"}
::cnb{type="release" repo="cnb/feedback"}
::cnb{type="release" repo="cnb/feedback" tag="1.0"}
::cnb{type="commit" repo="cnb/feedback"}
::cnb{type="commit" repo="cnb/feedback" ref="main"}
::cnb{type="user" user="cnb"}
```

CNB 数据在构建时从 `cnb.cool` 公开页面读取，不需要 token；卡片数据同样缓存到 `src/constants/code-host-card-data.json`，新增或修改卡片后运行 `pnpm cards`（或 `pnpm build`）重新生成，重新构建后数据会刷新。

## 提醒框(Admonitions)配置

Firefly 采用了 [rehype-callouts](https://github.com/lin-stephanie/rehype-callouts) 插件，支持了四种风格的提醒框主题：`GitHub`、`Obsidian`、`VitePress` 和 `Docusaurus`。您可以在 `src/config/siteConfig.ts` 中进行配置：

```typescript
// src/config/siteConfig.ts
export const siteConfig: SiteConfig = {
  // ...
  rehypeCallouts: {
    // 选项: "github" | "obsidian" | "vitepress" | "docusaurus"
    theme: "github",
  },
  // ...
};
```

注意：**更改配置后需要重启开发服务器才能生效。**

以下是各个主题支持的类型列表，每个主题风格和语法不同，可根据喜好选择。

### 1. GitHub 主题风格

这是 GitHub 官方支持的 5 种基本类型。

![GitHub](./images/github.avif)

**基本语法**

```markdown
> [!NOTE] NOTE
> 突出显示用户应该考虑的信息。

> [!TIP] TIP
> 可选信息，帮助用户更成功。

> [!IMPORTANT] IMPORTANT
> 用户成功所必需的关键信息。

> [!WARNING] WARNING
> 关键内容，需要立即注意。

> [!CAUTION] CAUTION
> 行动的负面潜在后果。

> [!NOTE] 自定义标题
> 这是一个带有自定义标题的示例。
```

---

### 2. Obsidian 主题风格

[Obsidian](https://obsidian.md/) 风格支持非常丰富的类型和别名。

<details>
<summary>点击展开 Obsidian 语法列表</summary>

```markdown

> [!NOTE] NOTE
> 通用的笔记块。

> [!ABSTRACT] ABSTRACT
> 文章的摘要。

> [!SUMMARY] SUMMARY
> 文章的总结（同 Abstract）。

> [!TLDR] TLDR
> 太长不看（同 Abstract）。

> [!INFO] INFO
> 提供额外信息。

> [!TODO] TODO
> 需要完成的事项。

> [!TIP] TIP
> 实用技巧或提示。

> [!HINT] HINT
> 暗示（同 Tip）。

> [!IMPORTANT] IMPORTANT
> 重要信息（Obsidian 风格通常使用类似的图标）。

> [!SUCCESS] SUCCESS
> 操作成功。

> [!CHECK] CHECK
> 检查通过（同 Success）。

> [!DONE] DONE
> 已完成（同 Success）。

> [!QUESTION] QUESTION
> 提出问题。

> [!HELP] HELP
> 寻求帮助（同 Question）。

> [!FAQ] FAQ
> 常见问题（同 Question）。

> [!WARNING] WARNING
> 警告信息。

> [!CAUTION] CAUTION
> 注意事项（同 Warning）。

> [!ATTENTION] ATTENTION
> 引起注意（同 Warning）。

> [!FAILURE] FAILURE
> 操作失败。

> [!FAIL] FAIL
> 失败（同 Failure）。

> [!MISSING] MISSING
> 缺失内容（同 Failure）。

> [!DANGER] DANGER
> 危险操作警告。

> [!ERROR] ERROR
> 错误信息（同 Danger）。

> [!BUG] BUG
> 报告软件缺陷。

> [!EXAMPLE] EXAMPLE
> 展示一个例子。

> [!QUOTE] QUOTE
> 引用一段话。

> [!CITE] CITE
> 引证（同 Quote）。

> [!NOTE] 自定义标题
> 这是一个带有自定义标题的示例。
```
</details>

![Obsidian](./images/obsidian.avif)

---

### 3. VitePress 主题风格

[VitePress](https://vitepress.dev/) 风格提供了一套现代化的、扁平的默认样式。目前仅包含与 GitHub 一致的 **5 种** 基础类型。

<details>
<summary>点击展开 VitePress 语法列表</summary>

```markdown
> [!NOTE] NOTE
> 对应 GitHub 的 Note。

> [!TIP] TIP
> 对应 GitHub 的 Tip。

> [!IMPORTANT] IMPORTANT
> 对应 GitHub 的 Important。

> [!WARNING] WARNING
> 对应 GitHub 的 Warning。

> [!CAUTION] CAUTION
> 对应 GitHub 的 Caution。

> [!TIP] 自定义标题
> VitePress 风格同样支持自定义标题。
```
</details>

![VitePress](./images/vitepress.avif)

---

### 4. Docusaurus 主题风格

[Docusaurus](https://docusaurus.io/docs/markdown-features/admonitions) 风格提供了一套现代化的提醒框样式，支持 5 种类型。

<details>
<summary>点击展开 Docusaurus 语法列表 </summary>

支持以下类型的提醒框：`note` `tip` `info` `warning` `danger`

```markdown
:::note
突出显示用户应该考虑的信息，即使在快速浏览时也是如此。
:::

:::tip
可选信息，帮助用户更成功。
:::

:::info
一般信息。
:::

:::warning
由于潜在风险需要用户立即注意的关键内容。
:::

:::danger
行动的负面潜在后果。
:::

:::tip[自定义标题]
可选信息，帮助用户更成功。
:::
```

</details>

![Docusaurus](./images/docusaurus.avif)

---

## 剧透

您可以为文本添加剧透。文本也支持 **Markdown** 语法。

内容 :spoiler[被隐藏了 **哈哈**]！

```markdown
内容 :spoiler[被隐藏了 **哈哈**]！
```

## 图片画廊网格 (Image Grid)

您可以使用 `[grid]` 和 `[/grid]` 标签将多张图片纵向并排展示。这对于展示照片画廊或对比图非常有用。系统会自动根据包裹在其中的图片数量（最多支持并排展示4张）以响应式网格进行布局。

**自动补齐图片高度：** 同一排中如果有高度、大小或者比例不一的图片，会像「九宫格画廊相册」一样自动撑满。较短或不协调的图片会自动使用 object-cover 进行完美中心裁剪补充视野。图片边框水平彻底对齐无缝隙，但被裁剪后，只有点击图片通过灯箱才能查看完整图片，所以建议尽量避免使用长宽比例不一致的图片在同一排中。

**图注恒定底端对齐：** 不论上面的图片长宽如何变化，在同一行的所有图像解释文字（图注）都会对标到一条完美的水平基线上了。

[grid]
![示例图片一](./images/firefly1.avif)
![示例图片二](./images/firefly2.avif)
![示例图片二](./images/firefly3.avif)
[/grid]

**基本语法**

```markdown
[grid]
![示例图片一](./images/firefly1.avif)
![示例图片二](./images/firefly2.avif)
![示例图片二](./images/firefly3.avif)
[/grid]
```


---
