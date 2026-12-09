/*
 * The Mac app's sign-in in the browser ends here: WEB_REDIRECT in
 * apps/desktop/src-tauri/src/session/pkce.rs (voice-app) is https://ownflow.ai/auth/callback.
 * Supabase appends ?code=...&state=... The page hands code, state and an error name, and
 * nothing else, to the app's own scheme, and tells the person they can close the tab.
 *
 * Treat the code as a secret even though PKCE binds it to the app's verifier: a flow
 * that someone else started carries their verifier, not the app's. So this page
 *  - sends the code only to APP_CALLBACK, a constant, never to a URL it was given;
 *  - makes no request of its own and loads nothing from another host (see the CSP);
 *  - stores nothing, logs nothing, and clears the address bar and the history entry
 *    before the stylesheet or the font is requested;
 *  - forgets the code after FORGET_AFTER_MS, without turning a hand-off that worked
 *    into an error;
 *  - does nothing inside a frame, and hands nothing to the app off a Mac.
 * It says "Almost done", never that Ownflow is signed in: the app has not exchanged
 * the code yet and can still refuse it (full beta, paused, closed account). It names
 * no sign-in provider, because it can't tell which one sent the browser here.
 * Keep APP_CALLBACK equal to BETA_REDIRECT and LIMITS equal to parse_callback in
 * apps/desktop/src-tauri/src/session/callback.rs (voice-app).
 */
(function () {
  "use strict";

  var APP_CALLBACK = "ownflow://auth/callback";
  /* The keys and sizes the app's callback parser accepts, and nothing else. */
  var LIMITS = { code: 512, state: 256, error: 64, error_description: 512, error_code: 64 };
  /* The keys the app acts on. The parser drops error_code and error_description, so they
     only pick this page's state and never leave it. */
  var FORWARD = ["code", "state", "error"];
  /* Supabase error codes that mean "start again" (supabase.com/docs/guides/auth/debugging/error-codes). */
  var EXPIRED = ["otp_expired", "flow_state_expired", "flow_state_not_found"];
  /* Supabase's code is valid for 5 minutes and works once (supabase.com/docs/guides/auth/sessions/pkce-flow).
     The app drops its own side after 10 minutes (PENDING_TTL in engine.rs). */
  var FORGET_AFTER_MS = 5 * 60 * 1000;
  var HINT_AFTER_MS = 4000;

  /* 1. Read the address, then clear it, before anything else loads. */
  var query = new URLSearchParams(window.location.search);
  var fragment = window.location.hash.replace(/^#/, "");
  if (window.location.search !== "" || fragment !== "") {
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch (e) {
      /* Not fatal. */
    }
  }

  function pick(params) {
    var out = {};
    Object.keys(LIMITS).forEach(function (key) {
      var value = params.get(key);
      if (value === null || value === "" || value.length > LIMITS[key]) return;
      out[key] = value;
    });
    return out;
  }

  /* Supabase error names are short snake_case words. Anything else becomes a generic
     one, so the app's 64-byte limit always holds. */
  function errorName(value) {
    return /^[a-z_]{1,64}$/.test(value) ? value : "server_error";
  }

  /* Supabase can report a failure in the fragment. Only the error name is taken
     from it. A token in a fragment is never forwarded. */
  function fragmentError(hash) {
    if (hash === "") return null;
    var value = new URLSearchParams(hash).get("error");
    if (value === null) return null;
    return errorName(value);
  }

  function appUrl(fields) {
    var pairs = [];
    FORWARD.forEach(function (key) {
      if (fields[key] !== undefined) pairs.push(encodeURIComponent(key) + "=" + encodeURIComponent(fields[key]));
    });
    return pairs.length ? APP_CALLBACK + "?" + pairs.join("&") : null;
  }

  function framed() {
    try {
      return window.top !== window.self;
    } catch (e) {
      return true;
    }
  }

  /* Ownflow is a Mac app. An iPad asking for the desktop site also says "Macintosh",
     so touch points tell them apart. */
  function onMac() {
    var ua = navigator.userAgent || "";
    return /Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad|iPod/.test(ua) && (navigator.maxTouchPoints || 0) < 2;
  }

  var fields = pick(query);
  if (fields.error !== undefined) fields.error = errorName(fields.error);
  var failedInFragment = fragmentError(fragment);
  if (failedInFragment !== null && fields.error === undefined) fields.error = failedInFragment;
  var failed = fields.error !== undefined;
  /* A code the app would refuse (empty, too long) is not a sign-in. */
  var hasCode = fields.code !== undefined;

  var name;
  if (framed() || (!failed && !hasCode)) {
    name = "nothing-here";
  } else if (!onMac()) {
    name = "no-app";
  } else if (failed) {
    delete fields.code;
    name = EXPIRED.indexOf(fields.error_code) >= 0 ? "expired" : "not-finished";
  } else {
    /* A sign-in the app started in the browser comes with its state. A code without one
       is an email link. */
    name = fields.state !== undefined ? "handed-off" : "handed-off-link";
  }
  /* Only these states hand anything to the app. */
  var target = name === "nothing-here" || name === "no-app" ? null : appUrl(fields);
  query = null;
  fragment = null;

  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var shown = null;
  /* True once the browser lost focus or was hidden after the automatic open: Ownflow most
     likely came forward with the code. */
  var left = false;

  function show(state) {
    shown = state;
    document.querySelectorAll("section[data-state]").forEach(function (el) {
      el.hidden = el.getAttribute("data-state") !== state;
    });
    var heading = document.querySelector('section[data-state="' + state + '"] h1');
    if (heading) document.title = heading.textContent + " — Ownflow";
  }

  function glyph(state) {
    var mark = document.querySelector("[data-glyph]");
    if (mark) mark.setAttribute("data-state", state);
  }

  function open() {
    if (target !== null) window.location.href = target;
  }

  /* After FORGET_AFTER_MS the code is useless to the app, so the page drops it. A sign-in
     with a state keeps it, which only brings Ownflow forward: the app has spent its
     pending sign-in, or still shows its own browser step. An email link has nothing left
     to send, so its button goes.
     If Ownflow came forward, the hand-off worked, and a tab left open must not turn into
     "expired" and ask the person to sign in again. The page only says the link expired
     when the browser never lost focus, which is when the hint showed too. */
  function forget() {
    var handedOff = left;
    if (fields.state !== undefined) {
      target = appUrl({ state: fields.state });
    } else {
      target = null;
      document.querySelectorAll("section[data-state] .act [data-open-app]").forEach(function (el) {
        el.parentNode.hidden = true;
      });
    }
    fields = { state: fields.state };
    if (handedOff) return;
    show("expired");
    glyph("warn");
  }

  /* If the browser never loses focus after the automatic open, Ownflow probably
     didn't come forward: say how to open it, or where to get it. */
  function watchForApp() {
    function away() {
      left = true;
    }
    window.addEventListener("blur", away);
    window.addEventListener("pagehide", away);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") away();
    });
    window.setTimeout(function () {
      if (left || shown !== name) return;
      document.querySelectorAll('section[data-state="' + name + '"] [data-hint]').forEach(function (el) {
        el.hidden = false;
      });
    }, HINT_AFTER_MS);
  }

  function start() {
    document.querySelectorAll("[data-open-app]").forEach(function (el) {
      el.addEventListener("click", open);
    });
    show(name);
    if (name === "handed-off" || name === "handed-off-link") {
      if (reduceMotion) {
        glyph("done");
      } else {
        glyph("work");
        window.setTimeout(function () {
          if (shown === name) glyph("done");
        }, 600);
      }
      watchForApp();
      window.setTimeout(forget, FORGET_AFTER_MS);
      open();
    } else if (name === "expired" || name === "not-finished") {
      glyph("warn");
      /* The app learns that the sign-in failed and shows its own screen. */
      open();
    } else {
      glyph("idle");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
