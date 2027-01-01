/*
 * The sign-up security check for the Ownflow apps, at https://ownflow.ai/captcha.
 *
 * Cloudflare Turnstile runs here, on ownflow.ai, so its script never runs inside an
 * Ownflow app. When the check passes, this page gives the token, and nothing else,
 * to the app that shows it:
 *  - the Mac app frames this page from its own page, MAC_PARENT, and gets
 *    window.parent.postMessage({ token }, MAC_PARENT);
 *  - the iPhone app loads it at the top of a web view with a script message handler
 *    named IPHONE_HANDLER, and gets that handler's postMessage({ token }).
 * For anyone else (another framer, a nested frame, a plain browser tab) the page
 * does nothing: it loads no Turnstile script and renders no widget.
 *
 * Every message is { token: string } and nothing else. An empty token means the
 * last one expired or the check failed, and the app drops the token it holds. The
 * app never sends anything to this page; to get a new token it reloads it.
 *
 * GitHub Pages sends no response headers, so there is no frame-ancestors. Two
 * things stand in for it: the check of location.ancestorOrigins below, and the
 * named target origin of postMessage, which the browser enforces at delivery. The
 * target is never "*". The page keeps the token only in the call that hands it
 * over: never in the address, storage, a cookie, the DOM or the console.
 */
(function () {
  "use strict";

  /* The Mac app's own page. Tokens go to this origin and no other. */
  var MAC_PARENT = "tauri://localhost";
  /* The iPhone app's script message handler. */
  var IPHONE_HANDLER = "ownflow_captcha";
  /* The production Turnstile site key. A site key is public by design. billing.js holds
     the same one (turnstile_site_key), so set both together. While it is empty the page
     does nothing. */
  var SITE_KEY = "";
  /* Explicit rendering, so nothing renders until a host has been found. */
  var ON_TURNSTILE_LOAD = "ownflowCaptchaReady";
  var TURNSTILE_API = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=" + ON_TURNSTILE_LOAD;
  /* A Turnstile token is at most 2048 characters. */
  var TOKEN_MAX = 2048;

  /* The function that hands a message to the app showing this page, or null. */
  function findHost() {
    if (window.top === window.self) {
      var handlers = window.webkit && window.webkit.messageHandlers;
      var handler = handlers && handlers[IPHONE_HANDLER];
      if (!handler || typeof handler.postMessage !== "function") return null;
      return function (message) {
        handler.postMessage(message);
      };
    }
    /* Framed: only directly by the Mac app's page, with nothing above it. */
    var ancestors = window.location.ancestorOrigins;
    if (window.parent !== window.top || !ancestors || ancestors.length !== 1 || ancestors[0] !== MAC_PARENT) {
      return null;
    }
    var parent = window.parent;
    return function (message) {
      parent.postMessage(message, MAC_PARENT);
    };
  }

  var send = findHost();
  if (!send || !SITE_KEY) return;

  function hand(token) {
    send({ token: typeof token === "string" && token.length <= TOKEN_MAX ? token : "" });
  }

  function drop() {
    hand("");
  }

  var rendered = false;
  window[ON_TURNSTILE_LOAD] = function () {
    if (rendered) return;
    rendered = true;
    window.turnstile.render(document.getElementById("captcha"), {
      sitekey: SITE_KEY,
      action: "app_email",
      appearance: "interaction-only",
      size: "normal",
      /* No hidden input holding the token in the DOM. */
      "response-field": false,
      callback: hand,
      "expired-callback": drop,
      "timeout-callback": drop,
      "unsupported-callback": drop,
      "error-callback": function () {
        drop();
        /* Handled: Turnstile logs nothing to the console. */
        return true;
      },
    });
  };

  var script = document.createElement("script");
  script.src = TURNSTILE_API;
  script.async = true;
  document.head.appendChild(script);
})();
