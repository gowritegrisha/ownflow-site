// /withdraw in headless Chrome against the pretend server of pay-harness.mjs:
//
//   node --test _tests/withdraw.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// browser cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRO, SESSION, setup, word, WORDS } from "./pay-harness.mjs";

const START = "[data-withdraw-start]";
const CONFIRM = "[data-withdraw-confirm]";
const DONE = '[data-withdraw-step="done"]';
const TITLE = "[data-withdraw-title]";

describe("withdraw", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  async function second({ sub = null, ...options } = {}) {
    await t.fresh(options);
    t.srv.state.sub = sub;
    await t.open("withdraw");
    await t.click(START);
  }

  async function fill({ name = "Ana Example", account = "ana@example.com", email = "" } = {}) {
    await t.type("#withdraw-name", name);
    await t.type("#withdraw-account-email", account);
    await t.type("#withdraw-email", email);
  }

  const done = async () => {
    assert.ok(await t.page.until(`document.querySelector('${DONE}').checkVisibility()`), await t.text("main"));
    return await t.text("main");
  };

  /** Whether the last page drew a sentence, by its key: its words may be anything. */
  const drawn = (selector) => t.page.js(`!!document.querySelector('${DONE} ${selector}')`);

  const focused = () => t.page.js(`document.activeElement === document.querySelector('${TITLE}')`);

  test("step 1 says what happens; step 2 asks for the name, the contract and the email, and nothing else", async () => {
    await t.fresh();
    await t.open("withdraw");
    assert.equal(await t.text(TITLE), word("withdraw_title"));
    for (const key of ["withdraw_form_when", "withdraw_form_money", "withdraw_form_review", "withdraw_form_time"]) await t.sees(word(key));
    assert.equal(await t.visible("[data-signin] button"), false, "sign-in waits for its link");
    assert.equal(await t.text(START), "Withdraw from contract here");
    assert.equal(await t.visible(CONFIRM), false);
    await t.click(START);
    assert.equal(await t.text(CONFIRM), "Confirm withdrawal");
    assert.equal(await t.text(TITLE), word("withdraw_step2_heading"));
    assert.equal(await focused(), true);
    await t.sees("Ownflow Pro");
    const fields = await t.page.js(
      "[...document.querySelectorAll('[data-withdraw-form] :is(input, select, textarea)')].map((n) => [n.name, n.type])"
    );
    assert.deepEqual(fields, [["name", "text"], ["account_email", "email"], ["email", "email"]]);
  });

  test("without sign-in, the link opens the same sign-in, and a code leads to the signed-in step 1", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.click("[data-withdraw-sign-in-open]");
    assert.equal(await t.page.js("document.querySelector('[data-withdraw-sign-in-open]').getAttribute('aria-expanded')"), "true");
    assert.ok(await t.visible("[data-action=sign_in_google]"));
    await t.type("#signin-email", "name@example.com");
    await t.click("[data-signin] button[type=submit]");
    assert.ok(await t.page.until("document.querySelector('#signin-code')"));
    await t.type("#signin-code", "1234567890");
    await t.click("[data-signin] button[type=submit]");
    await t.sees(word("withdraw_step1_lead"));
    assert.equal(await t.visible("[data-signin]"), false);
    assert.equal(await focused(), true);
  });

  test("signed in, step 1: the date, the amount and the period end where the server sends them", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    t.srv.state.extra = { price: { amount: 1800, currency: "eur" }, refund_until: "2099-01-04" };
    await t.open("withdraw");
    await t.sees(word("withdraw_step1_until", { date: "4 January 2099" }));
    await t.sees(word("withdraw_step1_money_amount", { amount: "€18" }));
    await t.sees(word("withdraw_step1_cancel_until", { date: "14 January 2027", plan: "Pro" }));
    assert.equal(await t.page.js("document.querySelector('[data-cta-id=withdraw-cancel]').getAttribute('href')"), "account");
  });

  test("signed in, step 1: a price with no refund date names no amount", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    t.srv.state.extra = { price: { amount: 1800, currency: "eur" } };
    await t.open("withdraw");
    // The period end shows that the status has been read.
    await t.sees(word("withdraw_step1_cancel_until", { date: "14 January 2027", plan: "Pro" }));
    await t.sees(word("withdraw_step1_money"));
    const text = await t.page.js("document.querySelector('[data-withdraw-first]').textContent");
    assert.doesNotMatch(text, /€|withdraw_step1_money_amount/);
  });

  // 15 January, 00:30 in Madrid; UTC and Los Angeles still read the 14th.
  const NOW = "2027-01-14T23:30:00.000Z";
  const PRICE = { amount: 1800, currency: "eur" };

  async function firstSignedIn(extra) {
    await t.fresh({ session: SESSION, timezone: "America/Los_Angeles" });
    await t.clock(NOW);
    t.srv.state.sub = PRO;
    t.srv.state.extra = { price: PRICE, ...extra };
    await t.open("withdraw");
    await t.sees(word("withdraw_step1_cancel_until", { date: "14 January 2027", plan: "Pro" }));
    return await t.page.js("document.querySelector('[data-withdraw-first]').textContent");
  }

  for (const [name, refund_until] of [["yesterday", "2027-01-14"], ["a passed timestamp", "2027-01-14T23:00:00.000Z"]]) {
    test(`signed in, step 1: a last day that is ${name} names no date and no amount`, async () => {
      const text = await firstSignedIn({ refund_until });
      assert.ok(text.includes(word("withdraw_step1_lead_plan", { plan: "Pro" })) && text.includes(word("withdraw_step1_money")), text);
      assert.doesNotMatch(text, /€|withdraw_step1_until|withdraw_step1_money_amount/);
    });
  }

  for (const [name, refund_until] of [["today", "2027-01-15"], ["a timestamp still ahead", "2027-01-15T00:00:00.000Z"]]) {
    test(`signed in, step 1: a last day that is ${name} still names the amount`, async () => {
      const text = await firstSignedIn({ refund_until });
      assert.ok(text.includes(word("withdraw_step1_until", { date: "15 January 2027" })), text);
      assert.ok(text.includes(word("withdraw_step1_money_amount", { amount: "€18" })), text);
    });
  }

  for (const state of ["requested", "returned"]) {
    test(`signed in, step 1: a withdrawal already ${state} names no amount`, async () => {
      const text = await firstSignedIn({ refund_until: "2027-01-20", withdrawal: { state, received_at: "2027-01-02T09:30:00.000Z" } });
      assert.ok(text.includes(word("withdraw_step1_money")), text);
      assert.doesNotMatch(text, /€|withdraw_step1_money_amount/);
    });
  }

  test("signed in, step 1: without them, or when the status can't be read, the button still works", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.fail["GET /billing/status"] = "down";
    await t.open("withdraw");
    for (const key of ["withdraw_step1_lead", "withdraw_step1_money", "withdraw_step1_notes"]) await t.sees(word(key));
    // The plan isn't known, so no sentence names one plan alone.
    const first = await t.page.js("document.querySelector('[data-withdraw-first]').textContent");
    assert.doesNotMatch(first, /\{plan\}|Pro ends|keep Pro/);
    assert.equal(await t.text(TITLE), word("withdraw_title"));
    await t.click(START);
    await t.click(CONFIRM);
    await done();
    assert.equal(t.calls("/billing/withdraw").length, 1);
  });

  test("signed out: withdraw_form without a token, and the same last page for every address", async () => {
    const pages = [];
    for (const account of ["ana@example.com", "nobody@example.org"]) {
      await second();
      await fill({ account });
      await t.click(CONFIRM);
      // The page repeats what was typed and nothing that was found.
      pages.push((await done()).replaceAll(account, "(typed)"));
      assert.equal(await t.text(TITLE), word("withdraw_received_title"));
      assert.equal(await focused(), true);
      const [call] = t.calls("/billing/withdraw_form");
      assert.equal(call.auth, null);
      assert.deepEqual(call.body, { name: "Ana Example", language: "en", account_email: account });
      assert.ok(!t.srv.log.some((r) => r.path === "/sb/supabase.js"), "no sign-in library");
      assert.deepEqual(t.events(), []);
    }
    assert.equal(pages[0], pages[1]);
    for (const part of [
      word("withdraw_form_received", { date: "2 January 2027", time: "10:30" }),
      word("withdraw_form_check"),
      word("withdraw_form_refund", { account_email: "(typed)" }),
      word("withdraw_form_plan"),
    ]) assert.ok(pages[0].includes(part), pages[0]);
  });

  test("signed in: the fields are filled, and the result says recorded and by when the money comes back", async () => {
    await second({ session: SESSION, sub: PRO });
    assert.equal(await t.page.js("document.querySelector('#withdraw-name').value"), "Ana Example");
    assert.equal(await t.page.js("document.querySelector('#withdraw-email').value"), "name@example.com");
    await t.sees(word("withdraw_contract_value", { email: "name@example.com", plan: "Pro" }));
    assert.equal(await t.visible("#withdraw-account-email"), false);
    await t.click(CONFIRM);
    const text = await done();
    assert.ok(text.includes(word("withdraw_done_title")));
    assert.ok(text.includes(word("withdraw_done_plan_ended", { plan: "Pro" })));
    assert.ok(text.includes(word("withdraw_done_refund_by", { amount: "€18", date: "20 January 2027" })), text);
    assert.doesNotMatch(text, /\bsent\b|refunded/i);
    assert.deepEqual(t.calls("/billing/withdraw")[0].body, { name: "Ana Example", language: "en", email: "name@example.com" });
    assert.equal(t.calls("/billing/withdraw")[0].auth, "Bearer stub-token");
    assert.equal(t.calls("/billing/withdraw_form").length, 0);
  });

  // The server's answer doesn't say that an email goes out, and none does while
  // the sale switch, a seller setting or the Resend key is missing.
  test("the last page never says an email was sent, after either call, in both languages", async () => {
    for (const language of ["en-GB", "es-ES"]) {
      for (const session of [null, SESSION]) {
        await second({ session, language });
        if (!session) await fill();
        await t.click(CONFIRM);
        const text = await done();
        const who = `${language} ${session ? "signed in" : "form"}`;
        assert.equal(await drawn('[data-line="withdraw_done_email"]'), false, `${who}: ${text}`);
        assert.equal(await drawn('[data-line="withdraw_done_keep"]'), false, `${who}: ${text}`);
        assert.doesNotMatch(text, /sent a confirmation|enviado una confirmación|keep it|guárdala/i, who);
      }
    }
  });

  for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
    test(`signed in on Max, ${lang}: the page names Max, after asking the server for it by name`, async () => {
      await t.fresh({ session: SESSION, language });
      t.srv.state.sub = { ...PRO, plan_id: "max" };
      await t.open("withdraw");
      const max = { plan: "Max" };
      await t.sees(word("withdraw_step1_plan", max, lang));
      assert.equal(await t.text(TITLE), word("withdraw_title_plan", max, lang));
      assert.equal(t.calls("/billing/status")[0].plans, "max");
      await t.click(START);
      await t.sees(word("withdraw_contract_value", { email: "name@example.com", ...max }, lang));
      await t.click(CONFIRM);
      assert.ok((await done()).includes(word("withdraw_done_plan_ended", max, lang)));
    });
  }

  test("the terms link in the footer follows the page's language", async () => {
    const href = () => t.page.js("document.querySelector('[data-cta-id=withdraw-footer_terms]').getAttribute('href')");
    await t.fresh({ language: "es-ES" });
    await t.open("withdraw");
    assert.equal(await href(), "terms#es");
    await t.click("[data-lang=en]");
    assert.ok(await t.page.until("document.documentElement.lang === 'en'"));
    assert.equal(await href(), "terms");
  });

  test("pressed twice: one request while the first runs, and later the page says it was already there", async () => {
    await second({ session: SESSION });
    t.srv.state.delay = 200;
    await t.page.js("(() => { const b = document.querySelector('[data-withdraw-confirm]'); b.click(); b.click(); })()");
    await done();
    assert.equal(t.calls("/billing/withdraw").length, 1);
    await t.open("withdraw");
    await t.click(START);
    await t.click(CONFIRM);
    const again = await done();
    assert.ok(again.includes(word("withdraw_already_recorded", { date: "2 January 2027", time: "10:30" })), again);
    assert.ok(again.includes(word("withdraw_already_nothing")));
  });

  for (const [state, keys] of [
    ["late", ["withdraw_late_cancel_until", "withdraw_late_help"]],
    ["no_payment", ["withdraw_no_payment_text", "withdraw_no_payment_other"]],
  ]) {
    test(`signed in, ${state}: recorded, with no refund date`, async () => {
      await second({ session: SESSION, sub: PRO });
      t.srv.state.withdraw = { state, plan_ended: false, last_day: state === "late" ? "2027-01-14" : null, money_returned: false };
      await t.click(CONFIRM);
      const text = await done();
      for (const key of keys) assert.ok(text.includes(word(key, { date: "14 January 2027", plan: "Pro" })), text);
      if (state === "late") assert.ok(text.includes(word("withdraw_late_text", { date: "14 January 2027" })), text);
      assert.equal(await drawn('[data-line="withdraw_done_refund_by"]'), false, text);
      assert.equal(await t.visible("[data-cta-id=withdraw-late_cancel]"), state === "late");
      assert.equal(await t.visible("[data-action=sign_out]"), state === "no_payment");
    });
  }

  for (const [state, key] of [["late", "withdraw_late_text"], ["no_payment", "withdraw_no_payment_text"]]) {
    test(`signed in, ${state}, pressed again: still says so, not that it was recorded`, async () => {
      await second({ session: SESSION });
      t.srv.state.withdraw = { state, plan_ended: false, last_day: state === "late" ? "2027-01-14" : null, money_returned: false };
      await t.click(CONFIRM);
      const first = await done();
      await t.open("withdraw");
      await t.click(START);
      await t.click(CONFIRM);
      const again = await done();
      assert.equal(t.calls("/billing/withdraw").length, 2);
      assert.ok(again.includes(word(key, { date: "14 January 2027" })), again);
      assert.equal(await drawn('[data-line^="withdraw_already"]'), false, again);
      assert.equal(again, first);
      assert.equal(await t.visible("[data-cta-id=withdraw-late_cancel]"), state === "late");
    });
  }

  test("asked before and the refund day has passed with no money back: says so", async () => {
    await second({ session: SESSION });
    t.srv.state.withdraw = { state: "already", plan_ended: true, refund_by: "2026-01-20", money_returned: false };
    await t.click(CONFIRM);
    const text = await done();
    assert.equal(await t.text(TITLE), word("withdraw_received_title"));
    assert.ok(text.includes(word("withdraw_stuck_open")), text);
    assert.ok(text.includes(word("withdraw_stuck_refund", { amount: "€18", date: "20 January 2026" })), text);
  });

  for (const [name, withdraw, refund_by] of [
    ["recorded now", {}, "2027-01-20"],
    ["asked before", { state: "already" }, "2027-01-20"],
    ["asked before, the refund day passed", { state: "already" }, "2026-01-20"],
  ]) {
    test(`a refund day with no amount, ${name}: no sentence with a hole`, async () => {
      await second({ session: SESSION });
      Object.assign(t.srv.state.withdraw, withdraw, { refund_by, amount: null });
      await t.click(CONFIRM);
      const text = await done();
      const date = refund_by === "2027-01-20" ? "20 January 2027" : "20 January 2026";
      assert.equal(await drawn('[data-line="withdraw_done_refund_by"]'), false, text);
      assert.equal(await drawn('[data-line="withdraw_stuck_refund"]'), false, text);
      if (refund_by === "2027-01-20") assert.ok(text.includes(word("account_withdrawal_refund_by", { date })), text);
      else assert.ok(text.includes(word("withdraw_already_nothing")), text);
    });
  }

  test("too many requests: names support@ownflow.ai and keeps what was typed", async () => {
    await second();
    t.srv.state.fail["POST /billing/withdraw_form"] = { status: 429, code: "rate_limited" };
    await fill();
    await t.click(CONFIRM);
    await t.sees(word("withdraw_too_many"));
    assert.equal(await t.page.js("document.querySelector('[data-withdraw-error] a').getAttribute('href')"), "mailto:support@ownflow.ai");
    assert.equal(await t.page.js("document.querySelector('#withdraw-name').value"), "Ana Example");
  });

  for (const [name, fail] of [["no answer", "down"], ["a 503", { status: 503, code: "unavailable" }], ["no such route", { status: 404, code: "not_found" }]]) {
    test(`server not reached (${name}): says so, and the next press works`, async () => {
      await second();
      t.srv.state.fail["POST /billing/withdraw_form"] = fail;
      await fill();
      await t.click(CONFIRM);
      await t.sees(word("withdraw_unreached"));
      await t.sees(word("withdraw_unreached_email"));
      assert.equal(await t.visible(DONE), false);
      assert.equal(await t.page.js("document.querySelector('#withdraw-name').value"), "Ana Example");
      t.srv.state.fail = {};
      await t.click(CONFIRM);
      await done();
    });
  }

  test("a missing name or address is asked for before anything is sent; the server's refusal too", async () => {
    await second();
    const under = () => t.page.js("[document.querySelector('[data-withdraw-error]').previousElementSibling?.id, document.activeElement.id]");
    await fill({ name: "" });
    await t.click(CONFIRM);
    await t.sees(word("withdraw_field_needed"));
    assert.deepEqual(await under(), ["withdraw-name", "withdraw-name"]);
    await fill({ account: "" });
    await t.click(CONFIRM);
    await t.sees(word("withdraw_field_needed"));
    assert.deepEqual(await under(), ["withdraw-account-email", "withdraw-account-email"]);
    await fill({ account: "ana" });
    await t.click(CONFIRM);
    await t.sees(word("withdraw_email_wrong"));
    await fill({ email: "ana" });
    await t.click(CONFIRM);
    await t.sees(word("withdraw_email_wrong"));
    assert.deepEqual(t.calls(), []);
    await fill({ name: "see www.example.com", email: "copy@example.com" });
    await t.click(CONFIRM);
    await t.sees(word("withdraw_name_wrong"));
    assert.equal(t.calls()[0].body.email, "copy@example.com");
  });

  test("a refused address marks the field it came from", async () => {
    for (const [email, field] of [["", "withdraw-account-email"], ["copy@example.com", "withdraw-email"]]) {
      await second();
      t.srv.state.fail["POST /billing/withdraw_form"] = { status: 400, code: "bad_request", message: "Invalid email" };
      await fill({ email });
      await t.click(CONFIRM);
      await t.sees(word("withdraw_email_wrong"));
      assert.equal(await t.page.js("document.activeElement.id"), field);
      assert.equal(await t.page.js(`document.querySelector('#${field}').getAttribute('aria-invalid')`), "true");
    }
  });

  test("a sign-in the server no longer takes: the open form, already filled", async () => {
    await second({ session: SESSION });
    t.srv.state.fail["POST /billing/withdraw"] = { status: 401, code: "unauthorized" };
    await t.click(CONFIRM);
    await t.sees(word("withdraw_session_ended"));
    assert.equal(await t.page.js("document.querySelector('#withdraw-account-email').value"), "name@example.com");
    await t.click(CONFIRM);
    await done();
    assert.equal(t.calls("/billing/withdraw_form").length, 1);
    assert.deepEqual(t.calls().filter((c) => c.method === "POST").map((c) => [c.route, c.body.language]), [
      ["/billing/withdraw", "en"],
      ["/billing/withdraw_form", "en"],
    ]);
  });

  test("the way back: step 1 again, with what was typed kept", async () => {
    await second();
    await fill();
    await t.click("[data-withdraw-back]");
    assert.equal(await t.text(TITLE), word("withdraw_title"));
    assert.equal(await focused(), true);
    assert.equal(await t.visible(CONFIRM), false);
    await t.click(START);
    assert.equal(await t.page.js("document.querySelector('#withdraw-name').value"), "Ana Example");
  });

  test("Spanish, with the two fixed labels and lang set", async () => {
    await t.fresh({ language: "es-ES" });
    await t.open("withdraw");
    assert.equal(await t.page.js("document.documentElement.lang"), "es");
    assert.equal(await t.text(START), "Desistir del contrato aquí");
    await t.click(START);
    assert.equal(await t.text(CONFIRM), "Confirmar desistimiento");
    await fill();
    await t.click(CONFIRM);
    assert.ok((await done()).includes(word("withdraw_form_check", {}, "es")));
    await t.click("[data-lang=en]");
    await t.sees(word("withdraw_form_check"));
  });

  test("both calls name the language on screen at the press, not the browser's", async () => {
    for (const [session, route] of [[null, "/billing/withdraw_form"], [SESSION, "/billing/withdraw"]]) {
      for (const pressed of [null, "en"]) {
        await second({ session, language: "es-ES" });
        if (pressed) await t.click(`[data-lang=${pressed}]`);
        const shown = pressed || "es";
        assert.ok(await t.page.until(`document.documentElement.lang === "${shown}"`), shown);
        if (!session) await fill();
        await t.click(CONFIRM);
        await done();
        assert.equal(t.calls(route)[0].body.language, shown, `${route} ${shown}`);
      }
    }
  });

  test("no word file at all: the form keeps its labels and still sends the withdrawal", async () => {
    await t.fresh();
    t.srv.state.noWords = ["en", "es"];
    await t.open("withdraw");
    assert.equal(await t.text(TITLE), WORDS.en.withdraw_title);
    assert.equal(await t.visible("[data-cta-id=withdraw-no_words_support]"), true);
    assert.equal(await t.visible("[data-withdraw-sign-in-open]"), false);
    await t.click(START);
    for (const [selector, key] of [["[for=withdraw-name]", "withdraw_name_label"], ["[for=withdraw-account-email]", "withdraw_account_email_label"], ["[for=withdraw-email]", "withdraw_email_label"], ["[data-withdraw-back]", "withdraw_back"], ["[data-withdraw-contract]", "withdraw_contract_name"]]) {
      assert.equal(await t.text(selector), WORDS.en[key], key);
    }
    await fill();
    await t.click(CONFIRM);
    await done();
    assert.equal(t.calls("/billing/withdraw_form").length, 1);
    assert.equal(t.calls("/billing/withdraw_form")[0].body.language, "en", "the page's own text is English");
    assert.equal(await t.page.js(`document.querySelector('${CONFIRM}').textContent`), "Confirm withdrawal");
  });

  test("a word file that doesn't load: the other language's is used", async () => {
    await t.fresh({ language: "es-ES" });
    t.srv.state.noWords = ["es"];
    await t.open("withdraw");
    assert.equal(await t.page.js("document.documentElement.lang"), "en");
    assert.equal(await t.text(START), "Withdraw from contract here");
    assert.equal(await t.visible("[data-cta-id=withdraw-no_words_support]"), false);
    await t.click(START);
    await fill();
    await t.click(CONFIRM);
    await done();
    assert.equal(t.calls("/billing/withdraw_form")[0].body.language, "en");
  });

  test("keyboard only, from the first step to the last page", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.tabTo(START);
    await t.key("Enter");
    for (const [selector, value] of [["#withdraw-name", "Ana Example"], ["#withdraw-account-email", "ana@example.com"]]) {
      await t.tabTo(selector);
      await t.page.send("Input.insertText", { text: value });
    }
    await t.tabTo(CONFIRM);
    await t.key("Enter");
    await done();
    assert.equal(await t.page.js("document.activeElement === document.querySelector('[data-withdraw-title]')"), true);
  });

});

describe("withdraw, sales closed", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let t;
  before(async () => (t = await setup({ salesOpen: false })));
  after(async () => t?.close());

  test("says payments aren't open and still takes a withdrawal", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.sees(word("payments_closed"));
    await t.click(START);
    await t.type("#withdraw-name", "Ana Example");
    await t.type("#withdraw-account-email", "ana@example.com");
    await t.click(CONFIRM);
    assert.ok(await t.page.until(`document.querySelector('${DONE}').checkVisibility()`));
    assert.deepEqual(t.calls().map((c) => c.route), ["/billing/withdraw_form"]);
  });
});

// ---- every drawn state -------------------------------------------------------

/** Lengths like real sentences, with invented filler, so the layout is tried with more than the short marks. */
const FILLER = "palabra larga de relleno sin sentido alguno para medir ".repeat(8);
const LENGTHS = { title: 34, label: 30, link: 34, button: 30, sentence: 95 };
const filler = (lang, words) =>
  Object.fromEntries(
    Object.entries(words).map(([key, value]) => {
      if (!value.startsWith("[[")) return [key, value];
      const kind = /_title$|_heading$/.test(key) ? "title" : /_label$|_link$/.test(key) ? "label" : /_first$|_back$/.test(key) ? "link" : "sentence";
      const params = value.match(/\{\w+\}/g) || [];
      return [key, [FILLER.slice(0, LENGTHS[kind]).trim(), ...params].join(" ")];
    })
  );

const signedIn = (withdraw) => ({ session: SESSION, withdraw });
const STATES = {
  w1: { session: SESSION },
  w2: { session: SESSION, second: true },
  w3: signedIn({}),
  o1: {},
  o1_sign_in: { open: true },
  o2: { second: true },
  o2_need: { second: true, press: true },
  o3: { second: true, press: true, typed: true },
  al: signedIn({ state: "already", refund_by: "2999-01-20" }),
  late: signedIn({ state: "late", refund_by: null, last_day: "2027-01-14" }),
  none: signedIn({ state: "no_payment", refund_by: null }),
  stuck: signedIn({ state: "already", refund_by: "2026-01-20" }),
  net: { second: true, press: true, typed: true, down: true },
};

/** Puts the page into one of the drawn states. */
async function reach(t, id, options) {
  const state = STATES[id];
  await t.fresh({ session: state.session || null, ...options });
  if (state.session) {
    t.srv.state.sub = PRO;
    t.srv.state.extra = { price: { amount: 1800, currency: "eur" }, refund_until: "2099-01-04" };
  }
  if (state.withdraw) Object.assign(t.srv.state.withdraw, state.withdraw);
  if (state.down) t.srv.state.fail["POST /billing/withdraw_form"] = "down";
  await t.open("withdraw");
  if (state.session) assert.ok(await t.page.until("document.querySelector('[data-line=withdraw_step1_until]')"));
  if (state.open) await t.click("[data-withdraw-sign-in-open]");
  const signed = state.withdraw !== undefined;
  if (!state.second && !signed) return;
  await t.click(START);
  if (state.typed) {
    await t.type("#withdraw-name", "Ana Example");
    await t.type("#withdraw-account-email", "a.very.long.address.of.somebody@subdomain.example.com");
  }
  if (!state.press && !signed) return;
  await t.click(CONFIRM);
  const reached = state.down || (!state.typed && !signed) ? "document.querySelector('[data-withdraw-error]').checkVisibility()" : `document.querySelector('${DONE}').checkVisibility()`;
  assert.ok(await t.page.until(reached), id);
}

/** Contrast of the text on the card and in the footer, and the size of what can be pressed. */
const MEASURE = `(() => {
  const rgb = (c) => c.match(/[\\d.]+/g).map(Number);
  const light = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const behind = (n) => {
    for (; n; n = n.parentElement) {
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (c.length === 3 || c[3] === 1) return c;
    }
  };
  const bad = [];
  for (const n of document.querySelectorAll(".card *, .site-footer a")) {
    if (!n.checkVisibility() || ![...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
    const [a, b] = [light(rgb(getComputedStyle(n).color)), light(behind(n))];
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) bad.push(["contrast", n.textContent.slice(0, 30), ratio.toFixed(2)]);
    if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== "inline") bad.push(["cut", n.textContent.slice(0, 30)]);
  }
  // A link inside a sentence is as tall as the sentence's line.
  for (const n of document.querySelectorAll("button, input, .btn, .link-button, .mark, .site-footer a")) {
    if (!n.checkVisibility()) continue;
    const box = n.getBoundingClientRect();
    if (box.height < 43.5 || box.width < 43.5) bad.push(["small", n.outerHTML.slice(0, 80), box.width, box.height]);
  }
  return bad;
})()`;

/** What is left on the page after taking away every text of the word files. */
async function strangers(t, lang) {
  let text = await t.page.js(`(() => {
    const copy = [...document.querySelectorAll("main, footer, .skip")];
    return copy.map((n) => n.innerText || n.textContent).join(" ");
  })()`);
  const patterns = Object.values(WORDS[lang])
    // "or" and "o", the divider on /account, would take those letters out of whatever else is left.
    .filter((v) => v.length > 2)
    .sort((a, b) => b.length - a.length)
    .map((v) => new RegExp(v.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\w+)\}/g, "(?:\\d{1,2}(?: de)? \\p{L}+(?: de)? \\d{4}(?: \\d\\d:\\d\\d)?|\\d\\d:\\d\\d|[€$]?\\s?[\\d.,]+\\s?[€$]?|[\\w.+-]+@[\\w.-]+\\w|Pro|Max|" + WORDS[lang].withdraw_keep_link + ")?"), "gu"));
  for (const pattern of patterns) text = text.replace(pattern, " ");
  // The signed-in line shows the account and dots between its parts.
  return text.replace(/support@ownflow\.ai|name@example\.com|Analytics|[\s.·]+/g, "");
}

describe("withdraw, the drawn states", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  test("every state, in both languages: the title and only text from the word files", async () => {
    for (const language of ["en-GB", "es-ES"]) {
      for (const id of Object.keys(STATES)) {
        await reach(t, id, { language });
        assert.notEqual(await t.text(TITLE), "", id);
        assert.equal(await strangers(t, language.slice(0, 2)), "", `${language} ${id}`);
      }
    }
    // "net" loses its answer on purpose; nothing else may be logged.
    assert.deepEqual(t.page.problems.filter((p) => !p.includes("ERR_EMPTY_RESPONSE")), []);
  });

  for (const width of [1280, 390, 320]) {
    test(`${width} px, no contract: the links under "Signed in as" stand on their own line, apart`, async () => {
      for (const language of ["en-GB", "es-ES"]) {
        await reach(t, "none", { language, width });
        const box = await t.page.js(`(() => {
          const rect = (part) => document.querySelector("[data-billing-who] " + part).getBoundingClientRect().toJSON();
          return { email: rect("strong"), account: rect(".who-links a"), out: rect("[data-action=sign_out]") };
        })()`);
        const label = `${language} ${width}`;
        assert.ok(box.account.top >= box.email.bottom - 1, `${label}: "Your account" shares a line with the address`);
        assert.ok(box.out.left - box.account.right >= 12 || box.out.top >= box.account.bottom - 1, `${label}: the two links touch`);
        assert.ok(box.account.height >= 43.5 && box.out.height >= 43.5, `${label}: too small to press`);
        await t.fits(label);
      }
    });
  }
});

describe("withdraw, the layout with text of a real length", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let t;
  before(async () => (t = await setup({ words: filler })));
  after(async () => t?.close());

  for (const width of [1280, 390, 320]) {
    test(`${width} px: every state, both languages, light and dark`, async () => {
      for (const theme of ["light", "dark"]) {
        for (const language of ["en-GB", "es-ES"]) {
          for (const id of Object.keys(STATES)) {
            await reach(t, id, { language, width, theme });
            const label = `${language} ${theme} ${width} ${id}`;
            await t.fits(label);
            assert.deepEqual(await t.page.js(MEASURE), [], label);
          }
        }
      }
    });
  }
});
