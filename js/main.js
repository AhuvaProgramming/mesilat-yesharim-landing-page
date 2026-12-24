/**
 * Mesilat Yesharim 27 – landing page behavior
 *
 * Features:
 *  - Hebrew / English language switch (remembered in localStorage)
 *  - Apartment photo galleries with a full-screen lightbox
 *  - Availability modal: date-range calendar, price estimate, apartment video,
 *    and a prefilled WhatsApp inquiry
 *  - Reviews carousel with "Read more" for long reviews
 *  - Slide-in mobile menu
 *  - Accessibility menu (text size, contrast, grayscale, links, font, animations)
 *
 * When the script has run, <html> gets the class "ready". Until then the CSS
 * shows plain WhatsApp links instead of the JS-only controls.
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     Configuration
     ------------------------------------------------------------------------ */

  const WHATSAPP_NUMBER = "972533201080";

  const DEFAULT_WHATSAPP_MESSAGE = {
    he: "שלום, אשמח לקבל פרטים על הדירות במסילת ישרים 27",
    en: "Hi, I’m interested in the apartments at Mesilat Yesharim 27",
  };

  // Nightly prices in ₪, indexed by each apartment's data-id.
  // Friday night is charged at the Shabbat rate, every other night at the weekday rate.
  const PRICES = [
    { weekday: 1000, shabbat: 1200 }, // Stained Glass · two bedrooms
    { weekday: 1000, shabbat: 1200 }, // Jerusalem Stone · two bedrooms
    { weekday: 850, shabbat: 1000 }, // Stained Glass · one bedroom
    { weekday: 850, shabbat: 1000 }, // Jerusalem Stone · one bedroom
  ];

  const FRIDAY = 5;
  const LANGUAGE_STORAGE_KEY = "l";

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;

  const currentLang = () => root.lang;
  const isHebrew = () => currentLang() === "he";

  const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scrollBehavior = () => (prefersReducedMotion() || root.classList.contains("a11y-still") ? "auto" : "smooth");

  const formatDate = (date) => date.toLocaleDateString("en-GB");
  const formatNumber = (value) => value.toLocaleString("en-US");

  const whatsappLink = (message) => "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(message);

  // Makes an element behave like a button for keyboard users (Enter / Space).
  function activateOnEnterOrSpace(element, action) {
    element.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        action();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Language switch
     ------------------------------------------------------------------------ */

  function setLanguage(lang) {
    root.lang = lang;
    root.dir = lang === "he" ? "rtl" : "ltr";

    $("lang").textContent = lang === "he" ? "English" : "עברית";
    $("burger").setAttribute("aria-label", lang === "he" ? "תפריט" : "Menu");

    // WhatsApp links carry a prefilled message in the current language.
    document.querySelectorAll(".wl").forEach((link) => {
      const message = link.getAttribute("data-" + lang) || DEFAULT_WHATSAPP_MESSAGE[lang];
      link.href = whatsappLink(message);
    });

    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch (error) {
      // Storage can be unavailable (e.g. private browsing); the switch still works.
    }

    availability.refresh();
  }

  function initLanguage() {
    let saved = null;
    try {
      saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    } catch (error) {
      // Ignore – fall back to Hebrew.
    }
    setLanguage(saved || "he");

    $("lang").addEventListener("click", () => setLanguage(isHebrew() ? "en" : "he"));
  }

  /* ------------------------------------------------------------------------
     Lightbox (full-screen photo)
     ------------------------------------------------------------------------ */

  const lightbox = {
    open(src, alt) {
      $("lbi").src = src;
      $("lbi").alt = alt || "";
      $("lb").hidden = false;
      $("lbx").focus();
    },
    close() {
      $("lb").hidden = true;
    },
    isOpen() {
      return !$("lb").hidden;
    },
  };

  function initLightbox() {
    // Any click on the overlay – the photo, the × button or the backdrop – closes it.
    $("lb").addEventListener("click", lightbox.close);

    document.querySelectorAll(".ph-grid img").forEach((img) => {
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.addEventListener("click", () => lightbox.open(img.src, img.alt));
      activateOnEnterOrSpace(img, () => img.click());
    });
  }

  /* ------------------------------------------------------------------------
     Apartment galleries (main photo + thumbnails)
     ------------------------------------------------------------------------ */

  function initGallery(gallery) {
    const mainImage = gallery.querySelector(".main");
    const thumbnails = gallery.querySelectorAll("button");

    mainImage.tabIndex = 0;
    mainImage.setAttribute("role", "button");
    mainImage.setAttribute("aria-label", "Enlarge photo");
    mainImage.addEventListener("click", () => lightbox.open(mainImage.src, mainImage.alt));
    activateOnEnterOrSpace(mainImage, () => lightbox.open(mainImage.src, mainImage.alt));

    function showThumbnail(selected) {
      mainImage.src = selected.querySelector("img").src;
      mainImage.alt = selected.getAttribute("aria-label");
      thumbnails.forEach((thumb) => thumb.classList.toggle("on", thumb === selected));
    }

    thumbnails.forEach((thumb) => thumb.addEventListener("click", () => showThumbnail(thumb)));
    showThumbnail(thumbnails[0]);
  }

  function initGalleries() {
    document.querySelectorAll(".gal").forEach(initGallery);
  }

  /* ------------------------------------------------------------------------
     Availability modal: calendar, price estimate, video, WhatsApp inquiry
     ------------------------------------------------------------------------ */

  const availability = (function () {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const state = {
      apartment: 0, // index into PRICES / .apt cards
      year: today.getFullYear(), // month shown in the calendar
      month: today.getMonth(),
      checkIn: null,
      checkOut: null,
    };

    let returnFocusTo = null;

    const modal = () => $("modal");
    const isOpen = () => !modal().hidden;
    const apartmentCards = () => document.querySelectorAll(".apt");

    function apartmentName() {
      const name = apartmentCards()[state.apartment].querySelector("h3 ." + currentLang()).textContent;
      return name.replace(/\u00a0/g, " "); // plain spaces for the WhatsApp message
    }

    /* ---- Rendering ---- */

    function renderMonthHeader(locale, rtl) {
      $("prev").textContent = rtl ? "›" : "‹";
      $("next").textContent = rtl ? "‹" : "›";
      $("mon").textContent = new Date(state.year, state.month, 1).toLocaleDateString(locale, {
        month: "long",
        year: "numeric",
      });
      // Can't go back before the current month.
      $("prev").disabled = state.year === today.getFullYear() && state.month === today.getMonth();
    }

    function renderWeekdayNames(locale) {
      // 1 November 2026 is a Sunday, so the next 7 days give Sunday → Saturday.
      let html = "";
      for (let i = 0; i < 7; i++) {
        const day = new Date(2026, 10, 1 + i);
        html += "<span>" + day.toLocaleDateString(locale, { weekday: "short" }) + "</span>";
      }
      $("dow").innerHTML = html;
    }

    function renderDays() {
      const firstWeekday = new Date(state.year, state.month, 1).getDay();
      const daysInMonth = new Date(state.year, state.month + 1, 0).getDate();
      const { checkIn, checkOut } = state;

      let html = "<i></i>".repeat(firstWeekday); // empty cells before the 1st

      for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(state.year, state.month, day);
        const time = date.getTime();

        let className = "";
        if ((checkIn && time === checkIn.getTime()) || (checkOut && time === checkOut.getTime())) {
          className = "edge";
        } else if (checkIn && checkOut && date > checkIn && date < checkOut) {
          className = "in";
        }

        const disabled = date < today ? " disabled" : "";
        html += `<button type="button" data-t="${time}" class="${className}"${disabled}>${day}</button>`;
      }

      $("days").innerHTML = html;
    }

    function calculatePrice() {
      const price = PRICES[state.apartment];
      let weekdayNights = 0;
      let shabbatNights = 0;

      for (const night = new Date(state.checkIn); night < state.checkOut; night.setDate(night.getDate() + 1)) {
        if (night.getDay() === FRIDAY) shabbatNights++;
        else weekdayNights++;
      }

      return {
        price,
        weekdayNights,
        shabbatNights,
        nights: weekdayNights + shabbatNights,
        total: weekdayNights * price.weekday + shabbatNights * price.shabbat,
      };
    }

    function renderSummaryAndInquiry(rtl) {
      const summary = $("sum");
      const inquiryButton = $("mcta");
      const { checkIn, checkOut } = state;
      let message;

      if (checkIn && checkOut) {
        const quote = calculatePrice();
        const nightsWord = rtl ? (quote.nights === 1 ? "לילה" : "לילות") : quote.nights === 1 ? "night" : "nights";

        const breakdown = [];
        if (quote.weekdayNights) {
          breakdown.push(
            `${quote.weekdayNights} × ${formatNumber(quote.price.weekday)} ₪ ${rtl ? "אמצע שבוע" : "weekday"}`,
          );
        }
        if (quote.shabbatNights) {
          breakdown.push(`${quote.shabbatNights} × ${formatNumber(quote.price.shabbat)} ₪ ${rtl ? "שבת" : "Shabbat"}`);
        }

        const dates = formatDate(checkIn) + " – " + formatDate(checkOut);
        const total = formatNumber(quote.total) + " ₪";

        summary.innerHTML =
          `<small>${rtl ? "הערכת מחיר" : "Estimated price"}</small><br>` +
          `<b>${total}</b><br>` +
          `${quote.nights} ${nightsWord} · ${dates}<br>` +
          `<small>${breakdown.join(" + ")}</small>`;

        message = rtl
          ? `שלום, אשמח לבדוק זמינות ל${apartmentName()} בין ${formatDate(checkIn)} ל-${formatDate(checkOut)} (${quote.nights} ${nightsWord}, הערכת מחיר: ${total})`
          : `Hi, I’d like to check availability for ${apartmentName()} from ${formatDate(checkIn)} to ${formatDate(checkOut)} (${quote.nights} ${nightsWord}, estimated ${total})`;
      } else {
        if (checkIn) {
          summary.textContent = rtl ? "מעולה, עכשיו בחרו תאריך יציאה" : "Great, now choose your check-out date";
        } else {
          summary.textContent = rtl
            ? "בחרו תאריך כניסה ותאריך יציאה כדי לראות את המחיר"
            : "Choose check-in and check-out dates to see the price";
        }

        message = rtl
          ? `שלום, אשמח לקבל פרטים על ${apartmentName()} במסילת ישרים 27`
          : `Hi, I’m interested in ${apartmentName()} at Mesilat Yesharim 27`;
      }

      inquiryButton.href = whatsappLink(message);
      inquiryButton.textContent = rtl ? "בדיקת זמינות וקבלת הצעת מחיר" : "Check availability & get a quote";
    }

    // Re-renders the calendar and summary (also called after a language change).
    function refresh() {
      if (!isOpen()) return;
      const rtl = isHebrew();
      const locale = rtl ? "he-IL" : "en-US";

      renderMonthHeader(locale, rtl);
      renderWeekdayNames(locale);
      renderDays();
      renderSummaryAndInquiry(rtl);
    }

    /* ---- User actions ---- */

    function pickDate(date) {
      const { checkIn, checkOut } = state;
      if (!checkIn || checkOut) {
        // Start a new range.
        state.checkIn = date;
        state.checkOut = null;
      } else if (date <= checkIn) {
        // Picked an earlier day: move check-in.
        state.checkIn = date;
      } else {
        state.checkOut = date;
      }
      refresh();
    }

    function changeMonth(step) {
      state.month += step;
      if (state.month < 0) {
        state.month = 11;
        state.year--;
      } else if (state.month > 11) {
        state.month = 0;
        state.year++;
      }
      refresh();
    }

    /* ---- Apartment video ---- */

    // Videos that started loading before their apartment was opened, by address.
    const earlyVideos = new Map();

    function createVideo(src, preload) {
      const video = document.createElement("video");
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      video.preload = preload;
      // The first frame, saved next to the video as a small .jpg, shows at once.
      video.poster = src.replace(/\.mp4$/, ".jpg");
      // The video's proportions, so the layout doesn't jump while it loads.
      video.width = 1280;
      video.height = 720;
      video.src = src;
      return video;
    }

    // Load the start of each video once its card is near the screen, so it is
    // ready by the time the visitor opens the apartment.
    function loadVideosEarly() {
      if (!("IntersectionObserver" in window)) return;
      if (navigator.connection && navigator.connection.saveData) return;
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            observer.unobserve(entry.target);
            const src = entry.target.getAttribute("data-video");
            if (src) earlyVideos.set(src, createVideo(src, "metadata"));
          });
        },
        { rootMargin: "200px" },
      );
      apartmentCards().forEach((card) => observer.observe(card));
    }

    function showVideo(src) {
      const videoBox = $("mvid");
      const slot = $("mvslot");
      videoBox.hidden = true;
      slot.innerHTML = "";
      if (!src) return;

      const early = earlyVideos.get(src);
      earlyVideos.delete(src);
      const video = early && !early.error ? early : createVideo(src, "auto");
      video.preload = "auto";
      video.addEventListener("error", () => {
        if (!slot.contains(video)) return;
        videoBox.hidden = true;
        slot.innerHTML = "";
      });

      // Browsers draw a loading icon over their own controls, so show a plain
      // play button first and add the controls once the video is playing.
      const playButton = document.createElement("button");
      playButton.type = "button";
      playButton.className = "vplay";
      playButton.setAttribute("aria-label", isHebrew() ? "הפעלת הסרטון" : "Play video");
      const showControls = () => {
        if (!playButton.isConnected) return;
        const hadFocus = document.activeElement === playButton;
        video.controls = true;
        playButton.remove();
        if (hadFocus) video.focus();
      };
      const play = () => {
        playButton.classList.add("starting");
        video.addEventListener("playing", showControls, { once: true });
        const started = video.play();
        if (started) started.catch(showControls);
      };
      playButton.addEventListener("click", play);

      slot.append(video, playButton);
      videoBox.hidden = false;
    }

    function open(index, triggerButton) {
      state.apartment = index;
      const card = apartmentCards()[index];

      // Copy the apartment's title, description and gallery into the modal.
      $("mt").innerHTML = card.querySelector("h3").innerHTML;
      $("md").innerHTML = card.querySelector("p").innerHTML;
      const galleryCopy = card.querySelector(".gal").cloneNode(true);
      $("mtop").replaceChildren(galleryCopy);
      initGallery(galleryCopy);

      showVideo(card.getAttribute("data-video"));

      state.checkIn = null;
      state.checkOut = null;
      state.year = today.getFullYear();
      state.month = today.getMonth();

      modal().hidden = false;
      document.body.style.overflow = "hidden";
      returnFocusTo = triggerButton;
      refresh();
      $("mx").focus();
    }

    function close() {
      if (!isOpen()) return;
      const video = $("mvslot").querySelector("video");
      if (video) video.pause();
      modal().hidden = true;
      document.body.style.overflow = "";
      if (returnFocusTo) returnFocusTo.focus();
    }

    // Keep keyboard focus inside the modal while it is open.
    function trapFocus(event) {
      if (event.key !== "Tab") return;
      const focusable = modal().querySelectorAll("button:not([disabled]),a[href]");
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    function init() {
      document.querySelectorAll(".open").forEach((button) => {
        button.addEventListener("click", () => open(Number(button.dataset.id), button));
      });

      $("days").addEventListener("click", (event) => {
        const day = event.target.closest("button");
        if (day && !day.disabled) pickDate(new Date(Number(day.dataset.t)));
      });
      $("prev").addEventListener("click", () => changeMonth(-1));
      $("next").addEventListener("click", () => changeMonth(1));

      $("mx").addEventListener("click", close);
      modal().addEventListener("click", (event) => {
        if (event.target === modal()) close(); // click on the dark backdrop
      });
      modal().addEventListener("keydown", trapFocus);

      loadVideosEarly();
    }

    return { init, refresh, close };
  })();

  /* ------------------------------------------------------------------------
     Reviews carousel
     ------------------------------------------------------------------------ */

  function initReviews() {
    const track = $("rv");
    const cards = () => Array.from(track.querySelectorAll(".rcard"));

    // Distance from the card's leading edge to the track's leading edge.
    function offsetFromStart(card) {
      const trackRect = track.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const rtl = getComputedStyle(track).direction === "rtl";
      return rtl ? cardRect.right - trackRect.right : cardRect.left - trackRect.left;
    }

    function currentIndex() {
      let best = 0;
      let bestDistance = Infinity;
      cards().forEach((card, i) => {
        const distance = Math.abs(offsetFromStart(card));
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
      });
      return best;
    }

    function go(step) {
      const all = cards();
      const target = Math.max(0, Math.min(all.length - 1, currentIndex() + step));
      track.scrollBy({ left: offsetFromStart(all[target]), behavior: scrollBehavior() });
    }

    $("rprev").addEventListener("click", () => go(-1));
    $("rnext").addEventListener("click", () => go(1));

    document.querySelectorAll(".rcard .more").forEach((button) => {
      button.addEventListener("click", () => {
        const expanded = button.closest(".rcard").classList.toggle("open");
        button.setAttribute("aria-expanded", expanded);
      });
    });
  }

  /* ------------------------------------------------------------------------
     Mobile menu & header
     ------------------------------------------------------------------------ */

  const menu = (function () {
    const header = () => document.querySelector("header");
    const burger = () => $("burger");
    const isOpen = () => header().classList.contains("open");

    function setOpen(open) {
      header().classList.toggle("open", open);
      burger().setAttribute("aria-expanded", open ? "true" : "false");
      root.classList.toggle("menu-open", open);
      if (open) {
        // The menu panel starts right below the header.
        header().style.setProperty("--hh", Math.round(header().getBoundingClientRect().bottom) + "px");
      }
    }

    function init() {
      burger().addEventListener("click", () => setOpen(!isOpen()));
      $("navbg").addEventListener("click", () => setOpen(false));
      $("nav").addEventListener("click", (event) => {
        if (event.target.closest("a")) setOpen(false);
      });

      // Block page scrolling behind the open menu on touch devices.
      document.addEventListener(
        "touchmove",
        (event) => {
          if (isOpen() && !event.target.closest("#nav")) event.preventDefault();
        },
        { passive: false },
      );

      // Close the menu when the window grows to desktop size.
      const desktop = matchMedia("(min-width: 901px)");
      const onChange = (event) => {
        if (event.matches) setOpen(false);
      };
      if (desktop.addEventListener) desktop.addEventListener("change", onChange);
      else desktop.addListener(onChange); // older Safari

      // Logo: close the menu and scroll back to the top.
      $("logo-top").addEventListener("click", (event) => {
        event.preventDefault();
        setOpen(false);
        window.scrollTo({ top: 0, behavior: scrollBehavior() });
      });
    }

    return { init, isOpen, close: () => setOpen(false) };
  })();

  /* ------------------------------------------------------------------------
     Accessibility menu
     Settings are stored in localStorage and applied as classes on <html>:
     a11y-size-1..3, a11y-contrast, a11y-grayscale, a11y-links, a11y-font, a11y-still
     ------------------------------------------------------------------------ */

  const accessibility = (function () {
    const STORAGE_KEY = "a11y";
    const MAX_TEXT_SIZE = 3;
    const TOGGLES = ["contrast", "grayscale", "links", "font", "still"];

    let settings = { size: 0 };

    const panel = () => $("a11y-panel");
    const toggleButton = () => $("a11y-toggle");
    const isOpen = () => !panel().hidden;

    function load() {
      try {
        settings = Object.assign({ size: 0 }, JSON.parse(localStorage.getItem(STORAGE_KEY)) || {});
      } catch (error) {
        // Ignore unreadable or unavailable storage – start with defaults.
      }
    }

    function save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch (error) {
        // Settings still apply for this visit.
      }
    }

    function apply() {
      for (let level = 1; level <= MAX_TEXT_SIZE; level++) {
        root.classList.toggle("a11y-size-" + level, settings.size === level);
      }
      TOGGLES.forEach((name) => {
        root.classList.toggle("a11y-" + name, Boolean(settings[name]));
        const button = panel().querySelector(`[data-a11y="${name}"]`);
        button.setAttribute("aria-pressed", settings[name] ? "true" : "false");
      });
      panel().querySelector('[data-a11y-size="-1"]').disabled = settings.size === 0;
      panel().querySelector('[data-a11y-size="1"]').disabled = settings.size === MAX_TEXT_SIZE;
    }

    function update(changes) {
      settings = Object.assign(settings, changes);
      apply();
      save();
    }

    function setOpen(open) {
      panel().hidden = !open;
      toggleButton().setAttribute("aria-expanded", open ? "true" : "false");
      if (open) panel().querySelector("button:not([disabled])").focus();
    }

    function close() {
      setOpen(false);
      toggleButton().focus();
    }

    function init() {
      load();
      apply();

      toggleButton().addEventListener("click", () => setOpen(!isOpen()));
      $("a11y-close").addEventListener("click", close);

      panel()
        .querySelectorAll("[data-a11y-size]")
        .forEach((button) => {
          button.addEventListener("click", () => {
            const size = settings.size + Number(button.dataset.a11ySize);
            update({ size: Math.max(0, Math.min(MAX_TEXT_SIZE, size)) });
          });
        });

      panel()
        .querySelectorAll("[data-a11y]")
        .forEach((button) => {
          button.addEventListener("click", () => {
            const name = button.dataset.a11y;
            update({ [name]: !settings[name] });
          });
        });

      $("a11y-reset").addEventListener("click", () => {
        settings = { size: 0 };
        apply();
        save();
      });

      // Close when clicking anywhere outside the menu.
      document.addEventListener("click", (event) => {
        if (isOpen() && !event.target.closest("#a11y")) setOpen(false);
      });
    }

    return { init, isOpen, close };
  })();

  /* ------------------------------------------------------------------------
     Escape key: closes the topmost open layer
     ------------------------------------------------------------------------ */

  function initEscapeKey() {
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;

      if (accessibility.isOpen()) {
        accessibility.close();
        return;
      }

      if (lightbox.isOpen()) lightbox.close();
      else availability.close();

      if (menu.isOpen()) {
        menu.close();
        $("burger").focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Start-up
     ------------------------------------------------------------------------ */

  // Each feature starts independently, so one failure can't break the others.
  [
    initLanguage,
    initLightbox,
    initGalleries,
    availability.init,
    initReviews,
    menu.init,
    accessibility.init,
    initEscapeKey,
  ].forEach((init) => {
    try {
      init();
    } catch (error) {
      console.error(error);
    }
  });

  root.classList.add("ready");
})();
