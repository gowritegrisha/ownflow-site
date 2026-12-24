/*
 * /billing/done holds "Open Ownflow" back until the first answer of GET /v1/billing/status, which billing.js asks for:
 * that request has the server read Stripe again when Stripe's event hasn't arrived, so the app doesn't take a person who
 * has paid for Free. This runs in the head, so the link can't be pressed before billing.js is there. billing.js removes
 * the mark; with no answer, or no billing.js, it goes by itself after a few seconds. Without JavaScript nothing is held.
 */
(function () {
  "use strict";
  const page = document.documentElement;
  page.setAttribute("data-app-held", "");
  setTimeout(() => page.removeAttribute("data-app-held"), 5000);
})();
