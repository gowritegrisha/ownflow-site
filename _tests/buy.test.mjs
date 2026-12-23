// /buy, the page before the payment, in headless Chrome against the pretend
// server of pay-harness.mjs:
//
//   node --test _tests/buy.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// browser cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRO, SESSION, setup, word } from "./pay-harness.mjs";

const GO = "[data-buy-continue]";
const BOX = "#buy-consent";
const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;

describe("buy, sales closed (the site as it is)", { skip }, () => {
  let t;
  before(async () => (t = await setup({ salesOpen: false })));
  after(async () => t?.close());

  for (const [who, session] of [["signed out", null], ["signed in", SESSION]]) {
    test(`${who}: says so, shows no way to pay and calls nothing`, async () => {
      await t.fresh({ session });
      await t.open("buy");
      await t.sees(word("payments_closed"));
      for (const selector of [GO, BOX, "[data-signin] button", "[data-buy-price]"]) assert.equal(await t.visible(selector), false, selector);
      assert.deepEqual(t.calls(), []);
      assert.ok(!t.srv.log.some((r) => r.path === "/sb/supabase.js"), "no sign-in library");
      await t.click(GO);
      await t.page.wait(100);
      assert.deepEqual(t.calls(), []);
      assert.deepEqual(t.page.problems, []);
    });
  }

  test("in Spanish too, with lang set", async () => {
    await t.fresh({ language: "es-ES" });
    await t.open("buy");
    await t.sees(word("payments_closed", {}, "es"));
    assert.equal(await t.page.js("document.documentElement.lang"), "es");
  });
});

describe("buy, sales open", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  async function ready(options = {}) {
    await t.fresh({ session: SESSION, ...options });
    await t.open("buy");
    assert.ok(await t.page.until("document.querySelector('[data-buy-continue]').checkVisibility()"), "ready to buy");
  }

  test("signed out: the facts and the seller, Google or email, and no button to pay", async () => {
    await t.fresh();
    await t.open("buy");
    await t.sees(word("buy_fourteen_days"));
    await t.sees("[[seller: name]]");
    await t.sees(word("buy_link"));
    assert.equal(await t.visible(GO), false);
    await t.click("[data-action=sign_in_google]");
    assert.ok(await t.page.until("window.__sb && window.__sb.calls.some((c) => c[0] === 'signInWithOAuth')"));
    const call = await t.page.js("window.__sb.calls.find((c) => c[0] === 'signInWithOAuth')[1]");
    assert.equal(call.provider, "google");
    assert.equal(call.options.redirectTo, `${t.base}/buy`);
  });

  test("email: a wrong address, too many emails, a wrong code, then in", async () => {
    await t.fresh();
    await t.open("buy");
    await t.type("#signin-email", "nobody");
    await t.click("[data-cta-id=buy-send_code]");
    await t.sees(word("err_email_invalid"));
    await t.type("#signin-email", "limit@example.com");
    await t.click("[data-cta-id=buy-send_code]");
    await t.sees(word("err_too_many_emails"));
    await t.type("#signin-email", "new@example.com");
    await t.click("[data-cta-id=buy-send_code]");
    await t.sees(word("sign_in_code_sent", { email: "new@example.com" }));
    await t.type("#signin-code", "000");
    await t.click("[data-cta-id=buy-verify_code]");
    await t.sees(word("err_code_wrong"));
    await t.type("#signin-code", "1234567890");
    await t.click("[data-cta-id=buy-verify_code]");
    await t.sees(word("buy_for_account", { email: "new@example.com" }));
    assert.equal(await t.visible(GO), true);
  });

  test("back from the sign-in email's button, the code leaves the address bar", async () => {
    await t.fresh();
    await t.open("buy?code=abc");
    await t.sees(word("buy_for_account", { email: "name@example.com" }));
    assert.equal(await t.page.js("location.search"), "");
  });

  test("the price and currency are the server's: euros in Madrid, dollars in New York", async () => {
    await ready();
    assert.equal(await t.text("[data-buy-price]"), "€18");
    assert.equal(await t.text("[data-buy-tax]"), word("tax_eur"));
    await ready({ timezone: "America/New_York" });
    assert.equal(await t.text("[data-buy-price]"), "US$18");
    assert.equal(await t.text("[data-buy-tax]"), word("tax_usd"));
  });

  test("without the box, Continue to payment only asks for it", async () => {
    await ready();
    assert.equal(await t.page.js("document.querySelector('#buy-consent').checked"), false);
    assert.equal(await t.text(GO), "Continue to payment");
    await t.click(GO);
    await t.sees(word("buy_box_needed"));
    await t.page.wait(150);
    assert.deepEqual(t.calls("/billing/checkout"), []);
    assert.deepEqual(t.stripePages, []);
  });

  test("with the box, one checkout that carries the consent, then Stripe", async () => {
    await ready();
    t.srv.state.delay = 150;
    await t.click(BOX);
    await t.page.js("(() => { const b = document.querySelector('[data-buy-continue]'); b.click(); b.click(); })()");
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
    const calls = t.calls("/billing/checkout");
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].body, {
      plan_id: "pro",
      currency: "eur",
      consent: { terms_version: "2027-01-15.1", starts_now: true, language: "en" },
    });
    assert.deepEqual(t.events(), [["checkout_started", { plan_id: "pro", currency: "eur", trial_days: 0 }]]);
  });

  test("new terms since the page loaded: the box comes unticked and the next press carries the new version", async () => {
    await ready();
    t.srv.state.terms_version = "2027-02-01.1";
    await t.click(BOX);
    await t.click(GO);
    await t.sees(word("buy_terms_changed"));
    assert.equal(await t.page.js("document.querySelector('#buy-consent').checked"), false);
    await t.click(BOX);
    await t.click(GO);
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
    assert.equal(t.calls("/billing/checkout").at(-1).body.consent.terms_version, "2027-02-01.1");
  });

  test("the consent names the page's language, and terms withdrawn meanwhile close the sale", async () => {
    await ready({ language: "es-ES" });
    await t.click(BOX);
    t.srv.state.terms_version = null;
    await t.click(GO);
    await t.sees(word("payments_closed", {}, "es"));
    assert.equal(t.calls("/billing/checkout")[0].body.consent.language, "es");
    assert.equal(await t.visible(GO), false);
  });

  test("already on Pro: says so, with the account page and no way to pay", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    await t.open("buy");
    await t.sees(word("buy_already_pro"));
    assert.equal(await t.visible(GO), false);
    assert.equal(await t.visible("[data-cta-id=buy-go_to_account]"), true);
  });

  test("a payment still being confirmed: don't pay again", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = { ...PRO, status: "incomplete" };
    await t.open("buy");
    await t.sees(word("still_checking"));
    assert.equal(await t.visible(GO), false);
  });

  test("bought in another tab, or closed at the server, after the page loaded", async () => {
    await ready();
    await t.click(BOX);
    t.srv.state.sub = PRO;
    await t.click(GO);
    await t.sees(word("buy_already_pro"));
    await ready();
    await t.click(BOX);
    t.srv.state.sales = false;
    await t.click(GO);
    await t.sees(word("payments_closed"));
    assert.equal(await t.visible(GO), false);
    assert.deepEqual(t.stripePages, []);
  });

  for (const [name, change] of [["a price", { prices: undefined }], ["accepted terms", { terms_version: null }]]) {
    test(`without ${name} from the server nothing is sold`, async () => {
      await t.fresh({ session: SESSION });
      Object.assign(t.srv.state, change);
      await t.open("buy");
      await t.sees(word("payments_closed"));
      assert.equal(await t.visible(GO), false);
    });
  }

  test("server not reached: says so, and Retry loads the offer", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.fail["GET /billing/status"] = "down";
    await t.open("buy");
    await t.sees(word("err_network"));
    assert.equal(await t.visible(GO), false);
    t.srv.state.fail = {};
    await t.click("[data-buy-retry]");
    await t.sees(word("buy_for_account", { email: "name@example.com" }));
  });

  test("use another account: signs out here and offers sign-in again", async () => {
    await ready();
    await t.click(BOX);
    await t.click("[data-buy-other]");
    await t.sees(word("buy_signed_out_lead"));
    assert.equal(await t.visible(GO), false);
    assert.equal(await t.page.js("localStorage.getItem('sb-vppwhrhiegiqijxupxvn-auth-token')"), null);
    await t.type("#signin-email", "other@example.com");
    await t.click("[data-cta-id=buy-send_code]");
    await t.sees(word("sign_in_code_label"));
    await t.type("#signin-code", "1234567890");
    await t.click("[data-cta-id=buy-verify_code]");
    await t.sees(word("buy_for_account", { email: "other@example.com" }));
    assert.equal(await t.page.js("document.querySelector('#buy-consent').checked"), false);
  });

  test("the switch turns the page to Spanish, keeps the choice and leaves the box", async () => {
    await ready();
    await t.click(BOX);
    await t.click("[data-lang=es]");
    // The marks read the same in both languages, so wait for the language itself.
    assert.ok(await t.page.until("document.documentElement.lang === 'es'"));
    await t.sees(word("buy_box", {}, "es"));
    assert.equal(await t.page.js("document.documentElement.lang"), "es");
    assert.equal(await t.text(GO), word("continue_to_payment", {}, "es"));
    assert.equal(await t.page.js("document.querySelector('[data-lang=es]').getAttribute('aria-pressed')"), "true");
    assert.equal(await t.page.js("document.querySelector('#buy-consent').checked"), true);
    await t.page.reload();
    await t.sees(word("buy_box", {}, "es"));
    await t.click("[data-lang=en]");
    await t.sees(word("buy_box"));
  });

  test("keyboard only: tick the box and continue", async () => {
    await ready();
    await t.tabTo(BOX);
    await t.key("Space");
    await t.tabTo(GO);
    await t.key("Enter");
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
  });

  test("phone and desktop width: no sideways scroll", async () => {
    for (const width of [360, 390, 1440]) {
      for (const language of ["en-GB", "es-ES"]) {
        await ready({ width, language });
        await t.fits(`${language} ${width}`);
      }
    }
    assert.deepEqual(t.page.problems, []);
  });
});
