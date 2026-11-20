import { readFile, readdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { apps } from "../content/apps.mjs";
import { versionFromLookupPayload } from "./app-store-metadata.mjs";

const root = process.cwd();

// Keep remote metadata parsing strict so a malformed lookup response cannot
// silently replace the configured fallback version during deployment.
if (versionFromLookupPayload({ results: [{ trackId: 6799659224, version: "1.2.3" }] }, "6799659224") !== "1.2.3" ||
    versionFromLookupPayload({ results: [{ trackId: 6799659224, version: "<b>1.2</b>" }] }, "6799659224") !== null ||
    versionFromLookupPayload({ results: [{ trackId: 6799659224, version: 123 }] }, "6799659224") !== null ||
    versionFromLookupPayload({ results: [{ trackId: 1, version: "9.9" }] }, "6799659224") !== null) {
  throw new Error("App Store version metadata validation is incorrect");
}

const required = [
  "dist/index.html",
  "dist/journal/index.html",
  "dist/apps/index.html",
  "dist/apps/primeplayer/index.html",
  "dist/apps/magicdesk/index.html",
  "dist/apps/picturium/index.html",
  "dist/apps/diple/index.html",
  "dist/apps/arcula/index.html",
  "dist/apps/sudopalace/index.html",
  "dist/apps/ashenhunters/index.html",
  "dist/apps/finnest/index.html",
  "dist/about/index.html",
  "dist/sitemap.xml",
  "dist/rss.xml",
];

for (const file of required) {
  const content = await readFile(join(root, file), "utf8");
  if (!content.trim()) throw new Error(file + " is empty");
  if (file.endsWith(".html") && (!content.includes("<title>") || !content.includes('id="content"'))) {
    throw new Error(file + " is missing required page structure");
  }
}

const postDirs = await readdir(join(root, "dist", "journal"), { withFileTypes: true });
const postPages = postDirs.filter((entry) => entry.isDirectory()).length;
const sourcePosts = (await readdir(join(root, "content", "posts"))).filter((name) => name.endsWith(".md"));
if (postPages !== sourcePosts.length) {
  throw new Error("Generated article count does not match content/posts");
}
const requiredProductDocuments = [
  "primeplayer-privacy-policy",
  "primeplayer-terms-of-use",
  "primeplayer-technical-support",
  "magicdesk-privacy-policy",
  "magicdesk-terms-of-use",
  "magicdesk-technical-support",
  "picturium-privacy-policy",
  "picturium-terms-of-use",
  "picturium-technical-support",
  "diple-privacy-policy",
  "diple-terms-of-use",
  "diple-technical-support",
  "arcula-privacy-policy",
  "arcula-terms-of-use",
  "arcula-technical-support",
  "sudopalace-privacy-policy",
  "sudopalace-terms-of-use",
  "sudopalace-technical-support",
  "ashenhunters-privacy-policy",
  "ashenhunters-terms-of-use",
  "ashenhunters-technical-support",
  "finnest-privacy-policy",
  "finnest-terms-of-use",
  "finnest-technical-support",
];
for (const routeName of requiredProductDocuments) {
  if (!postDirs.some((entry) => entry.isDirectory() && entry.name === routeName)) {
    throw new Error("Missing required product document: " + routeName);
  }
}

function articleSortValue(source, filename) {
  const frontMatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!frontMatter) throw new Error(filename + " front matter is missing");
  if (/^slug\s*:/m.test(frontMatter[1])) throw new Error(filename + " still defines a manual slug");
  if (/^readTime(?:Zh|En)?\s*:/m.test(frontMatter[1])) throw new Error(filename + " still defines a manual reading time");

  const dateLine = frontMatter[1].match(/^date\s*:\s*(.+)$/m);
  const date = dateLine && dateLine[1].trim().match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}:\d{2}))?$/);
  if (!date) throw new Error(filename + " has an invalid date");
  return date[1] + "T" + (date[2] || "00:00:00");
}

const sourceRecords = [];
for (const filename of sourcePosts) {
  const source = await readFile(join(root, "content", "posts", filename), "utf8");
  const category = source.match(/^category\s*:\s*(.+)$/m);
  const app = source.match(/^app\s*:\s*(.+)$/m);
  const pinLine = source.match(/^pin\s*:\s*(.+)$/m);
  if (!category) throw new Error(filename + " is missing an article category");
  if (!app) throw new Error(filename + " is missing an app association");
  const pin = pinLine ? Number(pinLine[1].trim()) : 0;
  if (!Number.isInteger(pin)) throw new Error(filename + " pin must be an integer");
  sourceRecords.push({
    routeName: filename.replace(/\.md$/i, ""),
    sortValue: articleSortValue(source, filename),
    category: category[1].trim(),
    app: app[1].trim(),
    pin,
  });
}
sourceRecords.sort((a, b) =>
  (b.pin - a.pin) ||
  b.sortValue.localeCompare(a.sortValue) ||
  a.routeName.localeCompare(b.routeName)
);

const journal = await readFile(join(root, "dist", "journal", "index.html"), "utf8");
const generatedOrder = Array.from(journal.matchAll(/class="article-card-link" href="\/journal\/([^/]+)\//g))
  .map((match) => decodeURIComponent(match[1]));
const expectedOrder = sourceRecords.map((post) => post.routeName);
if (generatedOrder.join("\n") !== expectedOrder.join("\n")) {
  throw new Error("Journal articles are not sorted by their full publication time");
}

if (!journal.includes("分钟阅读") || !journal.includes("min read")) {
  throw new Error("Generated article cards are missing automatic reading time");
}
for (const panelId of ["app-filter-options", "category-filter-options"]) {
  if (!journal.includes('class="filter-options" id="' + panelId + '">')) {
    throw new Error("Journal is missing an always-visible filter panel for " + panelId);
  }
}
if (journal.includes("data-filter-toggle") || journal.includes("filter-toggle-icon")) {
  throw new Error("Journal still contains collapsible filter controls");
}
for (const category of new Set(sourceRecords.map((post) => post.category))) {
  if (!journal.includes('data-filter="' + category + '"')) {
    throw new Error("Journal is missing a filter for category " + category);
  }
  const expectedLinks = sourceRecords.filter((post) => post.category === category).length;
  const link = 'class="eyebrow article-category" href="/journal/?category=' + encodeURIComponent(category) + '"';
  if (journal.split(link).length - 1 !== expectedLinks) {
    throw new Error("Journal cards have incorrect links for category " + category);
  }
}
for (const app of new Set(sourceRecords.map((post) => post.app).filter((value) => value !== "general"))) {
  const expectedLinks = sourceRecords.filter((post) => post.app === app).length;
  const linkPattern = new RegExp(
    '<a class="article-app platform-(?:ios|mac)" href="/journal/\\?app=' +
      encodeURIComponent(app).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
      '"'
  );
  const actualLinks = (journal.match(new RegExp(linkPattern.source, "g")) || []).length;
  if (actualLinks !== expectedLinks) {
    throw new Error("Journal cards have incorrect links for app " + app);
  }
  const appPage = await readFile(join(root, "dist", "apps", app, "index.html"), "utf8");
  const appOrder = Array.from(appPage.matchAll(/class="article-card-link" href="([^"]+)"/g))
    .map((match) => match[1]);
  const expectedAppOrder = sourceRecords.filter((post) => post.app === app)
    .map((post) => "/journal/" + encodeURIComponent(post.routeName) + "/?fromApp=" + encodeURIComponent(app));
  if (appOrder.join("\n") !== expectedAppOrder.join("\n")) {
    throw new Error(app + " homepage has incorrect article order or entry context");
  }
}

for (let index = 0; index < sourceRecords.length; index += 1) {
  const current = sourceRecords[index];
  const html = await readFile(join(root, "dist", "journal", current.routeName, "index.html"), "utf8");
  const defaultHtml = html.replace(/<template\b[^>]*>[\s\S]*?<\/template>/g, "");
  const actual = Array.from(defaultHtml.matchAll(/class="post-nav-link[^"]*" href="\/journal\/([^/]+)\//g))
    .map((match) => decodeURIComponent(match[1]));
  // sourceRecords is newest-first. Detail navigation intentionally labels the
  // newer neighbor as previous and the older neighbor as next.
  const expected = [];
  if (index > 0) expected.push(sourceRecords[index - 1].routeName);
  if (index < sourceRecords.length - 1) expected.push(sourceRecords[index + 1].routeName);
  if (actual.join("\n") !== expected.join("\n")) {
    throw new Error(current.routeName + " has incorrect previous/next article links");
  }
  if (!defaultHtml.includes('class="back-link" href="/journal/"')) {
    throw new Error(current.routeName + " is missing its default journal return link");
  }
  if (current.app !== "general") {
    const template = html.match(/<template data-post-app="([^"]+)">([\s\S]*?)<\/template>/);
    if (!template || template[1] !== current.app) {
      throw new Error(current.routeName + " is missing its App navigation template");
    }
    const appPosts = sourceRecords.filter((post) => post.app === current.app);
    const appIndex = appPosts.indexOf(current);
    for (const [direction, neighbor] of [["previous", appPosts[appIndex - 1]], ["next", appPosts[appIndex + 1]]]) {
      const link = template[2].match(new RegExp('class="post-nav-link post-nav-' + direction + '" href="([^"]+)"'));
      const expectedLink = neighbor ? "/journal/" + encodeURIComponent(neighbor.routeName) + "/?fromApp=" + encodeURIComponent(current.app) : null;
      if ((link ? link[1] : null) !== expectedLink) {
        throw new Error(current.routeName + " has incorrect App-scoped " + direction + " navigation");
      }
    }
    if (!template[2].includes('class="back-link" href="/apps/' + current.app + '/"') ||
        !template[2].includes("App 主页") || !template[2].includes("App home")) {
      throw new Error(current.routeName + " is missing its bilingual App return link");
    }
  }
  if (!html.includes('/journal/?category=' + encodeURIComponent(current.category))) {
    throw new Error(current.routeName + " is missing its category link");
  }
  if (current.app !== "general" && !html.includes('/journal/?app=' + encodeURIComponent(current.app))) {
    throw new Error(current.routeName + " is missing its app filter link");
  }
  if (html.includes("data-copy-link") || html.includes("Share on X") || html.includes('class="post-aside"')) {
    throw new Error(current.routeName + " still contains article sharing controls");
  }
  const layoutPosition = html.indexOf('class="post-layout section"');
  const authorPosition = html.indexOf('class="post-author"');
  const headerEnd = html.indexOf("</header>");
  if (layoutPosition === -1 || authorPosition < layoutPosition || authorPosition < headerEnd) {
    throw new Error(current.routeName + " does not place author information beside the article body");
  }
}

const homepage = await readFile(join(root, "dist", "index.html"), "utf8");
for (const name of ["PrimePlayer", "MagicDesk", "Picturium", "Diple", "Arcula", "Michael Silvester"]) {
  if (!homepage.includes(name)) throw new Error("Homepage is missing " + name);
}

// The release status must match the download action in both languages.
for (const app of apps) {
  const page = await readFile(join(root, "dist", "apps", app.slug, "index.html"), "utf8");
  const actions = page.match(/<div class="app-hero-actions"[^>]*>.*?<\/div>/)?.[0] ?? "";
  const comingSoon = actions.includes('href="#download-coming-soon"');
  const [statusZh, statusEn] = comingSoon ? ["准备上架", "Preparing for release"] : ["已上架", "Released"];
  const expectedStatus = '<span class="status-dot"><span class="lang-copy lang-zh">' + statusZh +
    '</span><span class="lang-copy lang-en">' + statusEn + "</span></span>";
  if (!actions.includes(expectedStatus)) {
    throw new Error(app.name + " has a release status that differs from its download action");
  }
  if (comingSoon) {
    if (app.appStore?.storefront || !actions.includes('id="download-coming-soon"') ||
        !actions.includes("下载即将开放") || !actions.includes("Download coming soon")) {
      throw new Error(app.name + " has an incorrect download placeholder");
    }
    continue;
  }

  const id = app.appStore?.id;
  const hasStoreLink = (url, label) => actions.includes('href="' + url +
    '" target="_blank" rel="noopener noreferrer" aria-label="' + app.name + ' App Store">' + label + " ↗</a>");
  const chinaLinks = hasStoreLink("https://apps.apple.com/cn/app/id" + id, "前往 App Store") &&
    hasStoreLink("https://apps.apple.com/app/id" + id, "View on the App Store");
  const usStoreUrl = "https://apps.apple.com/us/app/id" + id;
  const usLinks = hasStoreLink(usStoreUrl, "前往 App Store") && hasStoreLink(usStoreUrl, "View on the App Store");
  if (!id || !(chinaLinks || usLinks)) {
    throw new Error(app.name + " has incorrect App Store links");
  }
}

async function collectHtml(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const target = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectHtml(target));
    else if (entry.name.endsWith(".html")) files.push(target);
  }
  return files;
}

// Resolve every root-relative link so deployment cannot ship a dead navigation path.
const htmlFiles = await collectHtml(join(root, "dist"));
const siteScript = await readFile(join(root, "dist", "assets", "site.js"), "utf8");
const siteStyles = await readFile(join(root, "dist", "assets", "styles.css"), "utf8");
if (!siteStyles.includes(".journal-grid .article-card[hidden]")) {
  throw new Error("Article filters are missing an explicit hidden-card display rule");
}
for (const requiredLanguageBehavior of [
  'searchParams.get("lang")',
  'searchParams.set("lang", language)',
  "syncInternalLanguageLinks",
]) {
  if (!siteScript.includes(requiredLanguageBehavior)) {
    throw new Error("Language-aware links are missing: " + requiredLanguageBehavior);
  }
}

for (const file of htmlFiles) {
  const html = await readFile(file, "utf8");
  // Verification files for search-console-style tools (Google, Bing, ...)
  // are copied straight through from public/ as a single plain-text line —
  // they are not a generated page and carry none of our page scaffolding.
  if (!html.trim().toLowerCase().startsWith("<!doctype html")) continue;
  const styleVersion = html.match(/\/assets\/styles\.css\?v=([a-f0-9]{12})/);
  const scriptVersion = html.match(/\/assets\/site\.js\?v=([a-f0-9]{12})/);
  if (!styleVersion || !scriptVersion || styleVersion[1] !== scriptVersion[1]) {
    throw new Error(file + " does not use matching content-versioned assets");
  }
  if (!html.includes("new URLSearchParams(location.search).get('lang')")) {
    throw new Error(file + " does not read the URL language before first paint");
  }
  for (const match of html.matchAll(/href="(\/[^"#?]*)/g)) {
    const href = decodeURIComponent(match[1]);
    const target = extname(href)
      ? join(root, "dist", href)
      : join(root, "dist", href, "index.html");
    try {
      await readFile(target);
    } catch {
      throw new Error(file + " links to missing path " + href);
    }
  }
}

console.log("Checked " + htmlFiles.length + " pages, feeds, bilingual structure, language-aware links, and " + postPages + " article pages.");
