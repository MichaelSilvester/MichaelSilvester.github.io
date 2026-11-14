import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { site } from "../content/site.mjs";
import { apps } from "../content/apps.mjs";
import { synchronizeAppStoreVersions } from "./app-store-metadata.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "dist");
let assetVersion = "";

const ui = {
  home: { zh: "首页", en: "Home" },
  journal: { zh: "文章", en: "Journal" },
  apps: { zh: "App", en: "Apps" },
  about: { zh: "关于", en: "About" },
  readArticle: { zh: "阅读文章", en: "Read article" },
  exploreApp: { zh: "查看 App", en: "Explore app" },
  allWriting: { zh: "查看所有文章", en: "All writing" },
  allApps: { zh: "查看所有 App", en: "All apps" },
};

// Article front matter uses these stable keys; keep both languages here so new
// categories cannot silently drift between cards and article detail pages.
const articleCategories = {
  product: { zh: "产品", en: "Product" },
  design: { zh: "设计", en: "Design" },
  reflection: { zh: "感想", en: "Reflections" },
  legal: { zh: "法律", en: "Legal" },
  support: { zh: "支持", en: "Support" },
};

function articleCategory(post) {
  const category = articleCategories[post.category];
  if (!category) throw new Error("Unknown article category: " + post.category);
  return category;
}

function postUrl(post, sourceApp = "") {
  return "/journal/" + encodeURIComponent(post.routeName) + "/" +
    (sourceApp ? "?fromApp=" + encodeURIComponent(sourceApp) : "");
}

// Filtering preserves the shared pin/date order used on each App homepage.
function postsForApp(posts, slug) {
  return posts.filter((post) => post.app === slug);
}

function journalFilterUrl(kind, value) {
  return "/journal/?" + kind + "=" + encodeURIComponent(value);
}

function escapeHtml(value = "") {
  return value
    .split("&").join("&amp;")
    .split("<").join("&lt;")
    .split(">").join("&gt;")
    .split('"').join("&quot;");
}

// Asset URLs must change with their contents so a Pages deploy cannot reuse stale interaction code.
function versionedAsset(path) {
  if (!assetVersion) throw new Error("Asset version must be prepared before rendering pages.");
  return path + "?v=" + assetVersion;
}

function inlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
}

function markdownToHtml(markdown) {
  const lines = markdown.trim().split(/\r?\n/);
  const html = [];
  let paragraph = [];
  let listOpen = false;

  function flushParagraph() {
    if (paragraph.length) {
      html.push("<p>" + inlineMarkdown(paragraph.join(" ")) + "</p>");
      paragraph = [];
    }
  }

  function closeList() {
    if (listOpen) {
      html.push("</ul>");
      listOpen = false;
    }
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const image = line.match(/^!\[([^\]]*)\]\((\/[^\s)]+)\)$/);
    if (!line) {
      flushParagraph();
      closeList();
    } else if (image) {
      flushParagraph();
      closeList();
      // Article images must use a root-relative site asset. Keeping the syntax
      // standalone avoids accidentally interpreting linked text as executable markup.
      html.push(
        '<figure class="article-image"><img src="' + escapeHtml(image[2]) +
        '" alt="' + escapeHtml(image[1]) + '" loading="lazy" decoding="async"></figure>'
      );
    } else if (line.startsWith("## ")) {
      flushParagraph();
      closeList();
      html.push("<h2>" + inlineMarkdown(line.slice(3)) + "</h2>");
    } else if (line.startsWith("### ")) {
      flushParagraph();
      closeList();
      html.push("<h3>" + inlineMarkdown(line.slice(4)) + "</h3>");
    } else if (line.startsWith("> ")) {
      flushParagraph();
      closeList();
      html.push("<blockquote>" + inlineMarkdown(line.slice(2)) + "</blockquote>");
    } else if (line.startsWith("- ")) {
      flushParagraph();
      if (!listOpen) {
        html.push("<ul>");
        listOpen = true;
      }
      html.push("<li>" + inlineMarkdown(line.slice(2)) + "</li>");
    } else {
      paragraph.push(line);
    }
  }

  flushParagraph();
  closeList();
  return html.join("\n");
}

function resolvePostText(meta, name, filename) {
  const shared = meta[name];
  const zh = meta[name + "Zh"];
  const en = meta[name + "En"];

  if (shared) return { zh: shared, en: shared, bilingual: false };
  if (zh && en) return { zh, en, bilingual: true };
  if (zh) return { zh, en: zh, bilingual: false };
  if (en) return { zh: en, en, bilingual: false };
  throw new Error(filename + " must define " + name + " or a localized " + name + " field.");
}

function renderPostText(field, tag, className) {
  if (field.bilingual) {
    return bi(escapeHtml(field.zh), escapeHtml(field.en), tag, className);
  }
  return "<" + tag + ' class="' + className + '">' + escapeHtml(field.zh) + "</" + tag + ">";
}

function parsePin(value, filename) {
  if (value === undefined || value === "") return 0;
  const pin = Number(value);
  if (!Number.isInteger(pin)) {
    throw new Error(filename + " pin must be an integer.");
  }
  return pin;
}

function parsePostDate(value, filename) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?$/);
  if (!match) {
    throw new Error(filename + " date must use YYYY-MM-DD or YYYY-MM-DD HH:mm:ss.");
  }

  const date = match[1] + "-" + match[2] + "-" + match[3];
  const time = match[4] ? match[4] + ":" + match[5] + ":" + match[6] : "00:00:00";
  const numbers = [match[1], match[2], match[3], match[4] || "0", match[5] || "0", match[6] || "0"].map(Number);
  const checked = new Date(Date.UTC(numbers[0], numbers[1] - 1, numbers[2], numbers[3], numbers[4], numbers[5]));
  const valid = checked.getUTCFullYear() === numbers[0] &&
    checked.getUTCMonth() === numbers[1] - 1 &&
    checked.getUTCDate() === numbers[2] &&
    checked.getUTCHours() === numbers[3] &&
    checked.getUTCMinutes() === numbers[4] &&
    checked.getUTCSeconds() === numbers[5];
  if (!valid) throw new Error(filename + " contains an invalid article date.");

  // Article times are authored in Michael's local time. They affect ordering
  // and machine-readable dates, while the visual label intentionally stays date-only.
  return {
    sortValue: date + "T" + time,
    isoValue: date + "T" + time + "+08:00",
    display: date.split("-").join("."),
  };
}

function calculateReadingMinutes(markdown) {
  const plainText = markdown
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#>*_\x60~\-]/g, " ");
  const hanCharacters = (plainText.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length;
  const words = plainText
    .replace(/[\u3400-\u4dbf\u4e00-\u9fff]/g, " ")
    .match(/[A-Za-z0-9]+(?:['’.-][A-Za-z0-9]+)*/g) || [];

  // Chinese and Latin text are counted separately so mixed technical articles
  // do not become artificially short. Always show at least one minute.
  return Math.max(1, Math.ceil(hanCharacters / 300 + words.length / 200));
}

function parsePost(source, filename) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error(filename + " front matter is missing.");

  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    meta[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }

  const languageSections = match[2].split("<!-- en -->");
  if (languageSections.length !== 2 || !languageSections[0].includes("<!-- zh -->")) {
    throw new Error(filename + " must include both zh and en sections.");
  }

  const routeName = filename.replace(/\.md$/i, "");
  if (!routeName || routeName === "." || routeName === "..") {
    throw new Error(filename + " cannot be used as an article URL.");
  }
  const bodyZh = languageSections[0].replace("<!-- zh -->", "").trim();
  const bodyEn = languageSections[1].trim();

  return {
    ...meta,
    routeName,
    titleText: resolvePostText(meta, "title", filename),
    excerptText: resolvePostText(meta, "excerpt", filename),
    published: parsePostDate(meta.date, filename),
    pin: parsePin(meta.pin, filename),
    featured: meta.featured === "true",
    bodyZh,
    bodyEn,
    readingTime: {
      zh: calculateReadingMinutes(bodyZh) + " 分钟阅读",
      en: calculateReadingMinutes(bodyEn) + " min read",
    },
  };
}

function bi(zh, en, tag = "span", className = "") {
  const cls = className ? " " + className : "";
  return (
    "<" + tag + ' class="lang-copy lang-zh' + cls + '">' + zh + "</" + tag + ">" +
    "<" + tag + ' class="lang-copy lang-en' + cls + '">' + en + "</" + tag + ">"
  );
}

// 中文完整名称仅用于 App 详情页标题；卡片、封条和文章统一使用通用名称。
function appName(app, lang, detail = false) {
  return detail && lang === "zh" ? app.detailNameZh || app.name : app.name;
}

function renderAppName(app, detail = false) {
  if (!app.detailNameZh) return escapeHtml(app.name);
  if (!detail) return '<span class="app-name-short">' + escapeHtml(app.name) + '</span>';
  return bi(escapeHtml(appName(app, "zh", true)), escapeHtml(appName(app, "en", true)), "span", "app-name-localized");
}

// Copy that lists every app by name reads from content/apps.mjs through these
// helpers instead of naming apps directly, so the lineup can grow without a
// hunt through this file for stale mentions of only the first two apps.
function appNameList(lang) {
  const names = apps.map((app) => appName(app, lang));
  if (names.length === 1) return names[0];
  if (lang === "zh") return names.slice(0, -1).join("、") + " 与 " + names[names.length - 1];
  if (names.length === 2) return names.join(" and ");
  return names.slice(0, -1).join(", ") + ", and " + names[names.length - 1];
}

// A plain "Name: kind" label list reads as a spec sheet, not a sentence. This
// builds a real sentence per app instead, joined like the original two-app
// copy ("X is a video player for iPhone and iPad; Y is ..."), so it still
// reads naturally however many apps are in content/apps.mjs.
function appKindSummary(lang) {
  if (lang === "zh") {
    return apps
      .map((app) => appName(app, "zh") + " 是 " + app.platform.split(" · ").join(" 与 ") + " " + app.kind.zh)
      .join("；");
  }
  return apps
    .map((app) => {
      const article = /^[aeiou]/i.test(app.kind.en) ? "an" : "a";
      const kindLower = app.kind.en.charAt(0).toLowerCase() + app.kind.en.slice(1);
      const platformText = app.platform.split(" · ").join(" and ");
      return app.name + " is " + article + " " + kindLower + " for " + platformText;
    })
    .join("; ");
}

function navLink(key, href, active) {
  const current = key === active ? ' aria-current="page" class="active"' : "";
  return '<a href="' + href + '"' + current + ">" + bi(ui[key].zh, ui[key].en) + "</a>";
}

function header(active) {
  return (
    '<header class="site-header">' +
      '<a class="brand" href="/" aria-label="Michael Silvester home">' +
        '<span class="brand-mark">MS</span><span class="brand-name">Michael Silvester</span>' +
      "</a>" +
      '<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav">' +
        '<span class="lang-copy lang-zh">菜单</span><span class="lang-copy lang-en">Menu</span>' +
      "</button>" +
      '<nav class="site-nav" id="site-nav" aria-label="Primary navigation">' +
        navLink("home", "/", active) +
        navLink("journal", "/journal/", active) +
        navLink("apps", "/apps/", active) +
        navLink("about", "/about/", active) +
      "</nav>" +
      '<div class="header-tools">' +
        '<button class="icon-button theme-toggle" type="button" aria-label="切换深浅色 / Toggle theme"><span aria-hidden="true">◐</span></button>' +
        '<button class="language-toggle" type="button" aria-label="切换语言 / Switch language"><span class="lang-zh">EN</span><span class="lang-en">中</span></button>' +
      "</div>" +
    "</header>"
  );
}

function footer(active) {
  const year = new Date().getFullYear();
  // Keep footer navigation aligned with header labels and bilingual consistency: Journal -> App -> About.
  // The footer always links to the OTHER three top-level sections (out of
  // Home / Journal / Apps / About): whichever section is active (and its
  // subpages, which share the same active key) hides its own link since
  // the header nav already covers it.
  const footerNavItems = [
    { key: "home", href: "/", zh: "首页", en: "Home" },
    { key: "journal", href: "/journal/", zh: "文章", en: "Journal" },
    { key: "apps", href: "/apps/", zh: "App", en: "Apps" },
    { key: "about", href: "/about/", zh: "关于", en: "About" },
  ];
  const footerLinks = footerNavItems
    .filter((item) => item.key !== active)
    .map((item) => '<a href="' + item.href + '">' + bi(item.zh, item.en) + "</a>")
    .join("");
  return (
    '<footer class="site-footer">' +
      '<div><div class="footer-name">Michael Silvester</div>' +
        bi("专注 Apple 生态，分享 App 功能、使用指南与开发动态。", "Focused on the Apple ecosystem, sharing app features, usage guides, and development updates.", "p") +
      "</div>" +
      '<div class="footer-links">' + footerLinks + "</div>" +
      '<p class="copyright">© ' + year + " Michael Silvester</p>" +
    "</footer>"
  );
}

function pageDocument({
  titleZh,
  titleEn,
  descriptionZh,
  descriptionEn,
  path,
  active,
  content,
  bodyClass = "",
  ogType = "website",
  publishedTime,
  structuredData,
}) {
  const canonical = site.url + (path === "/" ? "" : path);
  // The site renders both languages into every static page (see bi()) and
  // toggles visibility client-side via [data-lang], including from a ?lang=
  // query param read before paint. There is no separate URL per language, so
  // hreflang points both variants at the same path. English is now the
  // default render, so the bare URL (and x-default) represent English, and
  // the Chinese variant lives at ?lang=zh.
  const zhHref = canonical + (canonical.includes("?") ? "&lang=zh" : "?lang=zh");
  const title = titleEn === "Michael Silvester" ? titleEn : titleEn + " — Michael Silvester";
  const socialTitle = titleZh === titleEn ? titleEn : titleEn + " / " + titleZh;
  // Read an explicit URL language before CSS paints; it must override a saved device preference.
  // Also sync <html lang> so it matches whichever language actually renders,
  // instead of always claiming one language even when the other copy is shown.
  const bootScript = "try{const p=new URLSearchParams(location.search).get('lang');const l=p==='en'||p==='zh'?p:localStorage.getItem('ms-language');if(l){document.documentElement.dataset.lang=l;document.documentElement.lang=l==='zh'?'zh-CN':'en';}const t=localStorage.getItem('ms-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}";
  const articleMeta = ogType === "article" && publishedTime
    ? '<meta property="article:published_time" content="' + publishedTime + '">' +
      '<meta property="article:author" content="' + escapeHtml(site.author) + '">'
    : "";
  const jsonLd = structuredData
    ? '<script type="application/ld+json">' + JSON.stringify(structuredData) + "</script>"
    : "";
  return (
    "<!doctype html>" +
    '<html lang="en" data-lang="en">' +
    "<head>" +
      '<meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="theme-color" content="#f3f0e8">' +
      "<title>" + escapeHtml(title) + "</title>" +
      '<meta name="description" content="' + escapeHtml(descriptionEn) + '">' +
      '<link rel="canonical" href="' + canonical + '">' +
      '<link rel="alternate" hreflang="en" href="' + canonical + '">' +
      '<link rel="alternate" hreflang="zh-CN" href="' + zhHref + '">' +
      '<link rel="alternate" hreflang="x-default" href="' + canonical + '">' +
      '<meta property="og:type" content="' + ogType + '">' +
      '<meta property="og:title" content="' + escapeHtml(socialTitle) + '">' +
      '<meta property="og:description" content="' + escapeHtml(descriptionEn) + '">' +
      '<meta property="og:url" content="' + canonical + '">' +
      '<meta property="og:image" content="' + site.url + '/og.png">' +
      '<meta property="og:locale" content="en_US">' +
      '<meta property="og:locale:alternate" content="zh_CN">' +
      articleMeta +
      '<meta name="twitter:card" content="summary_large_image">' +
      '<link rel="alternate" type="application/rss+xml" title="Michael Silvester RSS" href="/rss.xml">' +
      '<link rel="manifest" href="/site.webmanifest">' +
      '<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 64 64%22><rect width=%2264%22 height=%2264%22 rx=%2214%22 fill=%22%23151515%22/><text x=%2232%22 y=%2241%22 text-anchor=%22middle%22 font-size=%2226%22 fill=%22%23c8ff3d%22 font-family=%22Arial%22>MS</text></svg>">' +
      '<link rel="stylesheet" href="' + versionedAsset("/assets/styles.css") + '">' +
      jsonLd +
      "<script>" + bootScript + "</script>" +
    "</head>" +
    '<body class="' + bodyClass + '">' +
      '<a class="skip-link" href="#content">' + bi("跳到正文", "Skip to content") + "</a>" +
      '<div class="page-shell">' + header(active) + '<main id="content">' + content + "</main>" + footer(active) + "</div>" +
      '<script src="' + versionedAsset("/assets/site.js") + '" defer></script>' +
    "</body></html>"
  );
}

function visual(app, compact = false) {
  const compactClass = compact ? " compact" : "";
  if (app.slug === "primeplayer") {
    return (
      '<div class="product-visual primeplayer-visual' + compactClass + '" aria-hidden="true">' +
        '<div class="player-top"><span></span><span></span><span></span><b>PrimePlayer</b></div>' +
        '<div class="player-scene"><i class="sun"></i><i class="ridge ridge-one"></i><i class="ridge ridge-two"></i></div>' +
        '<div class="player-controls"><span class="play">▶</span><span class="timeline"><i></i></span><span>01:24</span></div>' +
      "</div>"
    );
  }
  if (app.slug === "arcula") {
    // 用抽象相册展示本地保险箱，不把它渲染成默认的 macOS 桌面。
    return (
      '<div class="product-visual arcula-visual' + compactClass + '" aria-hidden="true">' +
        '<div class="arcula-vault"><div class="arcula-vault-heading"><strong>Arcula</strong><span>● ● ●</span></div>' +
        '<div class="arcula-photo-grid"><i></i><i></i><i></i><i></i><i></i><i></i></div>' +
        '<div class="arcula-seal"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>' +
        bi("本地加密", "Encrypted on device") + '</div></div>' +
      '</div>'
    );
  }
  if (app.slug === "diple") {
    // Diple is an iPhone/iPad editor, so its preview uses a document workspace
    // instead of the desktop chrome shared by the macOS products below.
    return (
      '<div class="product-visual diple-visual' + compactClass + '" aria-hidden="true">' +
        '<div class="diple-device"><div class="diple-status"><span>9:41</span><i></i><b>•••</b></div>' +
        '<div class="diple-nav"><span>‹</span><strong>Diple</strong><b>•••</b></div>' +
        '<div class="diple-editor"><small># PRODUCT NOTES</small><h4>Write with focus.</h4><p>Markdown stays clear while preview and source remain one tap away.</p>' +
        '<ul><li><i></i> Local documents</li><li><i></i> Nested folders</li><li><i></i> Protected writing</li></ul></div>' +
        '<div class="diple-toolbar"><span>B</span><em>I</em><code>&lt;/&gt;</code><b>☰</b><i>＋</i></div></div>' +
      "</div>"
    );
  }
  if (app.slug === "sudopalace") {
    // 使用随 App 打包的简单关卡展示棋盘；0 表示空格，宫格边界由 CSS 加粗。
    const puzzle = "250360198300090020001245307002870030708936000000001870065010283007053906039682705";
    const cells = Array.from(puzzle, (digit) => '<span>' + (digit === "0" ? "" : digit) + '</span>').join("");
    return (
      '<div class="product-visual sudopalace-visual' + compactClass + '" aria-hidden="true">' +
        '<div class="sudopalace-game"><div class="sudopalace-heading"><strong>' + renderAppName(app) + '</strong><span>★ ★ ★</span></div>' +
        '<div class="sudopalace-board">' + cells + '</div></div>' +
        '<div class="sudopalace-overview"><div class="sudopalace-level-count"><strong>500</strong>' +
          bi("五大难度", "Five difficulties", "span") + '</div>' +
          '<div class="sudopalace-challenge"><span>▦</span>' + bi("每日挑战", "Daily Challenge", "strong") + '</div>' +
          '<div class="sudopalace-notes">' + bi("无广告数独", "Ad-free Sudoku", "span") + '</div></div>' +
      '</div>'
    );
  }
  if (app.slug === "ashenhunters") {
    // 使用游戏现有图标展示品牌，避免为尚未上架的游戏生成 macOS 窗口。
    return '<div class="product-visual ashenhunters-visual' + compactClass + '" aria-hidden="true">' +
      '<img src="' + app.icon + '" alt="" loading="lazy">' +
      '<strong>' + renderAppName(app, true) + '</strong>' +
      bi("离线单人生存动作游戏", "Offline single-player survival", "span") + '</div>';
  }
  if (app.slug === "finnest") {
    return '<div class="product-visual finnest-visual' + compactClass + '" aria-hidden="true">' +
      '<img src="' + app.icon + '" alt="" loading="lazy"></div>';
  }
  // Remaining Mac apps share desktop chrome with their own product name.
  return (
    '<div class="product-visual magicdesk-visual' + compactClass + '" aria-hidden="true">' +
      '<div class="desktop-menu"><b>●</b><span>' + app.name + '</span><span>File</span><span>Edit</span><i>09:41</i></div>' +
      '<div class="desktop-sky"><span class="cloud cloud-one"></span><span class="cloud cloud-two"></span><i class="mountain mountain-one"></i><i class="mountain mountain-two"></i></div>' +
      '<div class="desktop-dock"><span></span><span></span><span></span><span></span></div>' +
    "</div>"
  );
}

// An app's "view item" badge (article cards, post kicker) shows a small
// glyph so iOS/iPadOS apps and macOS apps read as visually distinct at a
// glance, without inventing a new color language on top of each app's own
// accent color.
function appPlatformType(app) {
  return app.platform.indexOf("macOS") !== -1 ? "mac" : "ios";
}

function appPlatformBadge(app) {
  const type = appPlatformType(app);
  const icon = type === "mac"
    ? '<svg class="platform-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="9" rx="1.2"/><path d="M5.5 14h5M8 11.5V14"/></svg>'
    : '<svg class="platform-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="1.5" width="8" height="13" rx="1.6"/><path d="M6.5 12.3h3"/></svg>';
  return icon + '<span>' + renderAppName(app) + "</span>";
}

function articleCard(post, large = false, sourceApp = "") {
  const app = apps.find((item) => item.slug === post.app);
  const category = articleCategory(post);
  return (
    '<article class="article-card' + (large ? " article-card-large" : "") + '" data-category="' + post.category + '" data-app="' + post.app + '">' +
      '<div class="article-card-top"><a class="eyebrow article-category" href="' + journalFilterUrl("category", post.category) + '">' + bi(category.zh, category.en) + "</a>" +
        (app ? '<a class="article-app platform-' + appPlatformType(app) + '" href="' + journalFilterUrl("app", app.slug) + '">' + appPlatformBadge(app) + "</a>" : "") +
      "</div>" +
      '<a class="article-card-link" href="' + postUrl(post, sourceApp) + '" aria-label="' + escapeHtml(post.titleText.zh) + '">' +
        renderPostText(post.titleText, "h3", "article-title") +
        renderPostText(post.excerptText, "p", "article-excerpt") +
        '<div class="article-meta"><time datetime="' + post.published.isoValue + '">' + post.published.display + "</time>" +
          '<span>' + bi(post.readingTime.zh, post.readingTime.en) + '</span><span class="round-arrow">↗</span></div>' +
      "</a>" +
    "</article>"
  );
}

function appCard(app) {
  return (
    '<article class="app-card app-' + app.accent + '">' +
      '<div class="app-card-copy"><div class="app-card-head"><span class="app-icon">' + (app.icon ? '<img src="' + app.icon + '" alt="" loading="lazy">' : app.monogram) + '</span><span class="eyebrow">' +
        bi(app.kind.zh, app.kind.en) + "</span></div>" +
        '<h3>' + renderAppName(app) + "</h3>" +
        bi(app.tagline.zh, app.tagline.en, "p", "app-tagline") +
        bi(app.description.zh, app.description.en, "p", "app-description") +
        '<a class="text-link" href="/apps/' + app.slug + '/">' + bi(ui.exploreApp.zh, ui.exploreApp.en) + " <span>↗</span></a>" +
      "</div>" + visual(app, true) +
    "</article>"
  );
}

function homePage(posts) {
  const featured = posts.filter((post) => post.featured).slice(0, 2);
  // Repeat complete app cycles so either side stays filled even on ultrawide screens.
  const tickerApps = Array.from({ length: 16 }, () => apps.map((app) =>
    '<span>' + escapeHtml(app.name.toUpperCase()) + '</span><i>✦</i>'
  ).join('')).join('');
  const content =
    '<section class="hero section">' +
      '<div class="hero-copy"><span class="eyebrow">' + bi("设计 · 开发 · 记录", "Design · Build · Notes") + "</span>" +
        bi("专注 Apple 生态，<br>探索 App 的<br><em>功能与体验。</em>", "Apple ecosystem,<br><em>app features<br class=\"br-narrow\"> &amp; experience.</em>", "h1") +
        bi("这里发布由本站开发者设计开发的 macOS 与 iOS App，提供功能介绍、使用指南、版本更新与开发日志。", "This site publishes macOS and iOS apps designed and built by its developer, with feature overviews, usage guides, release updates, and development notes.", "p", "hero-intro") +
        '<div class="hero-actions"><a class="button button-dark" href="/journal/">' + bi("开始阅读", "Start reading") + ' <span>↗</span></a>' +
          '<a class="button button-ghost" href="/apps/">' + bi("探索 App", "Explore apps") + "</a></div>" +
      "</div>" +
      // The stage only ever spotlights the first two apps in content/apps.mjs;
      // that is a deliberate, fixed two-card layout, not an exhaustive list.
      '<div class="hero-stage" aria-label="App previews">' +
        '<div class="stage-note"><span class="stage-note-dot" aria-hidden="true"></span>' + bi("持续开发中", "Developing") + "</div>" +
        '<div class="stage-card stage-prime">' + visual(apps[0], true) + "</div>" +
        '<div class="stage-card stage-magic">' + visual(apps[1], true) + "</div>" +
      "</div>" +
    "</section>" +
    '<section class="ticker" aria-hidden="true"><div class="ticker-row">' +
      '<div class="ticker-side ticker-side-left"><div class="ticker-track">' + tickerApps + '</div></div>' +
      '<div class="ticker-label">' + bi("APP 功能与开发记录", "APP FEATURES & DEVELOPMENT") + '</div>' +
      '<div class="ticker-side"><div class="ticker-track"><i>✦</i>' + tickerApps + '</div></div>' +
    '</div></section>' +
    '<section class="section latest-section"><div class="section-heading"><div><span class="section-number">01</span>' +
      bi("最近文章", "Latest writing", "h2") + "</div><a class=\"text-link\" href=\"/journal/\">" + bi(ui.allWriting.zh, ui.allWriting.en) + " <span>↗</span></a></div>" +
      '<div class="article-grid">' + featured.map((post) => articleCard(post, true)).join("") + "</div></section>" +
    '<section class="section apps-section"><div class="section-heading"><div><span class="section-number">02</span>' +
      bi("App 一览", "App overview", "h2") + "</div><a class=\"text-link\" href=\"/apps/\">" + bi(ui.allApps.zh, ui.allApps.en) + " <span>↗</span></a></div>" +
      '<div class="app-grid">' + apps.map(appCard).join("") + "</div></section>" +
    '<section class="section manifesto"><span class="manifesto-mark">✦</span>' +
      bi("为 iPhone、iPad 与 Mac<br>打造的 App。", "Apps built for<br>iPhone, iPad, and Mac.", "h2") +
      '<p>FEATURES · GUIDES · DEVELOPMENT</p>' +
      '<p class="view-counter manifesto-views" data-slug="home" hidden>' +
        bi('<b class="view-counter-count"></b> 次访问', '<b class="view-counter-count"></b> visits') +
      "</p></section>";

  return pageDocument({
    titleZh: "Michael Silvester",
    titleEn: "Michael Silvester",
    descriptionZh: "Michael Silvester 的博客与 App 展示，介绍 " + appNameList("zh") + " 的功能、使用方式与开发记录。",
    descriptionEn: "Michael Silvester's blog and app showcase for " + appNameList("en") + " features, guides, and development notes.",
    path: "/",
    active: "home",
    content,
    bodyClass: "home-page",
    structuredData: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Michael Silvester",
      url: site.url,
      inLanguage: ["zh-CN", "en"],
    },
  });
}

function journalPage(posts) {
  const appFilters = [["all", "全部", "All"], ...apps.map((app) => [app.slug, appName(app, "zh"), appName(app, "en")])];
  const usedCategories = Array.from(new Set(posts.map((post) => post.category)))
    .map((key) => [key, articleCategories[key]?.zh, articleCategories[key]?.en])
    .filter((item) => item[1] && item[2]);
  const filterButtons = (items, firstActive = false, group = "") => items.map((item, index) =>
    '<button type="button" data-filter="' + item[0] + '"' + (group ? ' data-filter-group="' + group + '"' : "") + (firstActive && index === 0 ? ' class="active"' : "") + ">" + bi(item[1], item[2]) + "</button>"
  ).join("");
  const filterGroup = (labelZh, labelEn, items, panelId, firstActive = false, group = "") =>
    '<div class="filter-group"><span class="filter-label">' + bi(labelZh, labelEn) + "</span>" +
      '<div class="filter-options" id="' + panelId + '">' + filterButtons(items, firstActive, group) + "</div></div>";
  const content =
    '<section class="page-intro section"><span class="eyebrow">JOURNAL / ' + bi("文章", "Writing") + "</span>" +
      bi("功能介绍、使用指南与<br><em>开发日志。</em>", "Feature overviews, usage guides,<br><em>and development logs.</em>", "h1") +
      bi("了解 " + appNameList("zh") + " 的功能与用法，查看版本更新，阅读设计与开发过程中的记录。", "Learn about the features and usage of " + appNameList("en") + ", check release updates, and read notes from the design and development process.", "p") +
    "</section>" +
    '<section class="section journal-listing"><div class="filter-bar" role="group" aria-label="Article filters">' +
      filterGroup("查看", "View", appFilters, "app-filter-options", true, "app") +
      filterGroup("文章分类", "Categories", usedCategories, "category-filter-options", false, "category") +
    '</div><div class="journal-grid">' + posts.map((post) => articleCard(post)).join("") + "</div>" +
      '<p class="empty-state" hidden>' + bi("这个分类里还没有文章。", "No articles in this category yet.") + "</p></section>";

  return pageDocument({
    titleZh: "文章",
    titleEn: "Journal",
    descriptionZh: appNameList("zh") + " 的功能说明、使用方式和开发记录。",
    descriptionEn: "Feature descriptions, usage guides, and development notes for " + appNameList("en") + ".",
    path: "/journal/",
    active: "journal",
    content,
    bodyClass: "journal-page",
  });
}

function adjacentPostLink(target, direction, sourceApp = "") {
  const previous = direction === "previous";
  return (
    '<a class="post-nav-link post-nav-' + direction + '" href="' + postUrl(target, sourceApp) + '">' +
      '<span class="post-nav-label">' + bi(previous ? "上一篇" : "下一篇", previous ? "Previous article" : "Next article") + "</span>" +
      renderPostText(target.titleText, "h3", "post-nav-title") +
      '<span class="post-nav-arrow" aria-hidden="true">' + (previous ? "←" : "→") + "</span>" +
    "</a>"
  );
}

function postNavigation(post, posts, sourceApp = "") {
  const position = posts.indexOf(post);
  // Use the displayed list order, including pinned articles. Keep the source
  // on each hop so refreshing or opening a neighbor in a new tab retains it.
  const previous = position > 0 ? posts[position - 1] : null;
  const next = position >= 0 && position < posts.length - 1 ? posts[position + 1] : null;
  return '<nav class="post-navigation" aria-label="上一篇和下一篇 / Previous and next articles">' +
    (previous ? adjacentPostLink(previous, "previous", sourceApp) : '<div class="post-nav-empty" aria-hidden="true"></div>') +
    (next ? adjacentPostLink(next, "next", sourceApp) : '<div class="post-nav-empty" aria-hidden="true"></div>') +
    '</nav>';
}

// Rounded hand and cuff retain their detail at 32px. Only the hand fills
// when liked; the cuff stays open so the silhouette remains easy to read.
function likeIcon() {
  return (
    '<svg class="like-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" focusable="false">' +
      '<path d="M8 10.5c2-1.6 3.3-3.5 3.8-6.2a1.4 1.4 0 0 1 2.7-.1c.4 1.4.2 3-.3 4.8h4a2.5 2.5 0 0 1 2.4 3.1l-1.2 4.8a3 3 0 0 1-2.9 2.3h-5c-1.3 0-2.5-.4-3.5-1.1Z"/>' +
      '<rect x="2.5" y="10" width="5.5" height="10" rx="1.6" fill="none"/>' +
    "</svg>"
  );
}

function postPage(post, allPosts) {
  const app = apps.find((item) => item.slug === post.app);
  const category = articleCategory(post);
  const kickerShapeClass = app ? " platform-" + appPlatformType(app) : "";
  const content =
    '<article class="post"><header class="post-header section"><a class="back-link" href="/journal/">← ' + bi("所有文章", "All writing") + "</a>" +
      '<div class="post-kicker"><a class="post-kicker-category' + kickerShapeClass + '" href="' + journalFilterUrl("category", post.category) + '">' + bi(category.zh, category.en) + "</a>" +
        (app ? '<a class="platform-' + appPlatformType(app) + '" href="' + journalFilterUrl("app", app.slug) + '">' + appPlatformBadge(app) + "</a>" : "") +
      "</div>" +
      renderPostText(post.titleText, "h1", "post-title") +
      renderPostText(post.excerptText, "p", "post-deck") +
    '</header><div class="post-rule"></div><div class="post-layout section"><aside class="post-author"><div class="post-byline"><div class="avatar">MS</div>' +
      '<div class="post-byline-text"><strong>Michael Silvester</strong>' +
        '<span class="post-byline-meta"><time datetime="' + post.published.isoValue + '">' + post.published.display + "</time> · " +
          bi(post.readingTime.zh, post.readingTime.en) +
        "</span>" +
      "</div>" +
      // View count and like button live in their own column next to the byline
      // text. On the sidebar layout it reads as one stacked block; once the
      // layout turns horizontal the column moves to the right edge (count above,
      // button below) so the name/date column stays short and level with the
      // avatar instead of being stretched by the counters.
      '<div class="post-byline-stats">' +
        '<span class="view-counter" data-slug="' + escapeHtml(post.routeName) + '" hidden>' +
          bi('<b class="view-counter-count"></b> 次阅读', '<b class="view-counter-count"></b> views') +
        "</span>" +
        // Like button: shares the single counter request with the view counter
        // above, so both reveal together once the Worker answers. Hidden until
        // then, and a failed request leaves no dead control in the byline.
        '<button class="like-button" type="button" data-slug="' + escapeHtml(post.routeName) + '" aria-pressed="false" hidden>' +
          likeIcon() +
          '<span class="like-label">' + bi("赞", "Like") + "</span>" +
          '<b class="like-count">0</b>' +
        "</button>" +
      "</div>" +
      '</div></aside><div class="post-body">' +
      bi(markdownToHtml(post.bodyZh), markdownToHtml(post.bodyEn), "div", "prose") + "</div>" +
    "</div></article>" +
    (app ? '<section class="section related-app"><div class="related-app-copy"><span class="eyebrow">' + bi("文中提到", "Mentioned in this story") + "</span><h2>" + renderAppName(app) + "</h2>" +
      bi(app.description.zh, app.description.en, "p") + '<a class="button button-dark" href="/apps/' + app.slug + '/">' + bi("查看 App 信息", "View app details") + " ↗</a></div>" + visual(app, true) + "</section>" : "") +
    '<section class="section more-writing"><div class="section-heading"><div><span class="section-number">→</span>' + bi("继续阅读", "Keep reading", "h2") +
      '</div></div>' + postNavigation(post, allPosts) + '</section>' +
    // Inert templates keep the default article URL/canonical shared, while
    // allowing an explicit App entry point to select its own navigation.
    (app ? '<template data-post-app="' + app.slug + '">' +
      '<a class="back-link" href="/apps/' + app.slug + '/">← ' + bi("App 主页", "App home") + '</a>' +
      postNavigation(post, postsForApp(allPosts, app.slug), app.slug) + '</template>' : "");

  const postCanonical = site.url + postUrl(post);
  return pageDocument({
    titleZh: post.titleText.zh,
    titleEn: post.titleText.en,
    descriptionZh: post.excerptText.zh,
    descriptionEn: post.excerptText.en,
    path: postUrl(post),
    active: "journal",
    content,
    bodyClass: "post-page",
    ogType: "article",
    publishedTime: post.published.isoValue,
    structuredData: {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: post.titleText.en,
      alternativeHeadline: post.titleText.zh,
      description: post.excerptText.en,
      datePublished: post.published.isoValue,
      dateModified: post.published.isoValue,
      inLanguage: "en",
      image: site.url + "/og.png",
      url: postCanonical,
      mainEntityOfPage: { "@type": "WebPage", "@id": postCanonical },
      author: { "@type": "Person", name: site.author, url: site.url },
      publisher: { "@type": "Person", name: site.author, url: site.url },
    },
  });
}

function appsPage() {
  const content =
    '<section class="page-intro apps-intro section"><span class="eyebrow">APPS / ' + bi("作品", "Software") + "</span>" +
      bi("为 iPhone、iPad 与 Mac<br><em>打造的 App。</em>", "Apps built for<br><em>iPhone, iPad, and Mac.</em>", "h1") +
      bi("从视频播放、动态壁纸到图片处理与文字写作，探索适合你的 App，了解功能详情与使用方式。", "From video playback and live wallpapers to image editing and writing, explore the app that fits you and learn about its features and usage.", "p") +
    '</section><section class="section app-showcase-list">' + apps.map((app, index) =>
      '<article class="app-showcase app-' + app.accent + '"><div class="app-showcase-copy"><div class="app-index">0' + (index + 1) + "</div>" +
        '<div class="app-title-row"><span class="app-icon">' + (app.icon ? '<img src="' + app.icon + '" alt="" loading="lazy">' : app.monogram) + "</span><div><span class=\"eyebrow\">" + bi(app.kind.zh, app.kind.en) + "</span><h2>" + renderAppName(app) + "</h2></div></div>" +
        bi(app.tagline.zh, app.tagline.en, "p", "app-tagline") + bi(app.description.zh, app.description.en, "p", "app-description") +
        '<ul class="feature-pills">' + app.features.map((feature) => "<li>" + bi(feature.zh, feature.en) + "</li>").join("") + "</ul>" +
        '<a class="button button-dark" href="/apps/' + app.slug + '/">' + bi("进入 App 页面", "Open app page") + " <span>↗</span></a></div>" +
        '<div class="app-showcase-visual">' + visual(app) + "</div></article>"
    ).join("") + "</section>";

  return pageDocument({
    titleZh: "App",
    titleEn: "Apps",
    descriptionZh: "Michael Silvester 的 App：" + appKindSummary("zh") + "。",
    descriptionEn: "Michael Silvester's apps — " + appKindSummary("en") + ".",
    path: "/apps/",
    active: "apps",
    content,
    bodyClass: "apps-page",
  });
}

// apps.apple.com without a region segment can resolve to the visitor's own
// App Store account/IP region, which skews toward the US store even when the
// page is being read in Chinese; force the China storefront for zh and leave
// the configured URL (Apple's own region auto-detection) for en.
function appStoreUrlForLocale(url, locale) {
  if (locale !== "zh") return url;
  return url.replace("https://apps.apple.com/app/", "https://apps.apple.com/cn/app/");
}

function appDownloadAction(app) {
  if (app.appStore) {
    // App Store 地址必须来自内容配置；新窗口属性可避免外部页面控制本站标签页。
    const ariaLabelZh = escapeHtml(appName(app, "zh") + " App Store");
    const ariaLabelEn = escapeHtml(appName(app, "en") + " App Store");
    const zhUrl = appStoreUrlForLocale(app.appStore.url, "zh");
    const enUrl = appStoreUrlForLocale(app.appStore.url, "en");
    return (
      '<span class="lang-copy lang-zh"><a class="button button-dark" href="' + zhUrl +
        '" target="_blank" rel="noopener noreferrer" aria-label="' + ariaLabelZh + '">' +
        app.appStore.label.zh + " ↗</a></span>" +
      '<span class="lang-copy lang-en"><a class="button button-dark" href="' + enUrl +
        '" target="_blank" rel="noopener noreferrer" aria-label="' + ariaLabelEn + '">' +
        app.appStore.label.en + " ↗</a></span>"
    );
  }

  return '<a class="button button-dark" href="' + app.download + '">' +
    bi("下载即将开放", "Download coming soon") + "</a>";
}

function appPage(app, posts) {
  const appPosts = postsForApp(posts, app.slug);
  const content =
    '<section class="app-hero section app-' + app.accent + '"><div class="app-hero-copy"><a class="back-link" href="/apps/">← ' + bi("所有 App", "All apps") + "</a>" +
      '<div class="app-title-row"><span class="app-icon app-icon-large">' + (app.icon ? '<img src="' + app.icon + '" alt="" loading="lazy">' : app.monogram) + "</span><div><span class=\"eyebrow\">" + bi(app.kind.zh, app.kind.en) + "</span><h1>" + renderAppName(app, true) + "</h1></div></div>" +
      bi(app.tagline.zh, app.tagline.en, "p", "app-hero-tagline") + bi(app.description.zh, app.description.en, "p", "app-hero-description") +
      '<div class="app-hero-actions"' + (app.appStore ? "" : ' id="download-coming-soon"') + ">" + appDownloadAction(app) + '<span class="status-dot">' + bi(app.status.zh, app.status.en) + "</span></div>" +
    '</div><div class="app-hero-visual">' + visual(app) + "</div></section>" +
    '<section class="app-facts"><div><span>' + bi("平台", "Platform") + "</span><strong>" + app.platform + "</strong></div><div><span>" +
      bi("版本", "Version") + "</span><strong>" + app.version + "</strong></div><div><span>" + bi("系统要求", "Requires") + "</span><strong>" + app.system + "</strong></div></section>" +
    '<section class="section app-features"><div class="section-heading"><div><span class="section-number">01</span>' + bi("核心特点", "Highlights", "h2") +
      '</div></div><div class="feature-grid' + (app.features.length === 6 ? ' feature-grid-six' : '') + '">' + app.features.map((feature, index) => '<div class="feature-item"><span>0' + (index + 1) + "</span><h3>" + bi(feature.zh, feature.en) + "</h3></div>").join("") + "</div></section>" +
    '<section class="section app-story"><div><span class="section-number">02</span>' + bi("功能概览", "How it works", "h2") + "</div><div>" +
      bi(app.story.zh, app.story.en, "p") +
      '<a class="text-link" href="/about/">' + bi("了解开发者", "Meet the developer") + " ↗</a></div></section>" +
    '<section class="section app-writing"><div class="section-heading"><div><span class="section-number">03</span>' + bi("相关文章", "Related writing", "h2") +
      '</div><a class="text-link" href="/journal/">' + bi(ui.allWriting.zh, ui.allWriting.en) + ' ↗</a></div><div class="article-grid">' +
      (appPosts.length ? appPosts.map((post) => articleCard(post, false, app.slug)).join("") : '<p class="empty-state">' + bi("文章正在准备中。", "Writing is on the way.") + "</p>") +
    "</div></section>";

  return pageDocument({
    titleZh: appName(app, "zh", true) + " — " + app.kind.zh,
    titleEn: app.name + " — " + app.kind.en,
    descriptionZh: app.description.zh,
    descriptionEn: app.description.en,
    path: "/apps/" + app.slug + "/",
    active: "apps",
    content,
    bodyClass: "app-detail-page",
  });
}

function aboutPage() {
  const content =
    '<section class="about-hero section"><span class="eyebrow about-page-label">ABOUT / ' + bi("关于", "About") + "</span>" +
      '<div class="about-portrait" aria-hidden="true"><span>MS</span><i></i><b>MICHAEL<br>SILVESTER</b></div>' +
      '<div class="about-intro">' + bi("关于本站", "About This Site", "h1") +
        bi("专注 Apple 生态，汇集 macOS 与 iOS App 的产品信息、使用指南与开发动态。", "Focused on the Apple ecosystem, bringing together product information, usage guides, and development updates for macOS and iOS apps.", "p", "about-lead") +
      "</div></section>" +
    '<section class="section about-story"><div><span class="section-number">01</span>' + bi("本站 App", "The apps on this site", "h2") + "</div><div class=\"about-prose\">" +
      bi("本站展示由本站开发者设计开发的 App，涵盖视频播放、动态壁纸、图片处理、Markdown 写作、私密相册与数独游戏。", "This site presents apps designed and built by its developer, spanning video playback, live wallpapers, image editing, Markdown writing, private photo storage, and Sudoku.", "p") +
      bi(appKindSummary("zh") + "。", appKindSummary("en") + ".", "p") +
      bi("你可以在这里了解各款 App 的功能与使用方式，查看版本更新，以及设计和开发过程中的记录。", "Here you can learn about each app's features and usage, check release updates, and read notes from the design and development process.", "p") +
    "</div></section>" +
    '<section class="values"><div class="section"><div class="section-heading"><div><span class="section-number">02</span>' + bi("站点内容", "What you will find", "h2") +
      '</div></div><div class="value-grid"><div><span>01</span>' + bi("App 信息", "App details", "h3") + bi("查看各款 App 的功能、适用平台与系统要求。", "View each app's features, supported platforms, and system requirements.", "p") +
      '</div><div><span>02</span>' + bi("使用指南", "Usage guides", "h3") + bi("了解功能用法、操作步骤与常见问题。", "Learn how features work, step-by-step instructions, and common questions.", "p") +
      '</div><div><span>03</span>' + bi("更新与开发日志", "Updates & development log", "h3") + bi("查看版本变化、新增功能与开发记录。", "See version changes, new features, and development notes.", "p") +
      "</div></div></div></section>" +
    '<section class="section contact-section"><span class="eyebrow">CONTACT</span>' +
      bi("使用中遇到问题，或有功能建议？", "Running into an issue, or have a feature suggestion?", "h2") +
      bi("欢迎通过电子邮件反馈问题、提出建议或交流使用体验。", "Feel free to reach out by email to report issues, share suggestions, or talk about your experience using the apps.", "p") +
      '<div><a class="button button-dark" href="mailto:' + site.email + '">' + bi("联系开发者", "Contact developer") + "</a></div></section>";

  return pageDocument({
    titleZh: "关于",
    titleEn: "About",
    descriptionZh: "关于 Michael Silvester，以及 " + appNameList("zh") + " 的基本信息。",
    descriptionEn: "About Michael Silvester, " + appNameList("en") + ".",
    path: "/about/",
    active: "about",
    content,
    bodyClass: "about-page",
  });
}

function notFoundPage() {
  const content =
    '<section class="not-found section"><span>404</span>' + bi("这一页走远了。", "This page wandered off.", "h1") +
    bi("回到首页，或者去看看最近写下的内容。", "Head home, or browse the latest writing.", "p") +
    '<a class="button button-dark" href="/">' + bi("返回首页", "Back home") + " ↗</a></section>";
  return pageDocument({
    titleZh: "页面未找到",
    titleEn: "Page not found",
    descriptionZh: "页面未找到。",
    descriptionEn: "Page not found.",
    path: "/404.html",
    active: "",
    content,
    bodyClass: "not-found-page",
  });
}

async function writeRoute(route, html) {
  const destination = route === "/" ? join(output, "index.html") : join(output, route, "index.html");
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, html);
}

// Keep the generator dependency-free and compatible with the local Node 14
// installation; fs.promises.cp is only available in newer Node releases.
async function copyDirectory(source, destination) {
  await mkdir(destination, { recursive: true });
  const entries = await readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    const from = join(source, entry.name);
    const to = join(destination, entry.name);
    if (entry.isDirectory()) await copyDirectory(from, to);
    else if (entry.isFile()) await copyFile(from, to);
  }
}

async function buildFeeds(posts) {
  const urls = ["/", "/journal/", "/apps/", "/about/"]
    .concat(apps.map((app) => "/apps/" + app.slug + "/"))
    .concat(posts.map(postUrl));
  const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((path) => "  <url><loc>" + site.url + (path === "/" ? "" : path) + "</loc></url>").join("\n") + "\n</urlset>";
  await writeFile(join(output, "sitemap.xml"), sitemap);

  const rss = '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Michael Silvester</title><link>' +
    site.url + '</link><description>Product, design, and app development.</description>' +
    posts.map((post) => "<item><title>" + escapeHtml(post.titleText.zh) + "</title><link>" + site.url + postUrl(post) +
      "</link><guid>" + site.url + postUrl(post) + "</guid><pubDate>" + new Date(post.published.isoValue).toUTCString() +
      "</pubDate><description>" + escapeHtml(post.excerptText.zh) + "</description></item>").join("") + "</channel></rss>";
  await writeFile(join(output, "rss.xml"), rss);
}

async function main() {
  // Production builds may resolve public App Store versions dynamically. Local
  // builds remain offline and use content/apps.mjs unless explicitly enabled.
  await synchronizeAppStoreVersions(apps, {
    enabled: process.env.FETCH_APP_STORE_METADATA === "1",
  });

  // dist is generated output only. Cleaning it first prevents deleted articles
  // from surviving a later deployment as stale pages.
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await copyDirectory(join(root, "public"), output);
  await writeFile(join(output, ".nojekyll"), "");

  const styles = await readFile(join(root, "public", "assets", "styles.css"));
  const script = await readFile(join(root, "public", "assets", "site.js"));
  assetVersion = createHash("sha256").update(styles).update(script).digest("hex").slice(0, 12);

  const filenames = (await readdir(join(root, "content", "posts"))).filter((name) => name.endsWith(".md"));
  const posts = [];
  for (const filename of filenames) {
    posts.push(parsePost(await readFile(join(root, "content", "posts", filename), "utf8"), filename));
  }
  posts.sort((a, b) =>
    (b.pin - a.pin) ||
    b.published.sortValue.localeCompare(a.published.sortValue) ||
    a.routeName.localeCompare(b.routeName)
  );

  await writeRoute("/", homePage(posts));
  await writeRoute("journal", journalPage(posts));
  for (const post of posts) await writeRoute("journal/" + post.routeName, postPage(post, posts));
  await writeRoute("apps", appsPage());
  for (const app of apps) await writeRoute("apps/" + app.slug, appPage(app, posts));
  await writeRoute("about", aboutPage());
  await writeFile(join(output, "404.html"), notFoundPage());
  await buildFeeds(posts);

  console.log("Built " + (posts.length + apps.length + 4) + " pages in dist/");
}

await main();
