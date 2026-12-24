# Mesilat Yesharim 27 – Boutique Apartments Landing Page

A bilingual (Hebrew / English) landing page for short-term rental apartments in a restored Jerusalem-stone building. I built it for the real estate company I work with, which manages these apartments. It is live and brings in booking inquiries.

**Live site:** https://ahuvaprogramming.github.io/mesilat-yesharim-landing-page/

## Features

- **Hebrew ⇄ English switch.** Switches text and layout direction between right-to-left and left-to-right, and remembers the visitor's choice in `localStorage`.
- **Availability and price estimate.** A date-range calendar works out a price from weekday and Shabbat (Friday-night) rates, then opens WhatsApp with a ready-made inquiry for the chosen apartment and dates.
- **Apartment galleries.** Thumbnail photo galleries for each apartment, a full-screen lightbox, and an apartment video in the availability window.
- **Guest reviews carousel.** Scroll-snap carousel with previous/next buttons and "Read more" for long reviews.
- **Responsive design.** Slide-in mobile menu, touch-sized controls, phone notch (safe-area) support, and a layout for phones held sideways.
- **Accessibility.** Skip link, keyboard-usable galleries and dialogs, focus trapping in the availability window, visible focus styles, and support for reduced-motion settings.
- **Works without JavaScript.** If scripts are blocked, the page still shows its content and plain WhatsApp and phone links.

## Tech

Plain HTML, CSS and JavaScript (ES6), with no frameworks and no build step. It is hosted on GitHub Pages.

## Project structure

```
├── index.html          # Page markup and content (Hebrew + English)
├── css/
│   └── styles.css      # All styles, organized by section
├── js/
│   └── main.js         # Language switch, galleries, calendar, reviews, menu
├── assets/images/      # Photos, grouped by apartment / gallery / building
└── videos/             # Apartment tour videos (H.264 MP4), each with a first-frame .jpg
```

## Running locally

Any static file server works, for example:

```bash
python3 -m http.server
```

Then open http://localhost:8000.
