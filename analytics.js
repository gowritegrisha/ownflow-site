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
 * - Otherwise a panel asks, with two equal buttons. PostHog loads only after
 *   "Allow". "Don't allow" is remembered and nothing loads.
 *   The panel stands in the page and never floats, so it lies over nothing: on
 *   the home page after the two stories (#jobs, and at 600 px and below after
 *   the keyboard section #iphone under them), on the pricing page after the
 *   plans (#plans), on the download and meetings pages after the sky, on a page
 *   to read after its first section, and on a page of one screen just above the
 *   footer. "Your account" asks right after the next step, and /account waits
 *   for its first screen. It takes no focus and scrolls nowhere by itself.
 * - The panel and the footer's button are in the language the page shows
 *   (<html lang>): Spanish where the visitor's page is Spanish, else English,
 *   and they follow the page's language button. One answer counts in both.
 * - After "Allow" PostHog also records heatmaps and a replay of the visit,
 *   with everything typed into a field hidden, and page speed. No heatmap, no
 *   scroll depth and no replay on the pricing, account and checkout-done pages:
 *   they print the signed-in email address as page text, which hiding fields
 *   does not cover.
 * - The "Analytics" button in the footer opens the panel again, just above the
 *   footer, with the choice made before. Switching to "Don't allow" stops
 *   PostHog, deletes what it stored (and what this script stored for
 *   analytics), and reloads the page.
 * - A choice is kept for CONSENT_MAX_AGE_DAYS, or until CONSENT_VERSION
 *   changes. Raise it when what is collected, who receives it or how long it is
 *   kept changes, not for a wording fix. Then the panel asks again, and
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
  const KEPT_QUERY_NAMES = ["plan", "currency", "still", "ownflow_internal", "from"];
  const CAMPAIGN_NAME = /^utm_[a-z0-9_]+$/;
  // Only /account with billing sign-in enabled needs the return choice on reload.
  const BILLING_RETURN = /^from=(?:pro|max|withdraw)$/;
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
    if (name === "from") return BILLING_RETURN.test(pair) && !!document.body && document.body.hasAttribute("data-billing-return");
    const known = KEPT_QUERY_NAMES.indexOf(name) >= 0 || CAMPAIGN_NAME.test(name) || APP_SOURCE.test(pair);
    return known && !EMAIL_LIKE.test(decoded(pair));
  }

  // Changes url in place and says whether it did.
  function stripAddress(url, landing = false) {
    let changed = false;
    if (url.search) {
      // Filter the raw pairs, so every kept one keeps its exact spelling.
      const all = url.search.slice(1).split("&");
      // Billing reads the original link. Neither event URLs (including
      // navigation timing) nor same-origin referrers need its src.
      const offer = url.origin === location.origin && /\/(pricing|buy)$/.test(plainPath(url.pathname));
      const kept = all.filter((pair) => {
        if (offer && pairName(pair) === "src") return landing && (pair === "src=" || isKeptPair(pair));
        return isKeptPair(pair);
      });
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
      if (stripAddress(url, true)) window.history.replaceState(window.history.state, "", url.href);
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
        // Mask at collection time too. Session and first-visit properties precede the event filter.
        custom_personal_data_properties: /\/(pricing|buy)$/.test(plainPath(location.pathname)) ? ["src"] : [],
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

  // The panel has one look on every page. The classes are not the ones of the banner before it: a style sheet that a
  // browser still holds from those days would style this markup. The pages of a purchase allow this text by its hash
  // (README.md, "Buying, account and withdrawal").
  const STYLE = `
.analytics-panel {
  box-sizing: border-box;
  padding: 24px 16px;
  font-family: Onest, -apple-system, system-ui, sans-serif;
  text-align: left;
}
.analytics-panel * {
  box-sizing: border-box;
}
.analytics-panel .analytics-panel-box {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 24px;
  max-width: 416px;
  margin: 0 auto;
  padding: 0.25em 14px 12px;
  border: 1px solid #ffffff24;
  border-radius: 18px;
  background: #101629;
  color: #fff;
  font-size: 1rem;
  line-height: 1.25;
  letter-spacing: -0.01em;
}
/* The text asks for 20em beside the two choices. Where that does not fit, on a phone or with larger text, they go below. */
.analytics-panel .analytics-panel-text {
  flex: 99999 1 20em;
  min-width: 0;
  overflow-wrap: anywhere;
}
.analytics-panel .analytics-panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 4px;
}
.analytics-panel .analytics-panel-question {
  flex: 1 1 9em;
  min-width: 0;
  max-width: max-content;
  margin: 0;
  color: #fff;
  font: 600 1rem/1.25 Onest, -apple-system, system-ui, sans-serif;
  letter-spacing: -0.01em;
  text-wrap: balance;
}
.analytics-panel .analytics-panel-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 44px;
  min-height: 44px;
  margin: 0 -6px 0 auto;
  padding: 0 6px;
  border: 0;
  border-radius: 12px;
  background: none;
  color: #dfe3f2;
  font: 400 0.875rem/1.25 Onest, -apple-system, system-ui, sans-serif;
  cursor: pointer;
}
.analytics-panel .analytics-panel-toggle span {
  text-decoration: underline;
  text-decoration-color: #dfe3f280;
  text-underline-offset: 4px;
}
.analytics-panel .analytics-panel-toggle svg {
  flex: none;
}
.analytics-panel .analytics-panel-toggle[aria-expanded="true"] svg {
  transform: scaleY(-1);
}
.analytics-panel .analytics-panel-box p {
  margin: 0;
  padding: 0;
  color: #dfe3f2;
  font-size: 0.875rem;
  line-height: 1.3572;
  text-wrap: pretty;
}
.analytics-panel .analytics-panel-box .analytics-panel-short {
  text-wrap: balance;
}
.analytics-panel .analytics-panel-details p + p,
.analytics-panel .analytics-panel-box .analytics-panel-now {
  margin-top: 10px;
}
.analytics-panel .analytics-panel-link {
  display: inline-flex;
  align-items: center;
  min-width: 44px;
  min-height: 44px;
  margin: 0 -6px;
  padding: 0 6px;
  border-radius: 12px;
  color: #fff;
  font-size: 0.875rem;
  text-decoration: underline;
  text-underline-offset: 4px;
}
/* Both choices from one rule: the same surface, line, size and weight. */
.analytics-panel .analytics-panel-actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5em), 1fr));
  align-content: start;
  gap: 10px;
  flex: 1 1 258px;
  min-width: 0;
  font-size: 0.9375rem;
}
.analytics-panel .analytics-panel-actions button {
  min-width: 0;
  min-height: 44px;
  margin: 0;
  padding: 4px 8px;
  border: 1px solid #9ca4bd;
  border-radius: 22px;
  background: #ffffff0d;
  color: #fff;
  font: 500 0.9375rem/1.2 Onest, -apple-system, system-ui, sans-serif;
  cursor: pointer;
}
.analytics-panel .analytics-panel-actions button:hover {
  background: #ffffff1a;
}
.analytics-panel [hidden] {
  display: none !important;
}
.analytics-panel .analytics-panel-box :focus-visible {
  outline: 2px solid #f6cf93;
  outline-offset: 3px;
}
/* Text stands right above and below these two, so the ring stays inside their 44 px. */
.analytics-panel .analytics-panel-box .analytics-panel-toggle:focus-visible,
.analytics-panel .analytics-panel-box .analytics-panel-link:focus-visible {
  outline-offset: -3px;
}
/* A computer gets one row. The choices keep their place when Details opens. */
@media (min-width: 720px) {
  .analytics-panel .analytics-panel-box {
    max-width: 780px;
    padding: 0.375em 20px 15px;
  }
  .analytics-panel .analytics-panel-toggle {
    margin-left: 4px;
  }
  .analytics-panel .analytics-panel-actions {
    margin-top: 14px;
  }
}
/* A page to read is paper from the sky down, and the home page's stories and keyboard demo end on paper, so between
   two parts of a page the panel brings its own paper. */
main > .sky + .analytics-panel,
#jobs + .analytics-panel,
#iphone + .analytics-panel {
  background: var(--paper);
}
/* In the column of a page to read, the column already keeps the text off the window's edges. */
.w > .analytics-panel {
  padding-inline: 0;
}
@media (max-width: 600px) {
  .w > .analytics-panel {
    margin-inline: -2px;
  }
}
/* Just above the footer, where a short page asks. */
.analytics-panel:has(+ .site-footer) {
  padding: 12px 16px;
}
.analytics-panel:has(+ .on-paper) {
  padding-bottom: 28px;
  background: var(--paper);
}
/* 24 px from the last action of /account to the panel, at the least. */
.account main:has(+ .analytics-panel) {
  padding-bottom: 24px;
}
.account main + .analytics-panel {
  padding-top: 0;
}
:where(html:not([data-pages])) .analytics-footer-button {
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
:where(html:not([data-pages])) .analytics-footer-button:hover {
  color: var(--color-ink, inherit);
}
:where(html:not([data-pages])) .analytics-footer-button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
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
@media print {
  .analytics-panel {
    display: none;
  }
}
`;

  // What the panel and the footer's button say. The footer's button and the two lines about the choice made before kept
  // their words.
  const BANNER_WORDS = {
    en: {
      question: "Allow site analytics?",
      short: "Visits on some pages may be recorded.",
      details: "Details",
      less: "Less",
      sends: "If you allow it, PostHog in the EU receives page views, clicks, scrolling, page speed, checkout events, campaign tags and browser details. It uses your IP address to estimate your location, then discards it.",
      limits: "Heatmaps and session recordings are off on pricing, account and checkout pages. Elsewhere, recordings hide what you type in fields, but can show other page text. Recordings are kept for 30 days and events for one year.",
      keeps: "This browser stores random IDs, visit details and how you found us. Your choice lasts 12 months. Change it anytime under Analytics.",
      privacy: "Privacy",
      allow: "Allow",
      deny: "Don’t allow",
      allowed: "Your choice now: allowed.",
      denied: "Your choice now: not allowed.",
      footer: "Analytics",
      region: "Analytics choice",
    },
    es: {
      question: "¿Permitir analítica web?",
      short: "En algunas páginas se puede grabar tu visita.",
      details: "Detalles",
      less: "Menos",
      sends: "Si lo permites, PostHog recibe en la UE las páginas que visitas, los clics, el desplazamiento, la velocidad de carga, los eventos de pago, las etiquetas de campaña y datos del navegador. Usa tu IP para estimar tu ubicación y luego la descarta.",
      limits: "No hay mapas de calor ni grabaciones en las páginas de precios, cuenta o pago. En las demás se oculta lo que escribes en los campos, pero puede verse el resto del texto. Las grabaciones se guardan 30 días y los eventos, un año.",
      keeps: "Este navegador guarda identificadores aleatorios, datos de tu visita y cómo nos encontraste. Tu elección dura 12 meses. Puedes cambiarla en Analítica.",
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
  // The footer's button when it asked for the panel: the focus goes back to it after the answer.
  let returnTo = null;

  // While Details is open the box above the panel keeps its height. On /account main takes up the free height and would
  // give it to the panel, which would slide up from under the finger; the page grows downward instead. A phone's toolbar
  // changes only the height of the window, so only a new width lets go.
  let held = null;

  function hold(node, height) {
    held = { node: node, minHeight: node.style.minHeight, flex: node.style.flex, width: window.innerWidth };
    // As high as it is now, and higher if what is in it grows: with a flex basis of 0 it would not.
    node.style.flexBasis = "auto";
    node.style.minHeight = height + "px";
  }

  function holdAbove() {
    const node = banner.previousElementSibling;
    if (node) hold(node, node.getBoundingClientRect().height);
  }

  function letGo() {
    if (held) {
      held.node.style.minHeight = held.minHeight;
      held.node.style.flex = held.flex;
    }
    held = null;
  }

  // Where the element above takes up the free height, as main does on /account with its form in the middle of it, it
  // keeps that height when the panel goes, so that nothing in it moves. The panel's room stays empty below it.
  function keepAbove() {
    const node = banner.previousElementSibling;
    // Also the one an earlier answer holds, which takes up no free height while it does.
    const kept = node && ((held && held.node === node) || getComputedStyle(node).flexGrow !== "0");
    const height = kept ? node.getBoundingClientRect().height : 0;
    letGo();
    if (!height) return;
    hold(node, height);
    node.style.flexGrow = "0";
  }

  window.addEventListener("resize", () => {
    if (held && held.width !== window.innerWidth) letGo();
  });

  // Where a first visit is asked: in the page's flow, after the first section that it is safe to stand under. So it lies
  // over nothing, and nothing above it moves. On the pages that are one screen there is no such section.
  function sectionBefore() {
    // "Your account" asks right after the next step, while that is on the screen.
    const next = document.querySelector("[data-analytics-after]");
    if (next) return next.getClientRects().length ? next : null;
    const name = pageName();
    // The two stories, and on a phone the keyboard demo that the home script puts under them.
    if (name === "home") return document.getElementById(window.matchMedia("(max-width: 600px)").matches ? "iphone" : "jobs");
    if (name === "pricing") return document.getElementById("plans");
    // Download and meetings open with a sky; the pages to read, with their first section on paper.
    return document.querySelector("main > .sky:not(.full), main .paper section");
  }

  // /account draws its first screen after this script runs, and the next one after a sign-in. Until then main is busy.
  const screenComing = () => Boolean(document.querySelector("[data-analytics-after]") && document.querySelector("main[aria-busy]"));

  // The question goes where the new screen asks it. One asked for under Analytics stays by the footer.
  function follow(changes) {
    if (changes.some((change) => change.attributeName === "aria-busy")) letGo();
    if (!banner || returnTo || screenComing()) return;
    const section = sectionBefore();
    const footer = document.querySelector(".site-footer");
    if (section ? section.nextElementSibling === banner : footer && footer.previousElementSibling === banner) return;
    letGo();
    place(banner, false);
  }

  // Asked for under Analytics, it stands by the footer, where the visitor is, and nothing scrolls away from them.
  function place(box, asked) {
    const section = !asked && sectionBefore();
    const footer = document.querySelector(".site-footer");
    if (section) section.after(box);
    else if (footer) footer.before(box);
    else document.body.appendChild(box);
  }

  // Taking the panel out shortens the page. A visitor near its end would be scrolled back and see everything above move
  // down, so the page keeps just the room that the window still needs, below the footer and on the footer's ground.
  function takeOutOfPage(box) {
    const y = window.scrollY;
    const root = document.documentElement;
    box.remove();
    const needed = y + root.clientHeight - root.getBoundingClientRect().height;
    if (y > 0 && needed > 0) {
      const room = document.createElement("div");
      room.style.height = needed + "px";
      const footer = document.querySelector(".site-footer");
      if (footer) room.style.background = getComputedStyle(footer).backgroundColor;
      document.body.appendChild(room);
    }
    window.scrollTo({ top: y, behavior: "instant" });
  }

  function choose(choice) {
    const before = readChoice();
    saveChoice(choice);
    const back = returnTo;
    returnTo = null;
    if (banner) {
      keepAbove();
      takeOutOfPage(banner);
    }
    banner = null;
    if (back) {
      back.focus({ preventScroll: true });
      // Only where the footer has moved out of the window.
      back.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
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

  // An element of the panel, with its class, and whose words writeWords fills in.
  function part(tag, name, word) {
    const node = document.createElement(tag);
    if (name) node.className = "analytics-panel-" + name;
    if (word) node.setAttribute("data-analytics-word", word);
    return node;
  }

  function chevron() {
    const SVG = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(SVG, "svg");
    [["width", "10"], ["height", "5"], ["viewBox", "0 0 10 5"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "1.5"], ["aria-hidden", "true"]]
      .forEach(([name, value]) => svg.setAttribute(name, value));
    const line = document.createElementNS(SVG, "path");
    line.setAttribute("d", "M0 0l5 5 5-5");
    svg.appendChild(line);
    return svg;
  }

  // The question, one line about it, the rest under Details, and the two choices. `current` is the choice a visitor has
  // made before, shown when they ask for the panel again.
  function drawBanner(current) {
    const name = pageName();
    const box = part("div", "box");
    const text = part("div", "text");
    const head = part("div", "head");
    const question = part("h2", "question", "question");
    question.tabIndex = -1;

    const short = part("p", "short", "short");
    const details = part("div", "details");
    details.id = "analytics-panel-details";
    details.hidden = true;
    const link = part("a", "link", "privacy");
    link.href = SITE_ROOT + "privacy#site-analytics";
    link.setAttribute("data-cta-id", name + "-banner_privacy");
    details.append(part("p", "", "sends"), part("p", "", "limits"), part("p", "", "keeps"), link);

    const toggle = part("button", "toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", details.id);
    toggle.setAttribute("data-cta-id", name + "-banner_details");
    const label = part("span", "", "details");
    toggle.append(label, chevron());
    toggle.addEventListener("click", () => {
      const opening = details.hidden;
      if (opening) holdAbove();
      details.hidden = !opening;
      short.hidden = opening;
      toggle.setAttribute("aria-expanded", String(opening));
      label.setAttribute("data-analytics-word", opening ? "less" : "details");
      if (!opening) letGo();
      writeWords();
    });

    head.append(question, toggle);
    text.append(head, short, details);
    if (current) text.appendChild(part("p", "now", current === "granted" ? "allowed" : "denied"));

    const actions = part("div", "actions");
    [
      ["granted", "allow"],
      ["denied", "deny"],
    ].forEach(([choice, word]) => {
      const button = part("button", "", word);
      button.type = "button";
      button.setAttribute("data-analytics-choice", choice);
      button.setAttribute("data-cta-id", name + "-banner_" + word);
      button.addEventListener("click", () => choose(choice));
      actions.appendChild(button);
    });

    box.append(text, actions);
    const panel = document.createElement("div");
    panel.className = "analytics-panel";
    panel.setAttribute("role", "region");
    panel.setAttribute("data-analytics-banner", "");
    panel.appendChild(box);
    return panel;
  }

  /** `button` is the footer's, when the visitor asked for the panel; a first visit's takes no focus and scrolls nowhere. */
  function openBanner(button) {
    if (!banner) {
      banner = drawBanner(readChoice());
      // A first visit's question waits for /account's screen, so that nothing lands on it.
      if (button || !screenComing()) place(banner, Boolean(button));
      writeWords();
    } else if (button) {
      letGo();
      place(banner, true);
    }
    if (!button) return;
    returnTo = button;
    banner.scrollIntoView({ block: "nearest", behavior: "instant" });
    banner.querySelector("h2").focus({ preventScroll: true });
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

  function init() {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);
    addFooterButton();
    new MutationObserver(writeWords).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    if (document.querySelector("[data-analytics-after]")) {
      new MutationObserver(follow).observe(document.querySelector("main"), { subtree: true, attributes: true, attributeFilter: ["hidden", "aria-busy"] });
    }
    const choice = readChoice();
    if (choice === "granted") {
      start();
    } else {
      // Refused, or an old choice expired: PostHog's ID from before goes too.
      clearAnalyticsStorage();
      if (!choice) openBanner(null);
    }
  }

  // The script stands at the end of the body, so the page is there to place the panel in. Waiting for DOMContentLoaded
  // would let the browser paint first and then push what is below the panel down.
  if (document.readyState !== "loading" || document.querySelector(".site-footer")) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
