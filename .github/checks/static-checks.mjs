// Static checks for the landing page. No dependencies: run with `node .github/checks/static-checks.mjs`.
//
// 1. Every local file the page refers to (images, videos, CSS, JS) exists.
// 2. Every Hebrew text (.he) is followed by its English partner (.en), and vice versa.
// 3. Every WhatsApp link (.wl) has both or neither of data-he / data-en, and its href carries the Hebrew message.
// 4. The CSS and JS links use the same ?v= cache-busting number, and that number was increased
//    when css/styles.css or js/main.js changed (only checked when BASE_SHA is set, as in pull requests).
//
// The JavaScript syntax check (`node --check`) and the browser tests run as separate steps.

import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = normalize(join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

const html = read("index.html");
const css = read("css/styles.css");
const errors = [];

/* 1. Local files exist ---------------------------------------------------- */

const isLocal = (url) => !/^(?:[a-z]+:|\/\/|#)/i.test(url);
const stripQuery = (url) => url.split(/[?#]/)[0];

function checkFile(url, from, line) {
  const path = stripQuery(url);
  if (!path) return;
  if (!existsSync(join(ROOT, path))) errors.push(`${from}:${line}: missing file "${path}"`);
}

for (const match of html.matchAll(/\s(?:src|href|data-video|poster)="([^"]+)"/g)) {
  if (isLocal(match[1])) checkFile(match[1], "index.html", lineOf(html, match.index));
}
for (const match of html.matchAll(/\ssrcset="([^"]+)"/g)) {
  for (const candidate of match[1].split(",")) {
    const url = candidate.trim().split(/\s+/)[0];
    if (url && isLocal(url)) checkFile(url, "index.html", lineOf(html, match.index));
  }
}
for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
  const url = match[1];
  if (isLocal(url) && !url.startsWith("data:")) {
    checkFile(join("css", url), "css/styles.css", lineOf(css, match.index));
  }
}

/* 2. Hebrew / English pairs ----------------------------------------------- */

const langTags = [...html.matchAll(/class="(?:[^"]* )?(he|en)(?: [^"]*)?"/g)];
let pairs = 0;
for (let i = 0; i < langTags.length; i++) {
  const current = langTags[i];
  const next = langTags[i + 1];
  if (current[1] === "he" && next && next[1] === "en") {
    pairs++;
    i++;
    continue;
  }
  const missing = current[1] === "he" ? "English (.en)" : "Hebrew (.he)";
  errors.push(`index.html:${lineOf(html, current.index)}: .${current[1]} text has no ${missing} partner right after it`);
}

/* 3. WhatsApp links -------------------------------------------------------- */

for (const match of html.matchAll(/<a\b[^>]*\bclass="(?:[^"]* )?wl(?: [^"]*)?"[^>]*>/g)) {
  const tag = match[0];
  const line = lineOf(html, match.index);
  const attr = (name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];
  const he = attr("data-he");
  const en = attr("data-en");
  const href = attr("href");
  // Links without data-he / data-en use the default message from js/main.js; having only one is a mistake.
  if (Boolean(he) !== Boolean(en)) errors.push(`index.html:${line}: WhatsApp link needs both data-he and data-en, or neither`);
  if (!href || !href.startsWith("https://wa.me/")) {
    errors.push(`index.html:${line}: WhatsApp link href should start with https://wa.me/`);
  } else if (he) {
    const text = new URL(href.replace(/&amp;/g, "&")).searchParams.get("text");
    if (text !== he.replace(/&amp;/g, "&")) {
      errors.push(`index.html:${line}: WhatsApp href text doesn't match data-he (visitors without JavaScript get the href)`);
    }
  }
}

/* 4. Cache busting ---------------------------------------------------------- */

const versionOf = (source, file) => {
  const match = source.match(new RegExp(`${file.replace(".", "\\.")}\\?v=(\\d+)`));
  return match ? Number(match[1]) : null;
};

const cssVersion = versionOf(html, "css/styles.css");
const jsVersion = versionOf(html, "js/main.js");
if (cssVersion === null) errors.push('index.html: link to "css/styles.css?v=N" not found');
if (jsVersion === null) errors.push('index.html: link to "js/main.js?v=N" not found');
if (cssVersion !== null && jsVersion !== null && cssVersion !== jsVersion) {
  errors.push(`index.html: styles.css?v=${cssVersion} and main.js?v=${jsVersion} should use the same number`);
}

const baseSha = process.env.BASE_SHA;
if (baseSha) {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" });
  const changed = git("diff", "--name-only", `${baseSha}...HEAD`).split("\n");
  const assetsChanged = changed.includes("css/styles.css") || changed.includes("js/main.js");
  if (assetsChanged) {
    const baseHtml = git("show", `${baseSha}:index.html`);
    const before = Math.max(versionOf(baseHtml, "css/styles.css") ?? 0, versionOf(baseHtml, "js/main.js") ?? 0);
    const after = Math.min(cssVersion ?? 0, jsVersion ?? 0);
    if (after <= before) {
      errors.push(
        `index.html: css/styles.css or js/main.js changed, so increase ?v= on both links (currently ${after}, was ${before})`,
      );
    }
  }
}

/* Report -------------------------------------------------------------------- */

if (errors.length) {
  console.error(`Static checks failed (${errors.length}):`);
  for (const error of errors) console.error("  ✗ " + error);
  process.exit(1);
}
console.log(`Static checks passed: local files exist, ${pairs} Hebrew/English pairs, WhatsApp links, ?v=${cssVersion}.`);
