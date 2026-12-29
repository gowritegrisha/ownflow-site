/*
 * Site analytics: PostHog (EU), only after the visitor says yes.
 *
 * First, for every visitor and whatever the switch below says: sign-in values
 * (a code, a token, an Auth error) and personal values (an email address, a
 * session id) leave the address bar. See cleanAddress.
 *
 * Off while posthog_key below is empty. The script then stops on its first
 * lines after that: no banner, nothing stored, no listener, nothing else loaded.
 *
 * With a key:
 * - Do Not Track or Global Privacy Control on: never asked, never counted.
 * - Otherwise a banner asks, with two equal buttons. PostHog loads only after
 *   "Allow". "Don't allow" is remembered and nothing loads.
 *   On the home and pricing pages a first visit's banner waits, in the page but
 *   invisible, until the section it must not cover is above the screen: the
 *   two stories (#jobs) on the home page, at 600 px and below the keyboard
 *   section after them (#iphone), the plans (#plans) on the pricing page.
 *   Tab or a screen reader reaches it at once, and it shows when it takes focus.
 *   On the pages of a purchase (data-billing-page, pricing apart) the banner
 *   does not float: it stands in the page after the content and before the
 *   footer, over no button or field. Answering it there moves nothing the
 *   visitor sees above it.
 * - The banner and the footer's button are in the language the page shows
 *   (<html lang>): Spanish where the visitor's page is Spanish, else English,
 *   and they follow the page's language button. One answer counts in both.
 * - After "Allow" PostHog also records heatmaps and a replay of the visit,
 *   with everything typed into a field hidden, and page speed. No heatmap, no
 *   scroll depth and no replay on the pricing, account and checkout-done pages:
 *   they print the signed-in email address as page text, which hiding fields
 *   does not cover.
 * - The "Analytics" button in the footer opens the banner again. Switching to
 *   "Don't allow" stops PostHog, deletes what it stored (and what this script
 *   stored for analytics), and reloads the page.
 * - A choice is kept for CONSENT_MAX_AGE_DAYS, or until CONSENT_VERSION
 *   changes. Raise it when what is collected, who receives it or how long it is
 *   kept changes, not for a wording fix. Then the banner asks again, and
 *   PostHog's stored ID is deleted first.
 * - The first campaign tags and referring site are kept in this browser for
 *   FIRST_TOUCH_DAYS and sent with a download or checkout click.
 * - A visit opened with ?ownflow_internal=1 marks this browser as ours, after
 *   "Allow": every event then carries internal_visitor, so it can be filtered.
 *
 * Events, named in docs/brand/analytics.md in the voice-app repo. One click
 * sends one event, in this order of precedence:
 *   download_click         a link to the disk image
 *   outbound_click         a link to another host
 *   cta_click              every other link and button
 * Every link and button carries data-cta-id="<page>-<slot>".
 *   section_view           a section of the home page came into view
 *   $pageview, $pageleave  PostHog's own
 *   checkout_started       billing.js, before the browser goes to Stripe Checkout
 *   checkout_done          billing.js, on /billing/done once Stripe reports the plan
 * utm_* parameters on the page where the visitor says yes are added to every
 * event of that session.
 */
(function () {
  "use strict";

  // ---- sign-in and personal values leave the address first -----------------
  // A sign-in code, token or Auth error can reach any page: Supabase falls
  // back to the Site URL, and its implicit flow puts tokens in the fragment.
  // A link from elsewhere can carry an email address, a newsletter's reader id
  // or an ad click id. They leave the address before anything else in this
  // script runs, so before the key check, the privacy signals and the choice:
  // every visitor's address bar, copied link and bookmark is clean, and
  // PostHog, if it loads later, can't see them in the page view, its storage or
  // the next referrer.
  //
  // The only query names that stay are campaign tags (utm_*) and what a script
  // of this site reads: billing.js reads plan and currency, the home page demo
  // reads still, this script reads ownflow_internal. billing.js reads its own
  // sign-in code first on the pages where it runs. A new name has to be added
  // here, or the page never sees it.
  //
  // src also stays, for the Mac app's upgrade link, and only as a short
  // snake_case id, which cannot carry anything personal.
  const KEPT_QUERY_NAMES = ["plan", "currency", "still", "ownflow_internal"];
  const CAMPAIGN_NAME = /^utm_[a-z0-9_]+$/;
  const APP_SOURCE = /^src=[a-z0-9_]{1,40}$/;
  // A fragment stays only when it is shaped like an anchor on a page.
  const PLAIN_ANCHOR = /^#[A-Za-z][A-Za-z0-9_-]*$/;
  const EMAIL_LIKE = /[^\s@\/?#=&]+@[^\s@\/?#=&]+\.[^\s@\/?#=&]+/;

  function decoded(text) {
    const raw = text.replace(/\+/g, " ");
    try {
      return decodeURIComponent(raw);
    } catch (e) {
      return raw;
    }
  }

  function pairName(pair) {
    return decoded(pair.split("=")[0]);
  }

  function isKeptPair(pair) {
    const name = pairName(pair);
    const known = KEPT_QUERY_NAMES.indexOf(name) >= 0 || CAMPAIGN_NAME.test(name) || APP_SOURCE.test(pair);
    return known && !EMAIL_LIKE.test(decoded(pair));
  }

  // Changes url in place and says whether it did.
  function stripAddress(url) {
    let changed = false;
    if (url.search) {
      // Filter the raw pairs, so every kept one keeps its exact spelling.
      const all = url.search.slice(1).split("&");
      const kept = all.filter(isKeptPair);
      if (kept.length !== all.length) {
        url.search = kept.join("&");
        changed = true;
      }
    }
    if (url.hash && !PLAIN_ANCHOR.test(url.hash)) {
      url.hash = "";
      changed = true;
    }
    return changed;
  }

  (function cleanAddress() {
    try {
      const url = new URL(window.location.href);
      // Replaces the current history entry; the Back button gains nothing.
      if (stripAddress(url)) window.history.replaceState(window.history.state, "", url.href);
    } catch (e) {
      // Old browsers: the page still works.
    }
  })();

  // The one switch. Set posthog_key to the project API key (phc_...) of the
  // PostHog EU project, and only after privacy.html describes analytics.
  const SITE_ANALYTICS_CONFIG = {
    posthog_key: "phc_rnhUHsg4rhukztqRhULcXmzv7bRfJDDgEDcwHP4M5wDJ",
    posthog_api_host: "https://eu.i.posthog.com",
    posthog_ui_host: "https://eu.posthog.com",
  };

  const config = SITE_ANALYTICS_CONFIG;
  // The site root, from this script's own address, so links in the banner
  // also work from pages in a folder (billing/done.html).
  const SITE_ROOT = (function () {
    const own = document.currentScript && document.currentScript.src;
    try {
      return own ? new URL(".", own).href : "";
    } catch (e) {
      return "";
    }
  })();
  if (!config.posthog_key) return;

  // PostHog's library is a fixed copy served by this site, not whatever PostHog
  // publishes today, and the browser runs it only if it matches the hash. The
  // full build carries the recorder and the page speed code, so no script is
  // fetched from PostHog. README.md says how to update it.
  const POSTHOG_SCRIPT = "third-party/posthog-js-1.458.9/array.full.js";
  const POSTHOG_SCRIPT_INTEGRITY = "sha384-hdnvFH8wvDVIvb6NtmEOESMEnpYrHkSGkMepdNZkjuWOGiCJcTOiRyXTnwd0RZIK";

  const CONSENT_KEY = "ownflow_analytics_consent";
  const CONSENT_VERSION = 3;
  const CONSENT_MAX_AGE_DAYS = 365;
  const FIRST_TOUCH_KEY = "ownflow_first_touch";
  const FIRST_TOUCH_DAYS = 90;
  const INTERNAL_KEY = "ownflow_internal";
  const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
  const DOWNLOAD_PATH = /\/releases\/(?:latest\/)?download\/|\.dmg$/i;
  // No heatmap and no replay here (and on any page with data-billing-page).
  const NO_RECORDING_PATH = /(^|\/)(pricing|account|billing\/done)$/;
  // How far a page view reached. PostHog draws its scroll heatmap from these.
  const SCROLL_PROPERTY = /^\$prev_pageview_(last|max)_(scroll|content)/;
  // Referring hosts that are a step of signing in or paying, not a source.
  const NOT_A_SOURCE_HOST = /(^|\.)(ownflow\.ai|stripe\.com|supabase\.co|accounts\.google\.com|appleid\.apple\.com)$/;
  // Read at once: the visitor may answer the banner after the address changed.
  const ASKED_INTERNAL = new URLSearchParams(window.location.search).get("ownflow_internal") === "1";

  let started = false;
  let internalVisitor = false;
  let recordingBlocked = false;
  let withdrawn = false;
  const pending = [];

  // Never asked and never counted. A signal turned on after an "Allow" also
  // deletes what was stored then.
  if (privacySignalOn()) {
    clearAnalyticsStorage();
    return;
  }

  function privacySignalOn() {
    const nav = window.navigator || {};
    const dnt = nav.doNotTrack || window.doNotTrack || nav.msDoNotTrack;
    return dnt === "1" || dnt === "yes" || nav.globalPrivacyControl === true;
  }

  function readChoice() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(CONSENT_KEY) || "null");
      if (!saved || saved.version !== CONSENT_VERSION) return null;
      if (saved.choice !== "granted" && saved.choice !== "denied") return null;
      const age = Date.now() - Date.parse(saved.saved_at);
      if (!(age >= 0 && age < CONSENT_MAX_AGE_DAYS * 86400000)) return null;
      return saved.choice;
    } catch (e) {
      return null;
    }
  }

  function saveChoice(choice) {
    try {
      window.localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({ choice: choice, version: CONSENT_VERSION, saved_at: new Date().toISOString() })
      );
    } catch (e) {
      // Storage blocked: the choice holds for this page only.
    }
  }

  // Everything PostHog and this script may have stored for analytics. Run on
  // refusal and on withdrawal, and when a choice no longer counts.
  function clearAnalyticsStorage() {
    [window.localStorage, window.sessionStorage].forEach((store) => {
      try {
        Object.keys(store).forEach((key) => {
          const ours = key === FIRST_TOUCH_KEY || key === INTERNAL_KEY;
          if (ours || key.indexOf("ph_") === 0 || key.indexOf("__ph_") === 0) store.removeItem(key);
        });
      } catch (e) {
        // Storage blocked: nothing was stored there.
      }
    });
    document.cookie.split(";").forEach((pair) => {
      const name = pair.split("=")[0].trim();
      if (name.indexOf("ph_") === 0) document.cookie = name + "=; Max-Age=0; path=/";
    });
  }

  function landingUtm() {
    const params = new URLSearchParams(window.location.search);
    const utm = {};
    UTM_KEYS.forEach((key) => {
      const value = (params.get(key) || "").trim();
      if (value) utm[key] = value.slice(0, 200);
    });
    return utm;
  }

  // ---- where recording is off ----------------------------------------------

  function plainPath(pathname) {
    let path = pathname;
    try {
      path = decodeURIComponent(path);
    } catch (e) {
      // Kept as written.
    }
    return path
      .toLowerCase()
      .replace(/\/{2,}/g, "/")
      .replace(/\/+$/, "")
      .replace(/\.html?$/, "")
      .replace(/\/+$/, "");
  }

  function isNoRecordingAddress(address) {
    try {
      return NO_RECORDING_PATH.test(plainPath(new URL(address, window.location.href).pathname));
    } catch (e) {
      return true;
    }
  }

  // Once true it stays true for this page, whatever the address says later.
  function noRecordingHere() {
    if (isNoRecordingAddress(window.location.href) || (document.body && document.body.hasAttribute("data-billing-page"))) {
      recordingBlocked = true;
    }
    return recordingBlocked;
  }

  function stopRecordingIfNotAllowedHere() {
    if (!noRecordingHere()) return;
    const posthog = window.posthog;
    if (posthog && posthog.__loaded) {
      posthog.set_config({ capture_heatmaps: false, disable_scroll_properties: true });
      posthog.stopSessionRecording();
    }
  }

  function watchAddress() {
    ["pushState", "replaceState"].forEach((name) => {
      const original = window.history[name];
      window.history[name] = function () {
        const result = original.apply(this, arguments);
        stopRecordingIfNotAllowedHere();
        return result;
      };
    });
    window.addEventListener("popstate", stopRecordingIfNotAllowedHere);
    window.addEventListener("hashchange", stopRecordingIfNotAllowedHere);
  }

  // PostHog takes some addresses from the browser's record of the navigation
  // (page speed does), which still holds the address as the page was opened.
  // Every address of this site in an event goes through the same list again.
  function cleanValue(value) {
    if (typeof value === "string") {
      if (value.indexOf(window.location.origin + "/") !== 0) return value;
      const url = new URL(value);
      return stripAddress(url) ? url.href : value;
    }
    if (Array.isArray(value)) return value.map(cleanValue);
    if (!value || Object.prototype.toString.call(value) !== "[object Object]") return value;
    const clean = {};
    // Heatmap data has addresses as its keys. The recording is left as it is:
    // it takes its address from the page, which is already clean.
    Object.keys(value).forEach((key) => {
      clean[cleanValue(key)] = key === "$snapshot_data" ? value[key] : cleanValue(value[key]);
    });
    return clean;
  }

  // Every event passes here before PostHog sends it.
  function beforeSend(event) {
    // After "Don't allow" nothing goes. PostHog hands over what the recorder
    // still holds while it stops.
    if (!event || withdrawn) return null;
    // A second guard behind the config: nothing replayed or mapped from a page
    // where recording is off.
    if (event.event === "$snapshot" && noRecordingHere()) return null;
    const properties = event.properties || {};
    const heatmap = properties.$heatmap_data;
    if (heatmap) {
      const kept = {};
      Object.keys(heatmap).forEach((address) => {
        if (!isNoRecordingAddress(address)) kept[address] = heatmap[address];
      });
      if (Object.keys(kept).length) properties.$heatmap_data = kept;
      else if (event.event === "$$heatmap") return null;
      else delete properties.$heatmap_data;
    }
    // The same pages send no scroll depth, neither their own nor carried onto
    // the next page view's event.
    const previous = properties.$prev_pageview_pathname;
    if (noRecordingHere() || (previous && isNoRecordingAddress(previous))) {
      Object.keys(properties).forEach((key) => {
        if (SCROLL_PROPERTY.test(key)) delete properties[key];
      });
    }
    if (internalVisitor) properties.internal_visitor = true;
    event.properties = cleanValue(properties);
    if (event.$set) event.$set = cleanValue(event.$set);
    if (event.$set_once) event.$set_once = cleanValue(event.$set_once);
    return event;
  }

  // ---- first source and our own visits --------------------------------------

  // The referring address can carry another page's query. PostHog reads
  // document.referrer itself, so it is cut down before PostHog loads: another
  // host's query goes whole, ours goes through the same list as the address.
  function cleanReferrer() {
    try {
      const url = new URL(document.referrer);
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      if (url.hostname === window.location.hostname) stripAddress(url);
      else url.search = url.hash = "";
      const clean = url.href;
      if (clean !== document.referrer) {
        Object.defineProperty(document, "referrer", { configurable: true, get: () => clean });
      }
    } catch (e) {
      // No referrer.
    }
  }

  function referringHost() {
    try {
      const url = new URL(document.referrer);
      if (url.protocol !== "https:" && url.protocol !== "http:") return "";
      if (url.hostname === window.location.hostname || NOT_A_SOURCE_HOST.test(url.hostname)) return "";
      return url.hostname.slice(0, 200);
    } catch (e) {
      return "";
    }
  }

  // The stored first touch, or null when there is none or it is too old.
  function readFirstTouch() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(FIRST_TOUCH_KEY) || "null");
      const age = Date.now() - Date.parse(saved && saved.saved_at);
      return age >= 0 && age < FIRST_TOUCH_DAYS * 86400000 ? saved : null;
    } catch (e) {
      return null;
    }
  }

  // Kept once: a later visit never replaces the first one that had a source.
  function keepFirstTouch(utm) {
    if (readFirstTouch()) return;
    const host = referringHost();
    try {
      window.localStorage.removeItem(FIRST_TOUCH_KEY);
      if (!Object.keys(utm).length && !host) return;
      window.localStorage.setItem(
        FIRST_TOUCH_KEY,
        JSON.stringify({ utm: utm, referrer_host: host, saved_at: new Date().toISOString() })
      );
    } catch (e) {
      // Storage blocked: the events go without it.
    }
  }

  function firstTouchProperties() {
    const saved = readFirstTouch();
    const properties = {};
    if (!saved) return properties;
    UTM_KEYS.forEach((key) => {
      const value = saved.utm && saved.utm[key];
      if (typeof value === "string" && value) properties["first_" + key] = value.slice(0, 200);
    });
    if (typeof saved.referrer_host === "string" && saved.referrer_host) {
      properties.first_referrer_host = saved.referrer_host.slice(0, 200);
    }
    return properties;
  }

  function markInternalVisitor() {
    try {
      if (ASKED_INTERNAL) window.localStorage.setItem(INTERNAL_KEY, "1");
      internalVisitor = ASKED_INTERNAL || window.localStorage.getItem(INTERNAL_KEY) === "1";
    } catch (e) {
      internalVisitor = ASKED_INTERNAL;
    }
  }

  function send(name, properties) {
    const posthog = window.posthog;
    if (posthog && posthog.__loaded) {
      // Sent at once, so a click that leaves the page is not lost.
      posthog.capture(name, properties, { send_instantly: true });
    } else {
      pending.push([name, properties]);
    }
  }

  // Named events from other site scripts (billing.js). Sent only after
  // "Allow", like every other event; before that, or after "Don't allow",
  // they are dropped, never queued. Values are short strings, numbers or booleans.
  const NAMED_EVENTS = ["checkout_started", "checkout_done"];
  window.ownflowAnalytics = Object.freeze({
    capture: function (name, properties) {
      if (!started || NAMED_EVENTS.indexOf(name) < 0) return false;
      const clean = {};
      Object.keys(properties || {}).slice(0, 10).forEach((key) => {
        const value = properties[key];
        if (typeof value === "string") clean[key] = value.slice(0, 40);
        else if (typeof value === "number" || typeof value === "boolean") clean[key] = value;
      });
      if (name === "checkout_started") Object.assign(clean, firstTouchProperties());
      send(name, clean);
      return true;
    },
  });

  function onClick(event) {
    // A middle click follows a link; it does nothing to a button.
    if (event.type === "auxclick" && event.button !== 1) return;
    const el =
      event.target instanceof Element ? event.target.closest("a[href], button, summary, [role=button], [data-cta-id]") : null;
    if (!el || el.closest("[data-analytics-banner]")) return;
    if (event.type === "auxclick" && el.tagName !== "A") return;
    const ctaId = el.getAttribute("data-cta-id");
    const href = el.tagName === "A" ? el.getAttribute("href") : null;
    let url = null;
    if (href) {
      try {
        url = new URL(href, window.location.href);
      } catch (e) {
        url = null;
      }
    }
    const web = !!url && (url.protocol === "https:" || url.protocol === "http:");
    const properties = {};
    if (ctaId) properties.cta_id = ctaId;
    // An invoice link is a private address: its path opens the invoice.
    const privateLink = el.hasAttribute("data-cta-private") || (web && /(^|\.)stripe\.com$/.test(url.hostname));
    if (web && !privateLink) properties.link_url = url.origin + url.pathname;
    if (web && DOWNLOAD_PATH.test(url.pathname)) {
      properties.file_name = url.pathname.split("/").pop();
      send("download_click", Object.assign(properties, firstTouchProperties()));
    } else if (web && url.hostname !== window.location.hostname) {
      properties.link_host = url.hostname;
      send("outbound_click", properties);
    } else if (ctaId) {
      send("cta_click", properties);
    }
  }

  // Each section of the home page, once per page view, when it reaches the
  // upper three quarters of the window.
  function watchSections() {
    const sections = document.querySelectorAll("section[data-section-view][id]");
    if (!sections.length || typeof window.IntersectionObserver !== "function") return;
    const observer = new window.IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          observer.unobserve(entry.target);
          send("section_view", { section_id: entry.target.id });
        });
      },
      { rootMargin: "0px 0px -25% 0px" }
    );
    sections.forEach((section) => observer.observe(section));
  }

  function start() {
    if (started) return;
    started = true;
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    watchAddress();
    watchChoice();
    cleanReferrer();
    const utm = landingUtm();
    keepFirstTouch(utm);
    markInternalVisitor();
    watchSections();
    const script = document.createElement("script");
    script.async = true;
    script.src = SITE_ROOT + POSTHOG_SCRIPT;
    script.integrity = POSTHOG_SCRIPT_INTEGRITY;
    script.onload = () => {
      const posthog = window.posthog;
      if (withdrawn || !posthog || typeof posthog.init !== "function") return;
      const noRecording = noRecordingHere();
      posthog.init(config.posthog_key, {
        api_host: config.posthog_api_host,
        ui_host: config.posthog_ui_host,
        defaults: "2026-08-30",
        persistence: "localStorage",
        person_profiles: "identified_only",
        capture_pageview: true,
        capture_pageleave: true,
        autocapture: false,
        rageclick: false,
        capture_dead_clicks: false,
        capture_heatmaps: !noRecording,
        capture_exceptions: false,
        // network_timing has to be false here, not left out: the project's
        // own setting turns it on.
        capture_performance: { web_vitals: true, network_timing: false, web_vitals_attribution: false },
        disable_session_recording: noRecording,
        disable_scroll_properties: noRecording,
        enable_recording_console_log: false,
        // recordCanvas has to be false here, not left out: PostHog otherwise
        // follows the project's own setting, and masking does not cover a canvas.
        session_recording: {
          maskAllInputs: true,
          recordHeaders: false,
          recordBody: false,
          captureCanvas: { recordCanvas: false },
        },
        // PostHog's separate console log product, which the project's settings
        // could switch on. disable_external_dependency_loading below also keeps
        // it from starting.
        logs: { captureConsoleLogs: false, beforeSend: () => null },
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        // The project's remote settings are fetched, so a recording can start;
        // feature flags stay off.
        advanced_disable_flags: false,
        advanced_disable_feature_flags: true,
        mask_personal_data_properties: true,
        respect_dnt: true,
        before_send: beforeSend,
        // Runs before PostHog captures the first pageview.
        loaded: (ph) => {
          if (Object.keys(utm).length) ph.register_for_session(utm);
          stopRecordingIfNotAllowedHere();
          pending.splice(0).forEach((item) => send(item[0], item[1]));
        },
      });
    };
    document.head.appendChild(script);
  }

  // Stops PostHog, deletes what was stored for analytics and reloads.
  function withdraw() {
    withdrawn = true;
    const posthog = window.posthog;
    try {
      if (posthog && posthog.__loaded) {
        posthog.opt_out_capturing();
        posthog.stopSessionRecording();
        posthog.set_config({ disable_persistence: true });
        // What PostHog has queued would still be sent as the page unloads.
        // Its send function does nothing for an instance that is not loaded.
        posthog.__loaded = false;
      }
    } catch (e) {
      // Reloading below stops it anyway.
    }
    clearAnalyticsStorage();
    window.location.reload();
  }

  // "Don't allow" can be chosen in another tab, or on a later page while this
  // one waits in the back/forward cache with PostHog still in it.
  function stopIfNoLongerAllowed() {
    if (!withdrawn && readChoice() !== "granted") withdraw();
  }

  function watchChoice() {
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) stopIfNoLongerAllowed();
    });
    window.addEventListener("storage", (event) => {
      if (event.key === CONSENT_KEY || event.key === null) stopIfNoLongerAllowed();
    });
  }

  const STYLE = `
.analytics-banner {
  --ab-bg: var(--color-side, #262624);
  --ab-ink: var(--color-ink, #f2f1ed);
  --ab-line: var(--color-line, #33322f);
  --ab-edge: var(--color-edge, #77766f);
  --ab-wash: var(--color-wash, rgba(242, 241, 237, 0.07));
  position: fixed;
  z-index: 30;
  left: 1rem;
  right: 1rem;
  bottom: 1rem;
  max-width: 28rem;
  padding: 1rem;
  border: 1px solid var(--ab-line);
  border-radius: var(--radius-window, 14px);
  background: var(--ab-bg);
  color: var(--ab-ink);
  box-shadow: var(--shadow-window, none);
  font-size: 0.9375rem;
  line-height: 1.5;
}
.mt .analytics-banner {
  --ab-bg: var(--card);
  --ab-ink: var(--ink);
  --ab-line: var(--line);
  --ab-edge: var(--meta);
  --ab-wash: rgba(31, 31, 29, 0.06);
  box-shadow: 0 12px 32px rgba(31, 31, 29, 0.12);
}
/* The home and pricing pages ask only once the five jobs, or the plans, are above the screen, so the banner does not
   cover them. It stays in the page, where a screen reader and the Tab key reach it, and shows when it takes focus. */
.analytics-banner-wait:not(:focus-within) {
  opacity: 0;
  pointer-events: none;
}
/* The pages of a purchase are a column of buttons and fields, which a floating box lies over at most sizes of window.
   There it stands in the page, between the content and the footer. */
.analytics-banner.analytics-banner-inline {
  position: static;
  box-sizing: border-box;
  width: calc(100% - 2rem);
  margin: 2rem auto;
  box-shadow: none;
}
.analytics-banner p {
  margin: 0 0 0.75rem;
}
.analytics-banner b {
  display: block;
  margin-bottom: 0.25rem;
  font-weight: 600;
}
/* The home and pricing pages style their own details and summary; the box keeps to its own. */
.analytics-banner details {
  border: 0;
}
.analytics-banner details p {
  padding: 0;
  color: inherit;
}
.analytics-banner summary {
  display: inline-flex;
  align-items: center;
  min-height: var(--control, 2.75rem);
  font-size: inherit;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 0.18em;
  cursor: pointer;
}
.analytics-banner details[open] summary {
  display: none;
}
/* Opened on a phone, the floating box keeps to part of the window and scrolls. */
@media (max-width: 30rem) {
  .analytics-banner:not(.analytics-banner-inline) details[open] {
    max-height: 40vh;
    overflow: auto;
  }
}
.analytics-banner a,
.analytics-banner a:visited {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 0.18em;
}
.analytics-banner-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.analytics-banner button {
  flex: 1 1 7rem;
  min-height: var(--control, 2.75rem);
  padding: 0 1rem;
  border: 1px solid var(--ab-edge);
  border-radius: var(--radius-control, 6px);
  background: transparent;
  color: var(--ab-ink);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.analytics-banner button:hover {
  background: var(--ab-wash);
}
.analytics-banner :focus-visible,
.analytics-footer-button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
.analytics-footer-button {
  display: inline-flex;
  align-items: center;
  height: 1.5rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-meta, inherit);
  font: inherit;
  line-height: 1;
  cursor: pointer;
}
.analytics-footer-button:hover {
  color: var(--color-ink, inherit);
}
.mt .analytics-footer-button {
  display: inline-block;
  height: auto;
  padding: 0.7rem 0;
  color: var(--meta);
  line-height: inherit;
}
.mt .analytics-footer-button:hover {
  color: var(--ink);
}
`;

  // What the banner and the footer's button say. The Spanish was accepted as written (item 354, e11280).
  const BANNER_WORDS = {
    en: {
      question: "Can we count this visit?",
      what: "If you allow it, PostHog in the EU gets your pages and clicks, page speed, heatmaps and a recording kept 30 days, with typed text hidden.",
      keeps: "This browser keeps random IDs and details of your visit (the page you arrived on, the site that sent you and campaign tags), and for 90 days how you first found us. Change it later under Analytics. ",
      more: "More",
      privacy: "Privacy",
      allow: "Allow",
      deny: "Don't allow",
      allowed: "Your choice now: allowed.",
      denied: "Your choice now: not allowed.",
      footer: "Analytics",
      region: "Analytics choice",
    },
    es: {
      question: "¿Podemos contar esta visita?",
      what: "Si lo permites, PostHog recibe en la UE las páginas que abres y tus clics, la velocidad de las páginas, mapas de calor y una grabación de la visita que se guarda 30 días, con el texto que escribes oculto.",
      keeps: "Este navegador guarda identificadores aleatorios y datos de tu visita (la página a la que llegaste, el sitio desde el que viniste y las etiquetas de campaña) y, durante 90 días, cómo nos encontraste por primera vez. Puedes cambiar tu elección más adelante en «Analítica». ",
      more: "Más",
      privacy: "Privacidad",
      allow: "Permitir",
      deny: "No permitir",
      allowed: "Tu elección actual: permitido.",
      denied: "Tu elección actual: no permitido.",
      footer: "Analítica",
      region: "Elección sobre la analítica",
    },
  };

  let footerButton = null;

  // Only a page with a language button is ever anything but English, and it says which on <html lang>.
  function writeWords() {
    const lang = document.documentElement.lang === "es" ? "es" : "en";
    const words = BANNER_WORDS[lang];
    if (footerButton) {
      footerButton.lang = lang;
      footerButton.textContent = words.footer;
    }
    if (!banner) return;
    banner.lang = lang;
    banner.setAttribute("aria-label", words.region);
    banner.querySelectorAll("[data-analytics-word]").forEach((node) => {
      node.textContent = words[node.getAttribute("data-analytics-word")];
    });
  }

  let banner = null;

  let sectionWatch = null;

  function stopWatching() {
    if (!sectionWatch) return;
    window.removeEventListener("scroll", sectionWatch);
    window.removeEventListener("resize", sectionWatch);
    sectionWatch = null;
  }

  function showWaitingBanner() {
    stopWatching();
    if (banner) banner.classList.remove("analytics-banner-wait");
  }

  // A first visit's banner shows only while this section of the page is above the screen: the two stories on the home page,
  // the plans and their prices on the pricing page. So it covers neither that section nor what stands over it, also for a
  // visitor who scrolls back up. A page opened at an anchor below the section asks at once. Nothing is counted or stored
  // while it waits, as before.
  const BANNER_WAITS_FOR = { home: "jobs", pricing: "plans" };
  // At 600 px and below the home page's keyboard demo follows the stories, and the banner would lie over its keys.
  const PHONE_BANNER_WAITS_FOR = { home: "iphone" };

  function waitForSection() {
    const name = pageName();
    const phone = window.matchMedia("(max-width: 600px)");
    // asked again each time: a turned phone has another width
    const section = () => document.getElementById((phone.matches && PHONE_BANNER_WAITS_FOR[name]) || BANNER_WAITS_FOR[name]);
    if (!section()) return;
    sectionWatch = () => {
      if (banner) banner.classList.toggle("analytics-banner-wait", section().getBoundingClientRect().bottom > 1);
    };
    window.addEventListener("scroll", sectionWatch, { passive: true });
    window.addEventListener("resize", sectionWatch);
    sectionWatch();
  }

  // Where the banner stands in the page instead of floating. The pricing page is marked as a billing page too, but its
  // banner waits unseen for the plans, and in the page it would leave a hole.
  function standsInPage() {
    return document.body.matches('[data-billing-page]:not([data-billing-page="pricing"])');
  }

  // Taking a box out of the page shortens it. A visitor near its end would be scrolled back and see everything above
  // move down, so the page keeps just the room that the window still needs, below the footer.
  function takeOutOfPage(box) {
    const y = window.scrollY;
    box.remove();
    const root = document.documentElement;
    const needed = y + root.clientHeight - root.scrollHeight;
    if (needed > 0) {
      const room = document.createElement("div");
      room.style.height = needed + "px";
      document.body.appendChild(room);
    }
    window.scrollTo({ top: y, behavior: "instant" });
  }

  // A floating question lies over the end of the page. While it is open the footer is that much longer, so its last
  // links can be scrolled above the question.
  let footerRoom = null;

  function makeFooterRoom() {
    const footer = document.querySelector(".site-footer");
    if (!footer || typeof ResizeObserver !== "function") return;
    const box = banner;
    const own = parseFloat(getComputedStyle(footer).paddingBottom) || 0;
    const watch = new ResizeObserver(() => {
      footer.style.paddingBottom = own + box.offsetHeight + (parseFloat(getComputedStyle(box).bottom) || 0) + "px";
    });
    watch.observe(box);
    footerRoom = () => {
      watch.disconnect();
      footer.style.paddingBottom = "";
    };
  }

  function closeBanner(focusBack) {
    if (footerRoom) footerRoom();
    footerRoom = null;
    stopWatching();
    const inPage = standsInPage();
    if (banner && inPage) takeOutOfPage(banner);
    else if (banner) banner.remove();
    banner = null;
    if (focusBack) focusBack.focus({ preventScroll: inPage });
  }

  // Asked for under Analytics: to the banner and its first button.
  function goToBanner() {
    if (standsInPage()) banner.scrollIntoView({ block: "nearest" });
    banner.querySelector("button").focus();
  }

  function choose(choice, focusBack) {
    const before = readChoice();
    saveChoice(choice);
    closeBanner(focusBack);
    if (choice === "granted") {
      start();
    } else if (started || before === "granted") {
      withdraw();
    } else {
      clearAnalyticsStorage();
    }
  }

  // "billing_done", "connect_ai", "home": the first part of this page's CTA ids.
  function pageName() {
    let path = window.location.pathname;
    try {
      const root = new URL(SITE_ROOT, window.location.href).pathname;
      if (path.indexOf(root) === 0) path = path.slice(root.length);
    } catch (e) {
      // The whole path, then.
    }
    // The wrong-address page answers any path; its own name stands for them all.
    const own = document.body && document.body.getAttribute("data-page-name");
    if (own) return own;
    const name = path.replace(/^\/+|\/+$/g, "").replace(/\.html?$/, "").replace(/[\/-]/g, "_");
    return !name || name === "index" ? "home" : name;
  }

  function openBanner(focusBack, firstVisit) {
    if (banner) {
      // Analytics in the footer: the visitor asks for it, so it stays.
      showWaitingBanner();
      goToBanner();
      return;
    }
    const current = readChoice();
    banner = document.createElement("div");
    banner.className = "analytics-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("data-analytics-banner", "");
    if (firstVisit) waitForSection();

    // An element whose words writeWords fills in.
    const worded = (tag, word) => {
      const node = document.createElement(tag);
      node.setAttribute("data-analytics-word", word);
      return node;
    };

    const text = document.createElement("p");
    const more = worded("a", "privacy");
    more.href = SITE_ROOT + "privacy#site-analytics";
    more.setAttribute("data-cta-id", pageName() + "-banner_privacy");
    // The first view is the question and what is sent; "More" opens the rest.
    text.append(worded("span", "what"));
    const details = document.createElement("details");
    const summary = worded("summary", "more");
    summary.setAttribute("data-cta-id", pageName() + "-banner_more");
    const rest = document.createElement("p");
    rest.append(worded("span", "keeps"), more);
    details.append(summary, rest);
    banner.append(worded("b", "question"), text, details);

    if (current) banner.appendChild(worded("p", current === "granted" ? "allowed" : "denied"));

    const actions = document.createElement("div");
    actions.className = "analytics-banner-actions";
    [
      ["granted", "allow"],
      ["denied", "deny"],
    ].forEach(([choice, word]) => {
      const button = worded("button", word);
      button.type = "button";
      button.setAttribute("data-analytics-choice", choice);
      button.setAttribute("data-cta-id", pageName() + "-banner_" + word);
      button.addEventListener("click", () => choose(choice, focusBack));
      actions.appendChild(button);
    });
    banner.appendChild(actions);
    writeWords();

    const footer = standsInPage() && document.querySelector(".site-footer");
    if (footer) {
      banner.classList.add("analytics-banner-inline");
      footer.before(banner);
    } else {
      // Early in the page, so keyboard and screen reader users meet it first.
      const skip = document.querySelector(".skip");
      if (skip && skip.parentNode === document.body) skip.after(banner);
      else document.body.prepend(banner);
      makeFooterRoom();
    }
    if (focusBack) goToBanner();
  }

  function addFooterButton() {
    const list = document.querySelector(".site-footer nav ul");
    if (!list) return;
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "analytics-footer-button";
    button.setAttribute("data-cta-id", pageName() + "-footer_analytics");
    button.addEventListener("click", () => openBanner(button));
    item.appendChild(button);
    list.appendChild(item);
    footerButton = button;
    writeWords();
  }

  // A page marked data-pages styles the question itself, in pages.css.
  function ownLook() {
    return document.documentElement.hasAttribute("data-pages");
  }

  function init() {
    if (!ownLook()) {
      const style = document.createElement("style");
      style.textContent = STYLE;
      document.head.appendChild(style);
    }
    addFooterButton();
    new MutationObserver(writeWords).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    const choice = readChoice();
    if (choice === "granted") {
      start();
    } else {
      // Refused, or an old choice expired: PostHog's ID from before goes too.
      clearAnalyticsStorage();
      if (!choice) openBanner(null, true);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
