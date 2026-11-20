# Michael Silvester — Blog & Apps

一个零依赖的双语静态博客，用于文章分享，以及 PrimePlayer、MagicDesk、Picturium、Diple、Arcula、SudoPalace、栖境（FinNest）与烬夜猎人的产品介绍与开发记录。

## 本地预览

需要 Node.js 14.18 或更高版本。项目没有第三方依赖，无需先执行 `npm install`。

```bash
npm run dev
```

服务启动后会自动用默认浏览器打开本地地址；如果没有自动打开，也可以访问终端中显示的地址。保存 `content/`、`public/` 或页面生成器中的改动后，站点会自动重新构建，已打开的浏览器也会自动刷新；不需要先提交 Git。

正式构建使用：

```bash
npm run check
```

`npm run check` 会先重新构建，再检查双语结构和全部站内链接。构建产物位于 `dist/`。仓库中的 GitHub Actions 会自动构建并发布到 GitHub Pages。

## 链接指定语言

页面链接可以使用 `lang=zh` 或 `lang=en` 明确指定中文或英文，例如：

```text
/journal/primeplayer-technical-support/?lang=zh
/journal/primeplayer-technical-support/?lang=en
/journal/?filter=primeplayer&lang=en
```

链接指定的语言优先于浏览器中保存的语言选择。进入页面后，站内导航会自动保留当前语言；点击页面右上角的语言切换按钮，也会同步更新当前网址。

## 写一篇新文章

1. 复制 `content/posts/` 中任意一个 `.md` 文件，并直接用文件名确定网址。例如 `my-new-post.md` 会生成 `/journal/my-new-post/`，不需要填写 `slug`。
2. 修改顶部元数据。`date` 可写 `2026-08-05`，也可写 `2026-08-05 14:30:25`；未写时间时按 `00:00:00` 排序，网页仍只展示年月日。
3. `app` 可填 `primeplayer`、`magicdesk`、`picturium`、`diple`、`arcula`、`sudopalace`、`ashenhunters`、`finnest` 或 `general`；`category` 可填 `product`、`design`、`reflection`、`legal` 或 `support`。
4. 标题和摘要可直接填写 `title`、`excerpt`，这种内容始终显示一次。需要双语切换时填写 `titleZh`、`titleEn`、`excerptZh`、`excerptEn`；只有一个本地化字段时会直接显示已有文本。
5. 在同一个文件的 `<!-- zh -->` 和 `<!-- en -->` 区域分别写中文和英文，确保两种语言内容同步。阅读时间会根据正文自动计算，不要填写 `readTime`。
6. 运行 `npm run check`。文章页、文章列表、分类入口和对应 App 页会自动更新并接受排序与链接检查。

## 发布前需要确认

- `content/site.mjs`：确认个人简介、支持邮箱与 GitHub 链接。
- 在 `content/apps.mjs` 中填写 `appStore.id`，部署时即可查询该 App。已核实上架的 App 可填写 `appStore.storefront`（`cn` 或 `us`），供离线构建或查询失败时生成下载入口。
- `content/posts/primeplayer-terms-of-use.md` 与 `content/posts/primeplayer-privacy-policy.md`：发布前确认生效日期，并按实际发布地区完成必要的法律审阅。
- `public/og.png`：如需自定义社交平台分享封面，可替换此图片。

## 发布到 GitHub Pages

首次发布需要在 GitHub 仓库的 **Settings → Pages → Build and deployment** 中，将 Source 选择为 **GitHub Actions**。之后推送到 `main` 分支即可自动发布。

部署构建会通过 Apple Lookup 查询已配置的 App Store ID，优先使用中国区，回退到美国区。查到有效版本时，同一次构建会更新版本号，显示「已上架」并开放下载。工作流每天定时重新部署。未查到有效版本时，构建使用配置中的兜底版本和商店地区。没有可用商店地区的 App 显示「准备上架」和「下载即将开放」。本地构建默认离线，可运行 `FETCH_APP_STORE_METADATA=1 npm run build` 验证联网同步。
