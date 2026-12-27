// Browser smoke test for the landing page, using Playwright and Chromium.
// Serves the repository on a local port, then checks the main visitor journeys.
// Run with: node .github/checks/smoke-test.mjs   (needs `playwright` installed and Chromium available)

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = normalize(join(dirname(fileURLToPath(import.meta.url)), "..", ".."));
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".mp4": "video/mp4",
};

/* Static file server --------------------------------------------------------- */

const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
  const file = normalize(join(ROOT, path === "/" ? "index.html" : path));
  if (!file.startsWith(ROOT)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const BASE = `http://127.0.0.1:${server.address().port}/`;

/* Tiny test runner -------------------------------------------------------------- */

const browser = await chromium.launch();
const results = [];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

// Opens the page and records console errors, script errors and failed local requests.
async function openPage(options = {}) {
  const context = await browser.newContext({ locale: "he-IL", timezoneId: "Asia/Jerusalem", ...options });
  const page = await context.newPage();
  const problems = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push("console error: " + message.text());
  });
  page.on("pageerror", (error) => problems.push("script error: " + error.message));
  page.on("response", (response) => {
    if (response.url().startsWith(BASE) && response.status() >= 400) {
      problems.push(`HTTP ${response.status()}: ${response.url().slice(BASE.length)}`);
    }
  });
  await page.goto(BASE, { waitUntil: "load" });
  return { page, context, problems };
}

async function test(name, body) {
  try {
    await body();
    results.push({ name, ok: true });
    console.log("  ✓ " + name);
  } catch (error) {
    results.push({ name, ok: false });
    console.log("  ✗ " + name + "\n      " + error.message.split("\n")[0]);
  }
}

const whatsappText = (href) => new URL(href).searchParams.get("text");

/* Tests ---------------------------------------------------------------------------- */

console.log("Smoke test");

await test("page loads in Hebrew with no errors", async () => {
  const { page, context, problems } = await openPage();
  assert(await page.evaluate(() => document.documentElement.classList.contains("ready")), "script did not finish");
  const { lang, dir } = await page.evaluate(() => ({ lang: document.documentElement.lang, dir: document.documentElement.dir }));
  assert(lang === "he" && dir === "rtl", `expected he/rtl by default, got ${lang}/${dir}`);
  await page.waitForTimeout(300);
  assert(problems.length === 0, problems.join("; "));
  await context.close();
});

await test("language switch changes text, direction and WhatsApp messages", async () => {
  const { page, context, problems } = await openPage();
  await page.click("#lang");
  const state = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    heVisible: [...document.querySelectorAll("main .he")].some((el) => el.offsetParent !== null),
    enVisible: [...document.querySelectorAll("main .en")].some((el) => el.offsetParent !== null),
    links: [...document.querySelectorAll(".wl")].map((a) => ({ href: a.href, en: a.dataset.en })),
  }));
  assert(state.lang === "en" && state.dir === "ltr", `expected en/ltr after switching, got ${state.lang}/${state.dir}`);
  assert(state.enVisible && !state.heVisible, "English text should show and Hebrew text should be hidden");
  for (const link of state.links) {
    const text = whatsappText(link.href);
    // Links without data-en use the English default message from js/main.js.
    const ok = link.en ? text === link.en : !/[\u0590-\u05FF]/.test(text);
    assert(ok, "a WhatsApp link did not switch to its English message");
  }
  await page.reload();
  assert((await page.evaluate(() => document.documentElement.lang)) === "en", "language choice was not remembered");
  assert(problems.length === 0, problems.join("; "));
  await context.close();
});

await test("each apartment's price matches the rates shown on the page", async () => {
  const { page, context, problems } = await openPage();
  const apartments = await page.evaluate(() =>
    [...document.querySelectorAll(".apt")].map((card, index) => {
      const button = card.querySelector(".open");
      const rates = [...card.closest(".cat").querySelectorAll(".rates b")].map((b) => Number(b.textContent.replace(/\D/g, "")));
      return { index, id: Number(button && button.dataset.id), weekday: rates[0], shabbat: rates[1] };
    }),
  );
  assert(apartments.length > 0, "no apartment cards found");

  for (const apartment of apartments) {
    assert(apartment.id === apartment.index, `apartment card ${apartment.index} has data-id ${apartment.id}; they must match`);

    await page.click(`.open[data-id="${apartment.id}"]`);
    await page.click("#next"); // next month, so no date is in the past
    // First Thursday of the month → the following Sunday: Thursday + Saturday weekday nights, Friday Shabbat.
    const { thursday, sunday } = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll("#days button")];
      const first = buttons.findIndex((b) => new Date(Number(b.dataset.t)).getDay() === 4);
      return { thursday: buttons[first].dataset.t, sunday: buttons[first + 3].dataset.t };
    });
    await page.click(`#days button[data-t="${thursday}"]`);
    await page.click(`#days button[data-t="${sunday}"]`);

    const expected = 2 * apartment.weekday + apartment.shabbat;
    const summary = await page.textContent("#sum");
    const total = Number((summary.match(/([\d,]+)\s*₪/) || [])[1]?.replace(/,/g, ""));
    assert(total === expected, `apartment ${apartment.id}: expected ${expected} ₪ for 3 nights, the page shows ${total} ₪`);

    const message = whatsappText(await page.getAttribute("#mcta", "href"));
    assert(message.includes(expected.toLocaleString("en-US")), `apartment ${apartment.id}: WhatsApp message lacks the total`);
    await page.click("#mx");
    assert(await page.isHidden("#modal"), "availability window did not close");
  }
  assert(problems.length === 0, problems.join("; "));
  await context.close();
});

await test("galleries, lightbox and reviews carousel respond", async () => {
  const { page, context, problems } = await openPage();
  await page.click("#gallery .ph-grid img >> nth=0");
  assert(await page.isVisible("#lb"), "lightbox did not open");
  await page.keyboard.press("Escape");
  assert(await page.isHidden("#lb"), "lightbox did not close with Escape");

  const thumbs = page.locator(".apt .gal button");
  if ((await thumbs.count()) > 1) {
    await thumbs.nth(1).click();
    assert(await thumbs.nth(1).evaluate((el) => el.classList.contains("on")), "gallery thumbnail did not activate");
  }
  await page.click("#rnext");
  assert(problems.length === 0, problems.join("; "));
  await context.close();
});

await test("phone layout: menu opens and closes", async () => {
  const { page, context, problems } = await openPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await page.click("#burger");
  assert((await page.getAttribute("#burger", "aria-expanded")) === "true", "menu did not open");
  await page.click("#nav a >> nth=0");
  assert((await page.getAttribute("#burger", "aria-expanded")) === "false", "menu did not close after choosing a link");
  assert(problems.length === 0, problems.join("; "));
  await context.close();
});

await test("accessibility menu applies and resets a setting", async () => {
  const { page, context, problems } = await openPage();
  await page.click("#a11y-toggle");
  await page.click('[data-a11y="contrast"]');
  assert(await page.evaluate(() => document.documentElement.classList.contains("a11y-contrast")), "contrast did not apply");
  await page.click("#a11y-reset");
  assert(!(await page.evaluate(() => document.documentElement.classList.contains("a11y-contrast"))), "reset did not clear");
  assert(problems.length === 0, problems.join("; "));
  await context.close();
});

await test("without JavaScript the WhatsApp links still show", async () => {
  const { page, context } = await openPage({ javaScriptEnabled: false });
  const visible = await page.evaluate(
    () => [...document.querySelectorAll('a[href^="https://wa.me/"]')].filter((a) => a.offsetParent !== null).length,
  );
  assert(visible > 0, "no visible WhatsApp link without JavaScript");
  await context.close();
});

/* Report ------------------------------------------------------------------------- */

await browser.close();
server.close();

const failed = results.filter((result) => !result.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
