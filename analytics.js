/*
 * Site analytics: PostHog (EU), only after the visitor says yes.
 *
 * First, for every visitor and whatever the switch below says: sign-in values
 * (a code, a token, an Auth error) leave the address bar. See cleanAddress.
 *
 * Off while posthog_key below is empty. The script then stops on its first
 * lines after that: no banner, nothing stored, no listener, nothing else loaded.
 *
 * With a key:
 * - Do Not Track or Global Privacy Control on: never asked, never counted.
 * - Otherwise a banner asks, with two equal buttons. PostHog loads only after
 *   "Allow". "Don't allow" is remembered and nothing loads.
 * - The "Analytics" button in the footer opens the banner again. Switching to
 *   "Don't allow" stops PostHog, deletes what it stored, and reloads the page.
 * - A choice is kept for CONSENT_MAX_AGE_DAYS, or until CONSENT_VERSION
 *   changes (bump it when the analytics wording in privacy.html changes).
 *   Then the banner asks again, and PostHog's stored ID is deleted first.
 *
 * Events, named in docs/brand/analytics.md in the voice-app repo:
 *   $pageview, $pageleave  PostHog's own
 *   download_click         a link to the disk image, with cta_id if it has one
 *   cta_click              any other element with data-cta-id
 *   outbound_click         a link to another host
 *   checkout_started       billing.js, before the browser goes to Stripe Checkout
 *   checkout_done          billing.js, on /billing/done once Stripe reports the plan
 * utm_* parameters on the page where the visitor says yes are added to every
 * event of that session.
 */
(function () {
  "use strict";

  // ---- sign-in values leave the address first ------------------------------
  // A sign-in code, token or Auth error can reach any page: Supabase falls
  // back to the Site URL, and its implicit flow puts tokens in the fragment.
  // They leave the address before anything else in this script runs, so
  // before the key check, the privacy signals and the choice: every visitor's
  // address bar, copied link and bookmark is clean, and PostHog, if it loads
  // later, can't see them in the page view, its storage or the next referrer.
  // billing.js reads its own sign-in code first on the pages where it runs.
  const SIGN_IN_QUERY_NAMES = ["code", "state", "error", "error_code", "error_description", "token_hash", "type"];
  // The token names the app's own callback treats as tokens (callback.rs).
  const TOKEN_FRAGMENT_NAMES = ["access_token", "refresh_token", "provider_token", "provider_refresh_token", "id_token"];

  function pairName(pair) {
    const raw = pair.split("=")[0].replace(/\+/g, " ");
    try {
      return decodeURIComponent(raw);
    } catch (e) {
      return raw;
    }
  }

  (function cleanAddress() {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.search) {
        // Filter the raw pairs, so every other name keeps its exact spelling.
        const all = url.search.slice(1).split("&");
        const kept = all.filter((pair) => SIGN_IN_QUERY_NAMES.indexOf(pairName(pair)) < 0);
        if (kept.length !== all.length) {
          url.search = kept.join("&");
          changed = true;
        }
      }
      if (url.hash.length > 1) {
        const names = url.hash.slice(1).split("&").map(pairName);
        // A plain anchor (#site-analytics) names none of these and stays.
        if (names.some((name) => SIGN_IN_QUERY_NAMES.indexOf(name) >= 0 || TOKEN_FRAGMENT_NAMES.indexOf(name) >= 0)) {
          url.hash = "";
          changed = true;
        }
      }
      // Replaces the current history entry; the Back button gains nothing.
      if (changed) window.history.replaceState(window.history.state, "", url.href);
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
  if (privacySignalOn()) return;

  const CONSENT_KEY = "ownflow_analytics_consent";
  const CONSENT_VERSION = 2;
  const CONSENT_MAX_AGE_DAYS = 365;
  const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
  const DOWNLOAD_PATH = /\/releases\/(?:latest\/)?download\/|\.dmg$/i;

  let started = false;
  const pending = [];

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

  // Everything PostHog may have stored. Run on refusal and on withdrawal.
  function clearPostHogStorage() {
    [window.localStorage, window.sessionStorage].forEach((store) => {
      try {
        Object.keys(store).forEach((key) => {
          if (key.indexOf("ph_") === 0 || key.indexOf("__ph_") === 0) store.removeItem(key);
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

  function assetsHost(apiHost) {
    return apiHost.replace(".i.posthog.com", "-assets.i.posthog.com");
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
      send(name, clean);
      return true;
    },
  });

  function onClick(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    const el = event.target instanceof Element ? event.target.closest("a[href], [data-cta-id]") : null;
    if (!el || el.closest("[data-analytics-banner]")) return;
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
    if (web) properties.link_url = url.origin + url.pathname;
    if (web && DOWNLOAD_PATH.test(url.pathname)) {
      properties.file_name = url.pathname.split("/").pop();
      send("download_click", properties);
    } else if (ctaId) {
      send("cta_click", properties);
    } else if (web && url.hostname !== window.location.hostname) {
      properties.link_host = url.hostname;
      send("outbound_click", properties);
    }
  }

  function start() {
    if (started) return;
    started = true;
    document.addEventListener("click", onClick);
    document.addEventListener("auxclick", onClick);
    const utm = landingUtm();
    const script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = assetsHost(config.posthog_api_host) + "/static/array.js";
    script.onload = () => {
      const posthog = window.posthog;
      if (!posthog || typeof posthog.init !== "function") return;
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
        capture_heatmaps: false,
        capture_exceptions: false,
        capture_performance: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        mask_personal_data_properties: true,
        respect_dnt: true,
        // Runs before PostHog captures the first pageview.
        loaded: (ph) => {
          if (Object.keys(utm).length) ph.register_for_session(utm);
          pending.splice(0).forEach((item) => send(item[0], item[1]));
        },
      });
    };
    document.head.appendChild(script);
  }

  function withdraw() {
    const posthog = window.posthog;
    try {
      if (posthog && posthog.__loaded) {
        posthog.opt_out_capturing();
        posthog.set_config({ disable_persistence: true });
      }
    } catch (e) {
      // Reloading below stops it anyway.
    }
    clearPostHogStorage();
    window.location.reload();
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
.analytics-banner p {
  margin: 0 0 0.75rem;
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

  let banner = null;

  function closeBanner(focusBack) {
    if (banner) banner.remove();
    banner = null;
    if (focusBack) focusBack.focus();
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
      clearPostHogStorage();
    }
  }

  function openBanner(focusBack) {
    if (banner) return;
    const current = readChoice();
    banner = document.createElement("div");
    banner.className = "analytics-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", "Analytics choice");
    banner.setAttribute("data-analytics-banner", "");

    const text = document.createElement("p");
    text.textContent =
      "Can we count this visit? If you allow it, this site sends the pages you open and the main buttons you click to PostHog in the EU, and keeps a random ID in this browser. Nothing is sent until you choose. ";
    const more = document.createElement("a");
    more.href = SITE_ROOT + "privacy.html#site-analytics";
    more.textContent = "Privacy";
    text.appendChild(more);
    banner.appendChild(text);

    if (current) {
      const now = document.createElement("p");
      now.textContent = current === "granted" ? "Your choice now: allowed." : "Your choice now: not allowed.";
      banner.appendChild(now);
    }

    const actions = document.createElement("div");
    actions.className = "analytics-banner-actions";
    [
      ["granted", "Allow"],
      ["denied", "Don't allow"],
    ].forEach((pair) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-analytics-choice", pair[0]);
      button.textContent = pair[1];
      button.addEventListener("click", () => choose(pair[0], focusBack));
      actions.appendChild(button);
    });
    banner.appendChild(actions);

    // Early in the page, so keyboard and screen reader users meet it first.
    const skip = document.querySelector(".skip");
    if (skip && skip.parentNode === document.body) skip.after(banner);
    else document.body.prepend(banner);
    if (focusBack) banner.querySelector("button").focus();
  }

  function addFooterButton() {
    const list = document.querySelector(".site-footer nav ul");
    if (!list) return;
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "analytics-footer-button";
    button.textContent = "Analytics";
    button.addEventListener("click", () => openBanner(button));
    item.appendChild(button);
    list.appendChild(item);
  }

  function init() {
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.appendChild(style);
    addFooterButton();
    const choice = readChoice();
    if (choice === "granted") {
      start();
    } else {
      // Refused, or an old choice expired: PostHog's ID from before goes too.
      clearPostHogStorage();
      if (!choice) openBanner(null);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
