# CLAUDE.md

Guidance for Claude (and any other contributor) working in this repository.

> **This is a live business website.** Anything merged into `main` is published to
> https://ahuvaprogramming.github.io/mesilat-yesharim-landing-page/ within about a minute, and
> real guests use it to send booking inquiries. Treat `main` as production.

## Ground rules

1. **Never commit or push to `main`.** Work on a separate branch and open a pull request.
2. **Never merge, close or approve a pull request.** Only Ahuva decides what gets published.
3. **Explain planned changes and get approval before editing**, unless Ahuva has already asked
   for that exact change.
4. **Don't change existing behavior as a side effect.** Keep each pull request to one purpose and
   say in its description exactly what changes for visitors (or that nothing does).
5. Pull requests must pass the automated checks (`.github/workflows/`, once added) before merging.

## What the site is

A single-page, bilingual (Hebrew / English) landing page for four short-term rental apartments
at Mesilat Yesharim 27, Jerusalem, managed by Capital Gold. Its goal is to turn visitors into
WhatsApp or phone inquiries. There is no backend, database, booking engine or API: bookings are
confirmed by a person over WhatsApp or phone.

## Architecture

Plain HTML, CSS and JavaScript (ES6). No framework, no `package.json`, no build step: files are
served exactly as committed.

```
index.html          All page content in both languages, plus the modal and lightbox shells
css/styles.css      All styles, in 16 numbered sections (see the table of contents at the top)
js/main.js          All behavior, one IIFE with independent features
assets/images/      Photos: apartments/<apartment>/, gallery/, building/, location/, hero, logo
videos/             One H.264 MP4 tour per apartment
README.md           Public project description
```

Page sections, in order: hero, `#apartments`, `#amenities`, `#gallery`, `#reviews`,
`#building`, `#location`, `#faq`, `#contact`. Then the floating contact buttons, the
accessibility menu (`#a11y`), the availability modal (`#modal`) and the lightbox (`#lb`).

### How `js/main.js` works

- Start-up runs eight features, each in its own `try/catch` so one failure can't break the
  others: language, lightbox, galleries, availability modal, reviews carousel, mobile menu,
  accessibility menu, Escape key.
- Features find elements by short IDs (`lang`, `burger`, `modal`, `days`, `sum`, `mcta`, `rv`,
  `lb`, …). **Renaming an ID in `index.html` means updating `main.js` too.**
- Shared state lives only in classes on `<html>` and in `localStorage`:
  - key `l`: the visitor's language (`he` / `en`)
  - key `a11y`: accessibility-menu settings, applied as `a11y-*` classes on `<html>`
- When the script finishes it adds the class `ready` to `<html>`. Until then (or if JavaScript is
  blocked) CSS section 14 hides JS-only controls and shows plain WhatsApp and phone links. Keep
  the page usable without JavaScript.

### Outside services (all outbound links, no API keys)

- WhatsApp click-to-chat: `https://wa.me/972533201080?text=…` (main conversion channel)
- Phone: `tel:+972533201080`
- Google Maps search link (not an embedded map)
- Google Fonts: Frank Ruhl Libre (serif headings) and Heebo (body)
- Company site: https://www.cgold.co.il

## Bilingual Hebrew / English rules

- **Hebrew is the default.** `<html lang="he" dir="rtl">` is the initial state; the visitor can
  switch to English, which sets `lang="en"` and `dir="ltr"`.
- **Every visible text exists twice**, as sibling spans:

  ```html
  <span class="he">דירות</span>
  <span class="en">Apartments</span>
  ```

  CSS hides the language that isn't active (`[lang="he"] .en, [lang="en"] .he { display: none }`).
  Never add, change or remove one language without the other.
- **WhatsApp links** carry class `wl` and both messages in `data-he` / `data-en`. The `href` in
  the HTML is the Hebrew message, URL-encoded (for visitors without JavaScript); `main.js`
  rewrites it when the language changes. Update all three together.
- Messages built in JavaScript (calendar summary, WhatsApp inquiry text, button labels) have a
  Hebrew and an English branch side by side. Update both.
- Use logical CSS that works in both directions, and check every layout change in RTL and LTR.
- Guest reviews keep the language they were written in: the card uses `dir="rtl"` and
  `<blockquote lang="he">` for Hebrew reviews; the surrounding labels (stay length, month) are
  bilingual spans.
- Hebrew copy uses the plural, gender-neutral imperative already used on the site
  (e.g. "כתבו לנו", "בחרו תאריך").

## Pricing logic

Nightly prices in ₪ live in `PRICES` near the top of `js/main.js`:

| `data-id` | Apartment | Weekday | Shabbat (Friday night) |
|---|---|---|---|
| 0 | Stained Glass · one bedroom | 850 | 1,000 |
| 1 | Jerusalem Stone · one bedroom | 850 | 1,000 |
| 2 | Stained Glass · two bedrooms | 1,000 | 1,200 |
| 3 | Jerusalem Stone · two bedrooms | 1,000 | 1,200 |

- Each night from check-in up to the night before check-out is counted. **Friday nights use the
  Shabbat rate; every other night (including Saturday) uses the weekday rate.** The total and a
  breakdown are shown in the modal and copied into the WhatsApp inquiry.
- The estimate is not a booking and does not know about real availability: every future date
  can be selected.
- Each apartment's "check availability" button has `data-id`, which is used both as the index
  into `PRICES` **and** as the position of its `<article class="apt">` on the page. **The order
  of the apartment cards, the `data-id` values and the `PRICES` entries must always match.**
- Prices also appear as text in `index.html` (the "from … ₪" lines under each category in
  `#apartments`, around lines 190–425). **When a price changes, update `PRICES` and the HTML
  together.**

## Making changes

- **Cache busting:** `index.html` loads `css/styles.css?v=N` and `js/main.js?v=N`. When either
  file changes, increase `N` in both links so returning visitors get the new version.
- **Images:** keep them in the matching `assets/images/` folder with descriptive, lowercase,
  hyphenated names, and give every `<img>` meaningful `alt` text. Add `loading="lazy"` and
  `decoding="async"` to images below the first screen.
- **Videos** are large (5–12 MB each) and stay in git history forever once committed. Compress
  before adding, and avoid replacing them casually.
- **Reviews:** a new review is a new `<figure class="rcard">` at the start of `#rv`, copying the
  existing markup. Long reviews get the extra class `clamp`.
- **Accessibility:** keep keyboard access, visible focus, the focus trap in the modal, the
  `prefers-reduced-motion` and `a11y-still` handling, and ARIA labels working.
- Keep the code style already in use: two-space indentation, double quotes in JS, comments that
  explain *why*.

## Running locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Before opening a pull request, check at least:

- the page in Hebrew and English, on desktop and phone widths
- an apartment's availability window: pick dates spanning a Friday, check the price and the
  WhatsApp message text
- galleries, lightbox, reviews carousel, mobile menu, accessibility menu
- the browser console shows no errors

## Branches, pull requests and deployment

- **Hosting:** GitHub Pages, deployed from the `main` branch, site root. GitHub's built-in
  `pages-build-deployment` workflow publishes every push to `main`. There is no custom domain.
- **Workflow:**
  1. Branch off the latest `main` (`claude/<topic>` for Claude's work; the review automation uses
     `website-worker/<topic>`).
  2. Commit on that branch and push it. Branches are never published by GitHub Pages.
  3. Open a pull request into `main`, describing what changes for visitors.
  4. Wait for the automated checks to pass.
  5. Ahuva reviews and merges. Merging publishes the site.
- Markdown files in the repo (such as this one and `README.md`) are also served by GitHub Pages.
  Never put private information in the repository: it is public.

## Automation

A separate Claude "website worker" (configured outside this repository) collects new guest
reviews and opens pull requests from `website-worker/reviews-<date>` branches. The pull request
description lists the reviews and says "Merge to publish; close to reject." These pull requests
follow the same rules: checks must pass and only Ahuva merges or closes them.
