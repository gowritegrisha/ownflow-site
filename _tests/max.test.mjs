// Max on /buy, /account and /pricing, in headless Chrome against the pretend
// server of pay-harness.mjs. A file of its own, so it can be dropped with Max:
//
//   node --test _tests/max.test.mjs

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRO, SESSION, SITE, setup, word } from "./pay-harness.mjs";

const GO = "[data-buy-continue]";
const BOX = "#buy-consent";
const HELD = '[data-buy-view="held"]';
const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;
const MAX_PRICES = [{ amount: 6900, currency: "eur" }];
const MAX = { ...PRO, plan_id: "max" };
const CLOSED = "Payments for Max aren’t open yet. Nothing is charged.";

test("the Max switch is on in the repository", () => {
  assert.match(fs.readFileSync(path.join(SITE, "billing.js"), "utf8"), /\bmax_open: true,/);
});

describe("Max closed by the site's switch, Pro on sale", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  for (const [who, session] of [["signed out", null], ["signed in", SESSION]]) {
    test(`buy?plan=max, ${who}: says Max isn't open, sells nothing and calls nothing`, async () => {
      await t.fresh({ session });
      await t.open("buy?plan=max");
      await t.sees(CLOSED);
      for (const selector of [GO, BOX, "[data-buy-price]", "[data-signin] button"]) assert.equal(await t.visible(selector), false, selector);
      assert.deepEqual(t.calls(), []);
      assert.equal(await t.text("h1"), "Ownflow Max");
      assert.deepEqual(t.page.problems, []);
    });
  }

  test("account: the server offering Max changes nothing", async () => {
    for (const [sub, extra] of [[null, { max_prices: MAX_PRICES }], [PRO, { max_prices: [] }]]) {
      await t.fresh({ session: SESSION });
      Object.assign(t.srv.state, { sub, extra });
      await t.open("account");
      await t.sees(word(sub ? "plan_pro" : "plan_free"), "[data-plan-box] .plan-name");
      const box = await t.text("[data-plan-box]");
      for (const line of [word("get_max"), word("account_move_to_max"), word("account_given_pro")]) assert.ok(!box.includes(line), line);
    }
  });

  test("account: a given Pro is named, with nothing to pay, also with Max closed", async () => {
    for (const language of ["en-GB", "es-ES"]) {
      const lang = language.slice(0, 2);
      await t.fresh({ session: SESSION, language });
      t.srv.state.extra = { max_prices: MAX_PRICES, granted_plan_id: "pro" };
      await t.open("account");
      await t.sees(word("account_given_pro", {}, lang), "[data-plan-box]");
      assert.equal(await t.text("[data-plan-box] .plan-name"), word("plan_pro", {}, lang));
      assert.equal(await t.page.js("document.querySelectorAll('[data-plan-box] a[href^=buy], [data-plan-box] button').length"), 0);
    }
  });

  test("pricing: Get Max answers in place that Max isn't open", async () => {
    await t.fresh();
    await t.page.open(`${t.base}/pricing`);
    await t.page.until("document.querySelector('[data-buy=max]')");
    await t.page.wait(300);
    await t.page.js("document.querySelector('[data-buy=max]').click()");
    assert.equal(await t.text('[data-buy-note="max"]'), CLOSED);
    assert.equal(await t.page.js("location.pathname"), "/pricing");
    assert.equal(await t.page.js("document.querySelector('.stop.pro .go').getAttribute('href')"), "buy");
  });
});

describe("Max open", { skip }, () => {
  let t;
  before(async () => (t = await setup({ maxOpen: true })));
  after(async () => t?.close());

  async function buy({ sub = null, extra = { max_prices: MAX_PRICES }, session = SESSION, url = "buy?plan=max", language } = {}) {
    await t.fresh({ session, ...(language ? { language } : {}) });
    Object.assign(t.srv.state, { sub, extra });
    await t.open(url);
  }
  const ready = () => t.page.until("document.querySelector('[data-buy-continue]').checkVisibility()");

  test("pricing: Get Max leads to buy?plan=max", async () => {
    await t.fresh();
    await t.page.open(`${t.base}/pricing`);
    assert.ok(await t.page.until("document.querySelector('.stop.max .go').getAttribute('href') === 'buy?plan=max'"));
  });

  test("pricing with a src: Get Max passes it on", async () => {
    await t.fresh();
    await t.page.open(`${t.base}/pricing?src=notes_try`);
    assert.ok(await t.page.until("document.querySelector('.stop.max .go').getAttribute('href') === 'buy?plan=max&src=notes_try'"));
  });

  for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
    test(`Free, ${lang}: €69, the Max sentences, the box, and a checkout for Max in euros`, async () => {
      await buy({ language });
      assert.ok(await ready());
      assert.equal(await t.text("h1"), "Ownflow Max");
      assert.match(await t.text("[data-buy-price]"), /69/);
      await t.sees(word("buy_get_max", {}, lang));
      await t.sees(word("buy_box_max", { link: word("buy_box_terms", {}, lang) }, lang));
      assert.deepEqual(t.calls("/billing/status").map((c) => c.plans), ["max"]);
      await t.click(BOX);
      await t.click(GO);
      assert.ok(await t.page.until("location.hostname === 'checkout.stripe.test'"));
      const [checkout] = t.calls("/billing/checkout");
      assert.deepEqual([checkout.body.plan_id, checkout.body.currency], ["max", "eur"]);
    });
  }

  test("signed out: stays with Max through a sign-in that comes back without the query", async () => {
    await buy({ session: null });
    await t.sees(word("buy_signed_out_lead_max"));
    await t.click("[data-action=sign_in_google]");
    assert.ok(await t.page.until("window.__sb && window.__sb.calls.some((c) => c[0] === 'signInWithOAuth')"));
    assert.equal(await t.page.js("window.__sb.calls.find((c) => c[0] === 'signInWithOAuth')[1].options.redirectTo"), `${t.base}/buy`);
    await t.page.open(`${t.base}/buy?error=access_denied`);
    assert.ok(await t.page.until("document.body.hasAttribute('data-billing-ready')"));
    assert.equal(await t.page.js("location.search"), "?plan=max");
    assert.equal(await t.text("h1"), "Ownflow Max");
    // A visit that asks for no plan is Pro's page.
    await t.open("buy");
    assert.equal(await t.text("h1"), "Ownflow Pro");
  });

  for (const [name, extra] of [["no list", {}], ["an empty list", { max_prices: [] }], ["dollars only", { max_prices: [{ amount: 6900, currency: "usd" }] }]]) {
    test(`the server offers no Max (${name}): closed words, and never Pro`, async () => {
      await buy({ extra });
      await t.sees(CLOSED);
      for (const selector of [GO, BOX, "[data-buy-price]"]) assert.equal(await t.visible(selector), false, selector);
    });
  }

  for (const [code, status] of [["billing_not_configured", 503], ["bad_request", 400], ["conflict", 409]]) {
    test(`checkout refused with ${code}: closed words`, async () => {
      await buy();
      assert.ok(await ready());
      t.srv.state.fail["POST /billing/checkout"] = { status, code };
      await t.click(BOX);
      await t.click(GO);
      await t.sees(CLOSED);
      assert.equal(await t.visible(GO), false);
    });
  }

  for (const [name, state, key] of [
    ["paid Pro", { sub: PRO }, "buy_move_to_max"],
    ["cancelled Pro", { sub: { ...PRO, cancel_at_period_end: true } }, "buy_move_to_max"],
    ["Pro past due", { sub: { ...PRO, status: "past_due" } }, "buy_move_to_max"],
    ["Max", { sub: MAX }, "buy_already_max"],
    ["Pro given", { extra: { max_prices: [], granted_plan_id: "pro" } }, "account_given_pro"],
    ["Max given", { extra: { max_prices: [], granted_plan_id: "max" } }, "buy_already_max"],
  ]) {
    test(`${name}: its sentence, nothing to pay`, async () => {
      await buy(state);
      assert.ok(await t.page.until(`document.querySelector('${HELD}').checkVisibility()`));
      assert.equal(await t.text(HELD), word(key));
      assert.equal(await t.visible(GO), false);
      assert.deepEqual(t.calls("/billing/checkout"), []);
    });
  }

  test("the Pro page on a Max account says Max", async () => {
    await buy({ sub: MAX, url: "buy" });
    assert.ok(await t.page.until(`document.querySelector('${HELD}').checkVisibility()`));
    assert.equal(await t.text(HELD), word("buy_already_max"));
  });

  async function account(sub, extra) {
    await t.fresh({ session: SESSION });
    Object.assign(t.srv.state, { sub, extra });
    await t.open("account");
    assert.ok(await t.page.until("document.querySelector('[data-plan-box] .plan-name')"));
    return t.text("[data-plan-box]");
  }

  test("account: Free gets both ways to buy, Get Max only with a Max price", async () => {
    assert.ok((await account(null, { max_prices: MAX_PRICES })).includes(word("get_max")));
    assert.equal(await t.page.js("document.querySelector('[data-cta-id=account-get_max]').getAttribute('href')"), "buy?plan=max");
    for (const extra of [{}, { max_prices: [] }]) assert.ok(!(await account(null, extra)).includes(word("get_max")));
  });

  test("account: Pro is told how to move, Max and a given Pro are named", async () => {
    assert.ok((await account(PRO, { max_prices: [] })).includes(word("account_move_to_max")));
    assert.ok(!(await account(PRO, {})).includes(word("account_move_to_max")), "Max not offered");
    const max = await account(MAX, { max_prices: [], price: { amount: 6900, currency: "eur" } });
    assert.match(max, /Max[\s\S]*€69 a month/);
    assert.ok(!max.includes(word("account_move_to_max")));
    const given = await account(null, { max_prices: [], granted_plan_id: "pro" });
    assert.ok(given.includes(word("account_given_pro")) && !given.includes(word("get_pro")), given);
  });
});
