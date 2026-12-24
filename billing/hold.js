/*
 * /billing/done holds "Open Ownflow" back until the first answer of GET /v1/billing/status, which billing.js asks for:
 * that request has the server read Stripe again when Stripe's event hasn't arrived, so the app doesn't take a person who
 * has paid for Free. This runs in the head, so the link can't be pressed before billing.js is there. billing.js removes
 * the mark on the first answer. With none, it goes 5 seconds after the request left (billing.js says when by calling
 * ownflowStatusAsked); with no request at all, or no billing.js, after 20 seconds. Without JavaScript nothing is held.
 */
(function () {
  "use strict";
  const page = document.documentElement;
  const release = () => page.removeAttribute("data-app-held");
  page.setAttribute("data-app-held", "");
  let timer = setTimeout(release, 20000);
  window.ownflowStatusAsked = () => {
    window.ownflowStatusAsked = undefined;
    clearTimeout(timer);
    timer = setTimeout(release, 5000);
  };
})();
