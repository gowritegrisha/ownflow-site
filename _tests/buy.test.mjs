// /buy, the page before the payment, in headless Chrome against the pretend
// server of pay-harness.mjs:
//
//   node --test _tests/buy.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// browser cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRICES, PRO, SESSION, SITE, setup, word } from "./pay-harness.mjs";

const GO = "[data-buy-continue]";
const BOX = "#buy-consent";
const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;

// The seller's details as buy.html has them: a [[seller: …]] mark until the sale
// day, the real value from then on. Each is one or the other, never another mark.
function sellerDetails() {
  const html = fs.readFileSync(path.join(SITE, "buy.html"), "utf8");
  const line = html.match(/<p class="seller">(.*?)<\/p>/s)?.[1] ?? "";
  const text = line
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  const found = text.match(/^Provided by (.+?), Ownflow, (.+), support@ownflow\.ai$/);
  assert.ok(found, `the seller line of buy.html: ${text}`);
  const [, name, address] = found;
  for (const [key, value] of Object.entries({ name, address })) {
    if (value !== `[[seller: ${key}]]`) assert.doesNotMatch(value, /\[\[|\]\]/, `seller ${key}`);
  }
  assert.doesNotMatch(text, /\+\s?\d[\d\s().-]{6,}/, `the seller line of buy.html: ${text}`);
  return { name, address };
}

describe("buy, sales closed (the site as it is)", { skip }, () => {
  let t;
  before(async () => (t = await setup({ salesOpen: false })));
  after(async () => t?.close());

  for (const [who, session] of [["signed out", null], ["signed in", SESSION]]) {
    test(`${who}: says so, shows no way to pay and calls nothing`, async () => {
      await t.fresh({ session });
      await t.open("buy");
      await t.sees(word("buy_closed"));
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
    await t.sees(word("buy_closed", {}, "es"));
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

  // Pro given, not bought: the account holds no subscription, and a purchase would buy it nothing.
  for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
    test(`Pro by a grant, ${lang}: already on Pro, and nothing to pay`, async () => {
      // The server sends no price with a grant; a price sent all the same sells nothing either.
      for (const prices of [PRICES, []]) {
        await t.fresh({ session: SESSION, language });
        Object.assign(t.srv.state, { prices, extra: { granted_plan_id: "pro" } });
        await t.open("buy");
        await t.sees(word("buy_already_pro", {}, lang));
        for (const selector of [GO, BOX, "[data-buy-price]", "[data-signin] button"]) assert.equal(await t.visible(selector), false, selector);
        assert.deepEqual(t.calls().map((c) => c.route), ["/billing/status"]);
        assert.deepEqual(t.page.problems, []);
      }
    });
  }

  test("signed out: what Pro is and the conditions, Google or email, and no button to pay", async () => {
    await t.fresh();
    await t.open("buy");
    await t.sees(word("buy_get"));
    await t.sees("Renews every month. Cancel any time. Withdraw within 14 days and get it all back.");
    await t.sees(sellerDetails().name, "footer");
    assert.equal(await t.visible(GO), false);
    await t.click("[data-action=sign_in_google]");
    assert.ok(await t.page.until("window.__sb && window.__sb.calls.some((c) => c[0] === 'signInWithOAuth')"));
    const call = await t.page.js("window.__sb.calls.find((c) => c[0] === 'signInWithOAuth')[1]");
    assert.equal(call.provider, "google");
    assert.equal(call.options.redirectTo, `${t.base}/buy`);
  });

  test("signed out: nothing but the card's padding above its first line", async () => {
    await t.fresh();
    await t.open("buy");
    await t.sees(word("buy_signed_out_lead"));
    assert.equal(await t.page.js("getComputedStyle(document.querySelector('[data-buy-view=signed_out] .price')).marginTop"), "0px");
  });

  for (const [language, lang, price] of [["en-GB", "en", "€18"], ["es-ES", "es", "18 €"]]) {
    test(`signed out, ${lang}: the price and Tax included come first, with nothing asked of the server`, async () => {
      await t.fresh({ language });
      await t.open("buy");
      await t.sees(word("buy_signed_out_lead", {}, lang));
      assert.equal((await t.text("[data-buy-view=signed_out] .price")).replace(/\s+/g, " "), `${price} ${word("buy_price_month", {}, lang)}`.replace(/\s+/g, " "));
      assert.equal(await t.text("[data-buy-view=signed_out] .vat"), word("tax_eur", {}, lang));
      assert.equal(await t.page.js("document.querySelector('[data-buy-view=signed_out]').firstElementChild.className"), "price");
      assert.deepEqual(t.calls(), []);
    });
  }

  test("the price written for a signed-out visitor is the pricing page's", () => {
    const read = (name) => fs.readFileSync(path.join(SITE, name), "utf8");
    const [, pro, max] = read("buy.html").match(/data-pro="(\d+)" data-max="(\d+)"/);
    const listed = [...read("pricing.html").matchAll(/<p class="pr"><small data-u>€<\/small>(\d+)/g)].map((m) => Number(m[1]) * 100);
    assert.deepEqual([0, Number(pro), Number(max)], listed.slice(0, 3));
    // The figure typed inside the span, which stands until the script writes its own, is the same one.
    assert.equal(Number(read("buy.html").match(/data-buy-list-price [^>]*>€(\d+)</)[1]) * 100, Number(pro));
  });

  test("who it sells to, before sign-in and above the box, in both languages", async () => {
    // Each state has its own line: it has to be the one on screen, and stand above what a buyer does next.
    const stands = (view, next) => t.page.js(`(() => {
      const line = document.querySelector("[data-buy-view=${view}] [data-word=buy_where]");
      return line.checkVisibility() && line.getBoundingClientRect().bottom <= document.querySelector("${next}").getBoundingClientRect().top;
    })()`);
    for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
      await t.fresh({ language });
      await t.open("buy");
      await t.sees(word("buy_signed_out_lead", {}, lang));
      assert.equal(await t.text("[data-buy-view=signed_out] [data-word=buy_where]"), word("buy_where", {}, lang));
      assert.equal(await stands("signed_out", "[data-signin]"), true, `${lang} signed out`);
      await ready({ language });
      assert.equal(await t.text("[data-buy-view=ready] [data-word=buy_where]"), word("buy_where", {}, lang));
      assert.equal(await stands("ready", ".agree"), true, `${lang} signed in`);
    }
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

  test("a word file that doesn't load: the other language's is used, and lang says so", async () => {
    await t.fresh({ session: SESSION, language: "es-ES" });
    t.srv.state.noWords = ["es"];
    await t.open("buy");
    await t.sees(word("buy_for_account", { email: "name@example.com" }));
    assert.equal(await t.page.js("document.documentElement.lang"), "en");
    await t.sees("Start Pro now. I agree to the terms.");
    await t.click(BOX);
    await t.click(GO);
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
    assert.equal(t.calls("/billing/checkout")[0].body.consent.language, "en");
  });

  test("no word file at all: nothing is offered and no checkout can go out", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.noWords = ["en", "es"];
    await t.open("buy");
    assert.equal(await t.text(".card"), "Payments aren’t open right now. Nothing was charged.");
    for (const selector of [GO, BOX, "[data-signin] button", "[data-buy-price]"]) assert.equal(await t.visible(selector), false, selector);
    assert.doesNotMatch(await t.text("body"), /\[\[words:/);
    await t.page.js("(() => { document.querySelector('#buy-consent').checked = true; document.querySelector('[data-buy-form]').requestSubmit(); })()");
    await t.page.wait(150);
    assert.deepEqual(t.calls(), []);
    assert.deepEqual(t.stripePages, []);
  });

  for (const key of ["buy_conditions", "buy_box", "buy_box_terms"]) {
    test(`a word file without ${key}: nothing is sold`, async () => {
      const partial = await setup({ words: (lang, words) => Object.fromEntries(Object.entries(words).filter(([name]) => name !== key)) });
      try {
        await partial.fresh({ session: SESSION });
        await partial.open("buy");
        await partial.sees(word("buy_closed"));
        assert.equal(await partial.visible(GO), false);
        assert.deepEqual(partial.calls(), []);
      } finally {
        await partial.close();
      }
    });
  }

  test("the price and currency are the server's: euros in Madrid, dollars in New York", async () => {
    await ready();
    assert.equal(await t.text("[data-buy-price]"), "€18");
    assert.equal(await t.text("[data-buy-tax]"), "Tax included");
    await ready({ timezone: "America/New_York" });
    assert.equal(await t.text("[data-buy-price]"), "$18");
    assert.equal(await t.text("[data-buy-tax]"), "Plus US sales tax where it applies");
    await ready({ timezone: "America/New_York", language: "es-ES" });
    assert.match(await t.text("[data-buy-price]"), /^18\s\$$/);
    assert.equal(await t.text(".price small"), "al mes");
  });

  // The five drawn states, with the sentences of the design written out: the
  // word files must hold them exactly.
  const PAY = {
    "en-GB": [
      "Ownflow Pro", "€18 a month", "Tax included",
      "6 hours of cloud calls a month, notes for every call, and Rewrite on your Mac.",
      "Renews every month. Cancel any time. Withdraw within 14 days and get it all back.",
      "For people in the EU and the US.",
      "Start Pro now. I agree to the terms.", "Continue to payment", "For name@example.com Change",
    ],
    "es-ES": [
      "Ownflow Pro", "18 € al mes", "Impuestos incluidos",
      "6 horas de llamadas en la nube al mes, notas de cada llamada y Rewrite en tu Mac.",
      "Se renueva cada mes. Cancela cuando quieras. Desiste en un plazo de 14 días y recupera todo.",
      "Para personas de la UE y de Estados Unidos.",
      "Quiero Pro ya. Acepto las condiciones.", "Continuar al pago", "Para name@example.com Cambiar",
    ],
  };
  const PROVIDED_BY = { "en-GB": "Provided by", "es-ES": "Presta el servicio" };
  const flat = (text) => text.replace(/\s+/g, " ").trim();

  test("pay, in both languages: the approved words, in the fixed order", async () => {
    const { name, address } = sellerDetails();
    for (const [language, lines] of Object.entries(PAY)) {
      await ready({ language });
      assert.equal(flat(await t.text("main")), flat(lines.join(" ")), language);
      assert.equal(flat(await t.text(".seller")), `${PROVIDED_BY[language]} ${name}, Ownflow, ${address}, support@ownflow.ai`);
      assert.equal(await t.page.js("document.querySelector('[data-cta-id=buy-withdraw]').pathname"), "/withdraw");
      assert.equal(await t.page.js("document.querySelector('[data-cta-id=buy-terms]').pathname"), "/terms");
      assert.equal(await t.visible(".mark"), true);
    }
  });

  test("Withdraw opens /withdraw, and the terms link does not tick the box", async () => {
    await ready();
    await t.page.js("document.querySelector('[data-cta-id=buy-terms]').addEventListener('click', (e) => e.preventDefault())");
    await t.click("[data-cta-id=buy-terms]");
    assert.equal(await t.page.js("document.querySelector('#buy-consent').checked"), false);
    await t.click("[data-cta-id=buy-withdraw]");
    assert.ok(await t.page.until("location.pathname === '/withdraw'"));
  });

  test("pay_tick: the button is active, the error shows, the box gets the focus, nothing opens", async () => {
    for (const [language, message] of [["en-GB", "Tick the box first."], ["es-ES", "Marca antes la casilla."]]) {
      await ready({ language });
      assert.equal(await t.page.js("document.querySelector('[data-buy-continue]').getAttribute('aria-disabled')"), null);
      assert.equal(await t.visible("#buy-box-error"), false);
      await t.tabTo(GO);
      await t.key("Enter");
      assert.equal(await t.text("#buy-box-error"), message);
      assert.equal(await t.page.js("document.activeElement.id"), "buy-consent");
      assert.equal(await t.page.js("document.querySelector('#buy-consent').getAttribute('aria-invalid')"), "true");
      assert.equal(await t.page.js("document.querySelector('#buy-consent').getAttribute('aria-describedby')"), "buy-box-error");
      await t.page.wait(100);
      assert.deepEqual(t.calls("/billing/checkout"), []);
      assert.deepEqual(t.stripePages, []);
      await t.click(BOX);
      assert.equal(await t.visible("#buy-box-error"), false);
    }
  });

  test("pay_have and pay_closed: one sentence in the card", async () => {
    for (const [language, have, closed] of [
      ["en-GB", "You’re already on Pro, so nothing was charged.", "Payments aren’t open right now. Nothing was charged."],
      ["es-ES", "Ya tienes Pro, así que no se te ha cobrado nada.", "Ahora mismo no se puede pagar. No se te ha cobrado nada."],
    ]) {
      await t.fresh({ session: SESSION, language });
      t.srv.state.sub = PRO;
      await t.open("buy");
      await t.sees(have);
      assert.equal(flat(await t.text(".card")), have);
      await t.fresh({ session: SESSION, language });
      t.srv.state.prices = [];
      await t.open("buy");
      await t.sees(closed);
      assert.equal(flat(await t.text(".card")), closed);
    }
  });

  test("a failed payment or a paused plan goes to /account", async () => {
    for (const status of ["past_due", "unpaid", "paused"]) {
      await t.fresh({ session: SESSION });
      t.srv.state.sub = { ...PRO, status };
      await t.page.open(`${t.base}/buy`);
      assert.ok(await t.page.until("/^\\/account(\\.html)?$/.test(location.pathname) && !!document.querySelector('[data-plan-box] .plan-name')"), status);
      assert.deepEqual(t.calls("/billing/checkout"), []);
    }
  });

  test("without the box, Continue to payment only asks for it", async () => {
    await ready();
    assert.equal(await t.page.js("document.querySelector('#buy-consent').checked"), false);
    assert.equal(await t.text(GO), "Continue to payment");
    await t.click(GO);
    await t.sees(word("buy_box_needed"));
    assert.equal(await t.page.js("document.activeElement.id"), "buy-consent");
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

  // The checkout's purchase_source: sent only to a server that asks, from the link's src.
  async function sent({ url = "buy", extra = { takes_purchase_source: true }, session = SESSION } = {}) {
    await t.fresh({ session });
    t.srv.state.extra = extra;
    await t.open(url);
    assert.ok(await t.page.until("document.querySelector('[data-buy-continue]').checkVisibility()"), "ready to buy");
    await t.click(BOX);
    await t.click(GO);
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
    return t.calls("/billing/checkout").at(-1).body;
  }

  for (const [url, source] of [
    ["buy", "website"],
    ["buy?src=first_run", "first_run"],
    ["buy?src=customer_123", undefined],
    ["buy?src=first_run&src=settings", undefined],
    ["buy?src=", undefined],
    ["buy?src=history_wall&utm_source=x", "history_wall"],
    ["buy?src=name%40example.com", undefined],
    ["buy?src=" + "a".repeat(41), undefined],
  ]) {
    test(`${url.slice(0, 40)}: the checkout says ${source}`, async () => {
      assert.equal((await sent({ url })).purchase_source, source);
    });
  }

  test("a server that doesn't ask gets no purchase_source", async () => {
    for (const extra of [{}, { takes_purchase_source: "yes" }]) {
      assert.ok(!("purchase_source" in (await sent({ url: "buy?src=first_run", extra }))));
    }
  });

  test("the src is still there after a sign-in that came back without it, and not on a later plain visit", async () => {
    await t.fresh();
    await t.open("buy?src=settings");
    assert.equal(await t.page.js("sessionStorage.getItem('ownflow_buy_src')"), null);
    assert.equal(await t.page.js("localStorage.getItem('ownflow_buy_src')"), null);
    t.srv.state.extra = { takes_purchase_source: true };
    await t.open("buy?code=abc");
    assert.ok(await t.page.until("document.querySelector('[data-buy-continue]').checkVisibility()"), "ready to buy");
    await t.click(BOX);
    await t.click(GO);
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
    assert.equal(t.calls("/billing/checkout").at(-1).body.purchase_source, "settings");
    await t.open("buy");
    assert.equal(await t.page.js("sessionStorage.getItem('ownflow_buy_src')"), null);
  });

  // What /buy sends once the tick is in and the button pressed.
  async function paid() {
    assert.ok(await t.page.until("document.querySelector('[data-buy-continue]')?.checkVisibility()"), "ready to buy");
    await t.click(BOX);
    await t.click(GO);
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
    return t.calls("/billing/checkout").at(-1).body;
  }

  /** A browser with a source-taking server, signed out unless a session is given. */
  async function asked(options) {
    await t.fresh(options);
    t.srv.state.extra = { takes_purchase_source: true };
  }

  async function getPro(query) {
    await t.page.open(`${t.base}/pricing?${query}`);
    const loaded = t.page.next("Page.loadEventFired");
    await t.click("[data-cta-id=pricing-pro_checkout]");
    await loaded;
    assert.ok(await t.page.until("document.body.hasAttribute('data-billing-ready')"));
  }

  // A provider's sign-in leaves for another origin and comes back with a code, and on the way out the browser stops
  // listing this site's earlier entries. "localhost" is that other origin: the same server under another name.
  async function signInElsewhere() {
    await t.page.js(`location.assign(${JSON.stringify(t.base.replace("127.0.0.1", "localhost") + "/404.html")})`);
    assert.ok(await t.page.until("location.hostname === 'localhost' && document.readyState === 'complete'"), "left the site");
    await t.page.js(`location.assign(${JSON.stringify(`${t.base}/buy?code=abc`)})`);
    assert.ok(await t.page.until("location.hostname === '127.0.0.1' && document.body?.hasAttribute('data-billing-ready')"), "back");
  }

  for (const [opened, visit] of [
    ["/buy?src=history_wall", () => t.open("buy?src=history_wall")],
    ["/pricing?src=history_wall, then Get Pro", () => getPro("src=history_wall")],
    ["/buy?src=customer_123", () => t.open("buy?src=customer_123")],
    ["a plain /buy", () => t.open("buy")],
  ]) {
    test(`after a sign-in through another origin the link is unknown and nothing is sent: ${opened}`, async () => {
      await asked();
      await visit();
      await signInElsewhere();
      const body = await paid();
      assert.ok(!("purchase_source" in body), body.purchase_source);
    });
  }

  test("a reload after such a sign-in, with the code gone from the address, sends nothing either", async () => {
    await asked();
    await t.open("buy?src=history_wall");
    await signInElsewhere();
    const loaded = t.page.next("Page.loadEventFired");
    await t.page.send("Page.reload");
    await loaded;
    const body = await paid();
    assert.ok(!("purchase_source" in body), body.purchase_source);
  });

  test("opened from a page of this site with nothing behind it, as in a new tab, sends nothing", async () => {
    await asked({ session: SESSION });
    await t.page.send("Page.navigate", { url: `${t.base}/buy`, referrer: `${t.base}/` });
    const body = await paid();
    assert.ok(!("purchase_source" in body), body.purchase_source);
  });

  test("without the Navigation API, what Get Pro's page was opened with is unknown, and nothing is sent", async () => {
    await asked({ session: SESSION });
    const { identifier } = await t.page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `Object.defineProperty(window, "navigation", { value: undefined })`,
    });
    try {
      await getPro("src=history_wall");
      const body = await paid();
      assert.ok(!("purchase_source" in body), body.purchase_source);
    } finally {
      await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  });

  test("a typed address, and a link on another site with no src, are plain visits: website", async () => {
    for (const referrer of [undefined, "https://example.com/"]) {
      await asked({ session: SESSION });
      await t.page.send("Page.navigate", { url: `${t.base}/buy`, referrer });
      assert.equal((await paid()).purchase_source, "website", String(referrer));
    }
  });

  test("a source that can't be read never stops the payment", async () => {
    await asked({ session: SESSION });
    const { identifier } = await t.page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `if (window.navigation) window.navigation.entries = () => { throw new Error("no entries"); };`,
    });
    try {
      await getPro("src=history_wall");
      const body = await paid();
      assert.ok(!("purchase_source" in body), body.purchase_source);
    } finally {
      await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  });

  test("a return from a different page cannot supply the buy link's src", async () => {
    await t.fresh();
    await t.page.open(`${t.base}/pricing?src=notes_try`);
    t.srv.state.extra = { takes_purchase_source: true };
    await t.open("buy?code=abc");
    assert.ok(await t.page.until("document.querySelector('[data-buy-continue]').checkVisibility()"));
    await t.click(BOX);
    await t.click(GO);
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
    // Neither pricing's source nor "website": the /buy the sign-in left from is not listed, so nothing is known.
    const body = t.calls("/billing/checkout").at(-1).body;
    assert.ok(!("purchase_source" in body), body.purchase_source);
  });

  test("pricing keeps both listed and invalid sources out of the buy link", async () => {
    await t.fresh();
    await t.page.open(`${t.base}/pricing?plan=pro&src=trial_end`);
    assert.ok(await t.page.until("document.querySelector('.stop.pro .go').getAttribute('href') === 'buy'"));
    await t.page.open(`${t.base}/pricing?src=%22%3E`);
    assert.ok(await t.page.until("document.querySelector('.stop.pro .go').getAttribute('href') === 'buy'"));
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
    await t.sees(word("buy_closed", {}, "es"));
    assert.equal(t.calls("/billing/checkout")[0].body.consent.language, "es");
    assert.equal(await t.visible(GO), false);
  });

  test("already on Pro: says so, and no way to pay", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    await t.open("buy");
    await t.sees(word("buy_already_pro"));
    assert.equal(await t.visible(GO), false);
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
    await t.sees(word("buy_closed"));
    assert.equal(await t.visible(GO), false);
    assert.deepEqual(t.stripePages, []);
  });

  for (const [name, change] of [["a price", { prices: undefined }], ["accepted terms", { terms_version: null }]]) {
    test(`without ${name} from the server nothing is sold`, async () => {
      await t.fresh({ session: SESSION });
      Object.assign(t.srv.state, change);
      await t.open("buy");
      await t.sees(word("buy_closed"));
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

  test("the terms links follow the page's language: Spanish opens the Spanish terms", async () => {
    const hrefs = () =>
      t.page.js("['buy-terms', 'buy-footer_terms'].map((id) => document.querySelector(`[data-cta-id=${id}]`).getAttribute('href'))");
    await ready({ language: "es-ES" });
    assert.deepEqual(await hrefs(), ["terms#es", "terms#es"]);
    await t.click(".lang button");
    assert.ok(await t.page.until("document.documentElement.lang === 'en'"));
    assert.deepEqual(await hrefs(), ["terms", "terms"]);
    assert.match(fs.readFileSync(path.join(SITE, "terms.html"), "utf8"), /<article lang="es" id="es">/, "the anchor is there");
  });

  test("the one language button turns the page to Spanish, keeps the choice and leaves the box", async () => {
    await ready();
    await t.click(BOX);
    assert.equal(await t.text(".lang"), "Español");
    await t.tabTo(".lang button");
    await t.key("Enter");
    assert.ok(await t.page.until("document.documentElement.lang === 'es'"));
    assert.equal(await t.page.js("document.activeElement === document.querySelector('.lang button')"), true);
    assert.equal(await t.text(".lang"), "English");
    await t.sees("Quiero Pro ya.");
    assert.equal(await t.text(GO), "Continuar al pago");
    assert.equal(await t.page.js("document.querySelector('#buy-consent').checked"), true);
    await t.page.reload();
    await t.sees("Quiero Pro ya.");
    await t.click(".lang button");
    await t.sees("Start Pro now.");
  });

  test("keyboard only: tick the box and continue", async () => {
    await ready();
    await t.tabTo(BOX);
    await t.key("Space");
    await t.tabTo(GO);
    await t.key("Enter");
    assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
  });

  // Contrast on the card, targets of 44 px (links inside a sentence are as tall
  // as its line), nothing cut.
  const PROBLEMS = `(() => {
    const rgb = (c) => c.match(/[\\d.]+/g).slice(0, 3).map(Number);
    const lum = (c) => rgb(c).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const card = document.querySelector(".card");
    const bad = [];
    for (const n of card.querySelectorAll("*")) {
      if (!n.checkVisibility() || ![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
      const style = getComputedStyle(n);
      // The filled button has its own colour; the outlined one shows the card's.
      const filled = n.closest(".btn:not(.btn-secondary)");
      const back = getComputedStyle(filled || card).backgroundColor;
      const [a, b] = [lum(style.color), lum(back)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < 4.5) bad.push(["contrast", n.textContent.slice(0, 30), ratio.toFixed(2)]);
      if (style.display !== "inline" && n.scrollWidth > n.clientWidth + 1) bad.push(["cut", n.textContent.slice(0, 30)]);
    }
    for (const n of document.querySelectorAll(".btn, .agree, .acct .link-button, .lang button, .logo, .site-footer a, .site-footer button, .sign-in input")) {
      if (!n.checkVisibility()) continue;
      const box = n.getBoundingClientRect();
      if (box.height < 43.5 || box.width < 43.5) bad.push(["small", n.outerHTML.slice(0, 80), box.width, box.height]);
    }
    return bad;
  })()`;

  const STATES = {
    pay: async (o) => ready(o),
    pay_tick: async (o) => {
      await ready(o);
      await t.click(GO);
    },
    pay_usd: async (o) => ready({ ...o, timezone: "America/New_York" }),
    pay_have: async (o) => {
      await t.fresh({ session: SESSION, ...o });
      t.srv.state.sub = PRO;
      await t.open("buy");
      assert.ok(await t.page.until("document.querySelector('[data-buy-view=held]').checkVisibility()"));
    },
    pay_closed: async (o) => {
      await t.fresh({ session: SESSION, ...o });
      t.srv.state.prices = [];
      await t.open("buy");
      assert.ok(await t.page.until("document.querySelector('[data-buy-view=closed]').checkVisibility()"));
    },
    signed_out: async (o) => {
      await t.fresh(o);
      await t.open("buy");
      assert.ok(await t.page.until("document.querySelector('[data-signin] button')?.checkVisibility()"));
    },
  };

  for (const [state, reach] of Object.entries(STATES)) {
    test(`${state}: light and dark, both languages, 1280, 390 and 320 px`, async () => {
      for (const theme of ["light", "dark"]) {
        for (const language of ["en-GB", "es-ES"]) {
          for (const width of [1280, 390, 320]) {
            const label = `${state} ${theme} ${language} ${width}`;
            await reach({ theme, language, width });
            await t.fits(label);
            assert.deepEqual(await t.page.js(PROBLEMS), [], label);
          }
        }
        const card = await t.page.js("getComputedStyle(document.querySelector('.card')).backgroundColor");
        assert.equal(card, theme === "dark" ? "rgb(23, 24, 28)" : "rgb(255, 253, 249)");
      }
      assert.deepEqual(t.page.problems, []);
    });
  }
});

// /pricing's "Get Pro" follows the same switch: sales_open in billing.js.
const GET_PRO = "[data-cta-id=pricing-pro_checkout]";
const MAC_ADDRESS = "pricing?plan=pro&src=cleanup_try";
const VISITORS = [["signed out", null, "pricing"], ["signed in", SESSION, "pricing"], ["from the Mac app", SESSION, MAC_ADDRESS]];

async function pricing(t, session, address) {
  await t.fresh({ session });
  await t.page.open(`${t.base}/${address}`);
  assert.ok(await t.page.until(`document.querySelector(${JSON.stringify(GET_PRO)})`), "the pricing page");
  if (address !== MAC_ADDRESS) return;
  assert.ok(await t.page.until("document.querySelector('.stop.pro').getBoundingClientRect().top < innerHeight"), "the Pro card is in view");
}

describe("the pricing page, sales closed (the site as it is)", { skip }, () => {
  let t;
  before(async () => (t = await setup({ salesOpen: false })));
  after(async () => t?.close());

  for (const [who, session, address] of VISITORS) {
    test(`${who}: Get Pro answers in place, as before, and nothing of the sale loads`, async () => {
      await pricing(t, session, address);
      const button = `document.querySelector(${JSON.stringify(GET_PRO)})`;
      assert.deepEqual(await t.page.js(`[${button}.getAttribute("href"), ${button}.getAttribute("data-buy")]`), ["download", "pro"]);
      const before = await t.page.js("location.href");
      await t.click(GET_PRO);
      assert.ok(await t.page.until("/nothing is charged/.test(document.querySelector('[data-buy-note=pro]').textContent)"), "the note");
      assert.equal(await t.page.js("location.href"), before);
      assert.deepEqual(t.calls(), []);
      assert.ok(!t.srv.log.some((r) => r.path === "/sb/supabase.js"), "no sign-in library");
      assert.deepEqual(t.page.problems, []);
    });
  }
});

describe("the pricing page, sales open", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  for (const [who, session, address] of VISITORS) {
    test(`${who}: Get Pro leads to /buy`, async () => {
      await pricing(t, session, address);
      // The pricing page itself signs nobody in and asks the server nothing.
      assert.deepEqual(t.calls(), []);
      assert.ok(!t.srv.log.some((r) => r.path === "/sb/supabase.js"), "no sign-in library on /pricing");
      const loaded = t.page.next("Page.loadEventFired").then(() => true);
      await t.click(GET_PRO);
      // A button that only answers in place loads no page: say so instead of waiting for one.
      assert.ok(await Promise.race([loaded, t.page.wait(5000)]), "a page was opened");
      assert.ok(await t.page.until("document.body.hasAttribute('data-billing-ready')"), "/buy started");
      assert.equal(await t.page.js("location.pathname + location.search"), "/buy");
      const shown = session ? GO : "[data-signin] button";
      assert.ok(await t.page.until(`document.querySelector(${JSON.stringify(shown)})?.checkVisibility()`), shown);
      assert.deepEqual(t.page.problems, []);
    });
  }

  // Max is not on sale.
  test("Get Max still only answers in place", async () => {
    await pricing(t, SESSION, "pricing");
    await t.click("[data-cta-id=pricing-max_checkout]");
    assert.ok(await t.page.until("document.querySelector('[data-buy-note=max]').textContent === 'Payments for Max aren’t open yet. Nothing is charged.'"), "the note");
    assert.equal(await t.page.js("location.pathname"), "/pricing");
  });
});

// Use the page's actual analytics integration and its before_send function.
// Only the library is simulated. The local server receives the resulting events.
function localAnalytics(allow) {
  localStorage.setItem("ownflow_analytics_consent", JSON.stringify({
    choice: allow ? "granted" : "denied", version: 3, saved_at: new Date().toISOString(),
  }));
  const append = Node.prototype.appendChild;
  Node.prototype.appendChild = function (node) {
    if (node.tagName !== "SCRIPT" || !node.src.includes("/third-party/posthog-js-")) return append.call(this, node);
    window.posthog = {
      init(_key, config) {
        this.config = config;
        this.__loaded = true;
        config.loaded(this);
        if (config.capture_pageview) this.capture("$pageview", {});
      },
      set_config() {},
      register_for_session() {},
      stopSessionRecording() {},
      capture(event, properties) {
        const payload = this.config.before_send({
          event,
          properties: {
            ...properties,
            $current_url: location.href,
            $referrer: document.referrer,
            $web_vitals_LCP_event: { navigationURL: performance.getEntriesByType("navigation")[0].name },
          },
        });
        if (payload) fetch("/__event", { method: "POST", body: JSON.stringify(payload), keepalive: true });
      },
    };
    node.onload();
    return node;
  };
}

describe("buy links and captured addresses", { skip }, () => {
  let t;
  before(async () => (t = await setup({ maxOpen: true, banner: true })));
  after(async () => t?.close());

  async function visit(plan, enabled, allow, query) {
    await t.fresh({ session: SESSION });
    t.srv.state.extra = { max_prices: [{ amount: 6900, currency: "eur" }], takes_purchase_source: enabled };
    const { identifier } = await t.page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `(${localAnalytics})(${allow})`,
    });
    try {
      const expected = plan === "max" ? "/buy?plan=max" : "/buy";
      await t.page.open(`${t.base}/pricing?plan=${plan}&utm_source=example&${query}`);
      assert.deepEqual(t.calls(), []);
      const loaded = t.page.next("Page.loadEventFired");
      await t.click(`[data-cta-id=pricing-${plan}_checkout]`);
      await loaded;
      assert.ok(await t.page.until("document.querySelector('[data-buy-continue]')?.checkVisibility()"));
      assert.equal(await t.page.js("location.pathname + location.search"), expected);
      const history = await t.page.send("Page.getNavigationHistory");
      assert.equal(history.entries[history.currentIndex].url, t.base + expected);
      assert.doesNotMatch(history.entries[history.currentIndex - 1].url, /customer_123|bad%20word/);
      assert.doesNotMatch(await t.page.js("document.referrer"), /src=/);
      await t.click(BOX);
      await t.click(GO);
      assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
      const body = t.calls("/billing/checkout").at(-1).body;
      assert.equal(body.plan_id, plan);
      assert.deepEqual(t.page.problems, []);
      const events = t.events();
      if (allow) {
        const views = events.filter((e) => e.event === "$pageview");
        assert.deepEqual(views.map((e) => e.properties.$current_url), [
          `${t.base}/pricing?plan=${plan}&utm_source=example`, t.base + expected,
        ]);
        assert.equal(views[0].properties.$web_vitals_LCP_event.navigationURL, `${t.base}/pricing?plan=${plan}&utm_source=example`);
        assert.ok(events.some((e) => e.event === "checkout_started"));
        assert.doesNotMatch(JSON.stringify(events), /[?&](?:src|%73rc)=|history_wall|customer_123|notes_try/i);
      } else {
        assert.deepEqual(events, []);
      }
      return body;
    } finally {
      await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  }

  for (const plan of ["pro", "max"]) {
    for (const enabled of [false, true]) {
      for (const allow of [false, true]) {
        test(`${plan}, takes source ${enabled}, analytics ${allow}`, async () => {
          const body = await visit(plan, enabled, allow, "src=history_wall");
          assert.equal(body.purchase_source, enabled ? "history_wall" : undefined);
        });
      }
    }
  }

  test("direct buy: timing and same-origin referrers retain campaign and plan only", async () => {
    await t.fresh({ session: SESSION });
    const { identifier } = await t.page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: `(${localAnalytics})(true)`,
    });
    try {
      const loaded = t.page.next("Page.loadEventFired");
      await t.page.send("Page.navigate", {
        url: t.base + "/buy?src=history_wall&plan=pro&%73rc=customer_123&utm_source=a+b",
        referrer: t.base + "/pricing.html?plan=pro&src=notes_try&utm_content=b%20c&src=again",
        referrerPolicy: "unsafeUrl",
      });
      await loaded;
      assert.ok(await t.page.until("document.querySelector('[data-buy-continue]')?.checkVisibility()"));
      const referrer = t.base + "/pricing.html?plan=pro&utm_content=b%20c";
      assert.equal(await t.page.js("document.referrer"), referrer);
      await t.click(BOX);
      await t.click(GO);
      assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
      assert.ok(!("purchase_source" in t.calls("/billing/checkout").at(-1).body));
      const view = t.events().find((e) => e.event === "$pageview").properties;
      assert.equal(view.$referrer, referrer);
      assert.equal(view.$current_url, t.base + "/buy?plan=pro&utm_source=a+b");
      assert.equal(view.$web_vitals_LCP_event.navigationURL, view.$current_url);
      assert.doesNotMatch(JSON.stringify(t.events()), /customer_123|history_wall|notes_try|[?&](?:src|%73rc)=/);
    } finally {
      await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    }
  });

  test("plain visits differ from invalid links even with both switches off", async () => {
    assert.equal((await visit("max", true, false, "still=1")).purchase_source, "website");
    assert.ok(!("purchase_source" in (await visit("max", false, false, "src=customer_123"))));
    assert.ok(!("purchase_source" in (await visit("max", false, true, "src=customer_123"))));
  });

  test("invalid or repeated sources are omitted, including on a second checkout", async () => {
    let source;
    for (const query of ["%73rc=notes%5Ftry", "src=customer_123", "src=notes_try&src=history_wall", "src=bad%20word", "src="]) {
      const body = await visit("pro", true, true, query);
      if (query.startsWith("%73")) assert.equal(body.purchase_source, "notes_try");
      else assert.ok(!("purchase_source" in body));
      source = body.purchase_source ?? source;
      assert.equal(source, "notes_try");
    }
  });
});

// Serve the unmodified bundled library. Keep the existing billing fixtures and
// collect the library's actual requests on the same loopback origin.
async function localTransport(t) {
  const events = [];
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (req.url.startsWith("/ph/")) {
      requests.push(req.url);
      if (body.length) {
        const bytes = body[0] === 31 && body[1] === 139 ? gunzipSync(body) : body;
        // Normal requests can be gzipped. Page-leave beacons can be bare base64.
        const text = bytes.toString("utf8").trim();
        const data = text.startsWith("data=") ? decodeURIComponent(text.slice(5)) : text;
        const parsed = JSON.parse(/^[{\[]/.test(data) ? data : Buffer.from(data, "base64").toString());
        events.push(...(Array.isArray(parsed) ? parsed : parsed.batch || [parsed]));
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(req.url.includes("/config") ? { hasFeatureFlags: false } : { status: 1 }));
      return;
    }
    const url = new URL(req.url, t.base);
    assert.equal(url.origin, t.base);
    const response = await fetch(url, {
      method: req.method, headers: req.headers, body: body.length ? body : undefined, redirect: "error",
    });
    res.writeHead(response.status, { "content-type": response.headers.get("content-type") || "text/plain" });
    if (["/analytics.js", "/billing.js"].includes(url.pathname)) {
      res.end((await response.text()).replaceAll(t.base, origin));
    } else res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  return { origin, events, requests, close() { server.closeAllConnections(); server.close(); } };
}

describe("bundled analytics on purchase links", { skip }, () => {
  let t, transport;
  before(async () => {
    t = await setup({ maxOpen: true, banner: true });
    transport = await localTransport(t);
    const { userAgent } = await t.page.send("Browser.getVersion");
    await t.page.send("Emulation.setUserAgentOverride", { userAgent: userAgent.replace("HeadlessChrome", "Chrome") });
  });
  after(async () => { transport?.close(); await t?.close(); });

  for (const [plan, route, query, enabled, allow, expected] of [
    ["pro", "pricing", "%73rc=notes%5Ftry", false, true],
    ["max", "buy", "src=history_wall", false, true],
    ["pro", "buy", "src=first_run", true, true, "first_run"],
    ["max", "pricing", "%73rc=notes%5Ftry", true, true, "notes_try"],
    ["pro", "pricing", "src=customer_123", true, true],
    ["max", "buy", "src=notes_try&src=history_wall", false, true],
    ["pro", "buy", "src=bad%20word", true, true],
    ["max", "pricing", "src=history_wall", true, false, "history_wall"],
    ["pro", "buy", "%73rc=notes%5Ftry", false, false],
    ["max", "pricing", "src=customer_123", false, false],
    ["pro", "buy", "src=first_run", true, false, "first_run"],
  ]) {
    test(`${plan} ${route} ${query}, source ${enabled}, analytics ${allow}`, async () => {
      await t.fresh({ session: SESSION });
      const { origin, events, requests } = transport;
      await t.page.send("Storage.clearDataForOrigin", { origin, storageTypes: "all" });
      events.length = requests.length = 0;
      t.srv.state.extra = { max_prices: [{ amount: 6900, currency: "eur" }], takes_purchase_source: enabled };
      const { identifier } = await t.page.send("Page.addScriptToEvaluateOnNewDocument", {
        source: `if (location.origin === "${origin}") {
          Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false });
          Object.defineProperty(Navigator.prototype, "userAgentData", { get: () => undefined });
          localStorage.setItem("ownflow_analytics_consent", JSON.stringify({
            choice: "${allow ? "granted" : "denied"}", version: 3, saved_at: new Date().toISOString(),
          }));
        }`,
      });
      const clean = (text, label) => {
        assert.ok(!/notes(?:_|%5f)try|history_wall|first_run|customer_123|bad(?: |%20)word/i.test(text), label);
      };
      async function checkState() {
        if (allow) {
          assert.ok(await t.page.until("window.posthog?.__loaded", 5000), "library loaded");
          await t.page.js("window.posthog.capture('address_check', {}, { send_instantly: true }); void 0");
          assert.ok(await t.page.until('JSON.stringify(localStorage).includes("$client_session_props")', 5000), "session was saved");
        }
        const stored = await t.page.js("JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])");
        if (allow) {
          assert.ok(stored.includes("$client_session_props"), "session state present");
          assert.ok(stored.includes("$initial_person_info"), "initial person state present");
          clean(await t.page.js("JSON.stringify([posthog.persistence.props, posthog.sessionPersistence.props])"), "in-memory properties");
        } else assert.ok(!stored.includes("$client_session_props") && !stored.includes("$initial_person_info"));
        clean(stored, "persisted session and person state");
      }
      try {
        await t.page.open(`${origin}/${route}?plan=${plan}&utm_source=example&${query}`);
        await checkState();
        if (route === "pricing") {
          const loaded = t.page.next("Page.loadEventFired");
          await t.click(`[data-cta-id=pricing-${plan}_checkout]`);
          await loaded;
          await checkState();
        }
        assert.ok(await t.page.until("document.querySelector('[data-buy-continue]')?.checkVisibility()"));
        await t.click(BOX);
        await t.click(GO);
        assert.ok(await t.page.until("location.host === 'checkout.stripe.test'", 5000));
        const body = t.calls("/billing/checkout").at(-1).body;
        assert.equal(body.plan_id, plan);
        assert.equal(body.purchase_source, expected);
        if (allow) {
          const end = Date.now() + 4000;
          const pages = route === "pricing" ? 2 : 1;
          const count = (name) => events.filter((e) => e.event === name).length;
          while ((count("$pageview") < pages || !count("checkout_started")) && Date.now() < end) await t.page.wait(50);
          assert.ok(count("$pageview") >= pages, "page views delivered");
          assert.ok(count("address_check") >= pages, "immediate events delivered");
          assert.ok(events.some((e) => e.event === "checkout_started"));
          assert.ok(events.some((e) => e.properties?.$current_url?.includes("utm_source=example")));
          clean(JSON.stringify([events, requests]), "transport");
        } else assert.deepEqual([events, requests], [[], []]);
      } finally {
        await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      }
    });
  }
});
