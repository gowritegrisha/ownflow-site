// /withdraw in headless Chrome against the pretend server of pay-harness.mjs:
//
//   node --test _tests/withdraw.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// browser cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { SESSION, setup, word } from "./pay-harness.mjs";

const START = "[data-withdraw-start]";
const CONFIRM = "[data-withdraw-confirm]";
const DONE = '[data-withdraw-step="done"]';

describe("withdraw", { skip: HAVE_CHROME ? false : `no Chrome at ${CHROME}` }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  async function second(options = {}) {
    await t.fresh(options);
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
    return await t.text(DONE);
  };

  test("step 1 says what happens; step 2 asks for the name, the contract and the email, and nothing else", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.sees(word("withdraw_step1_plan"));
    await t.sees(word("withdraw_step1_money"));
    assert.equal(await t.text(START), "Withdraw from contract here");
    assert.equal(await t.visible(CONFIRM), false);
    await t.click(START);
    assert.equal(await t.text(CONFIRM), "Confirm withdrawal");
    const fields = await t.page.js(
      "[...document.querySelectorAll('[data-withdraw-form] :is(input, select, textarea)')].map((n) => [n.name, n.type])"
    );
    assert.deepEqual(fields, [["name", "text"], ["account_email", "email"], ["email", "email"]]);
  });

  test("signed out: withdraw_form without a token, and the same last page for every address", async () => {
    const pages = [];
    for (const account of ["ana@example.com", "nobody@example.org"]) {
      await second();
      await fill({ account });
      await t.click(CONFIRM);
      pages.push(await done());
      const [call] = t.calls("/billing/withdraw_form");
      assert.equal(call.auth, null);
      assert.deepEqual(call.body, { name: "Ana Example", account_email: account });
      assert.ok(!t.srv.log.some((r) => r.path === "/sb/supabase.js"), "no sign-in library");
      assert.deepEqual(t.events(), []);
    }
    assert.equal(pages[0], pages[1]);
    assert.ok(pages[0].includes(word("withdraw_done_form")));
    assert.ok(!pages[0].includes("example"), "no address on the page");
  });

  test("signed in: the fields are filled, and the result says recorded and by when the money comes back", async () => {
    await second({ session: SESSION });
    assert.equal(await t.page.js("document.querySelector('#withdraw-name').value"), "Ana Example");
    assert.equal(await t.page.js("document.querySelector('#withdraw-email').value"), "name@example.com");
    await t.sees(word("withdraw_contract_value", { email: "name@example.com" }));
    assert.equal(await t.visible("#withdraw-account-email"), false);
    await t.click(CONFIRM);
    const text = await done();
    assert.ok(text.includes(word("withdraw_done_title")));
    assert.ok(text.includes(word("withdraw_done_plan_ended")));
    assert.ok(text.includes(word("withdraw_done_refund_by", { date: "20 Jan 2027" })), text);
    assert.doesNotMatch(text, /\bsent\b|refunded/i);
    assert.deepEqual(t.calls("/billing/withdraw")[0].body, { name: "Ana Example", email: "name@example.com" });
    assert.equal(t.calls("/billing/withdraw")[0].auth, "Bearer stub-token");
    assert.equal(t.calls("/billing/withdraw_form").length, 0);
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
    assert.ok((await done()).includes(word("withdraw_already_title")));
  });

  for (const [state, keys] of [
    ["late", ["withdraw_late_title"]],
    ["no_payment", ["withdraw_no_payment_title", "withdraw_no_payment_text"]],
  ]) {
    test(`signed in, ${state}: recorded, with no refund date`, async () => {
      await second({ session: SESSION });
      t.srv.state.withdraw = { state, plan_ended: false, last_day: state === "late" ? "2027-01-14" : null, money_returned: false };
      await t.click(CONFIRM);
      const text = await done();
      for (const key of keys) assert.ok(text.includes(word(key)), text);
      if (state === "late") assert.ok(text.includes(word("withdraw_late_text", { date: "14 Jan 2027" })), text);
      assert.ok(!text.includes("[[words: withdraw_done_refund_by]]"), text);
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
      assert.equal(await t.visible(DONE), false);
      t.srv.state.fail = {};
      await t.click(CONFIRM);
      await done();
    });
  }

  test("a missing name or address is asked for before anything is sent; the server's refusal too", async () => {
    await second();
    await fill({ name: "" });
    await t.click(CONFIRM);
    await t.sees(word("withdraw_name_wrong"));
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

  test("a sign-in the server no longer takes: the open form, already filled", async () => {
    await second({ session: SESSION });
    t.srv.state.fail["POST /billing/withdraw"] = { status: 401, code: "unauthorized" };
    await t.click(CONFIRM);
    await t.sees(word("withdraw_session_ended"));
    assert.equal(await t.page.js("document.querySelector('#withdraw-account-email').value"), "name@example.com");
    await t.click(CONFIRM);
    await done();
    assert.equal(t.calls("/billing/withdraw_form").length, 1);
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
    assert.ok((await done()).includes(word("withdraw_done_form", {}, "es")));
    await t.click("[data-lang=en]");
    await t.sees(word("withdraw_done_form"));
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
    assert.equal(await t.page.js("document.activeElement === document.querySelector('[data-done-heading]')"), true);
  });

  test("phone and desktop width: no sideways scroll on any step", async () => {
    for (const width of [360, 390, 1440]) {
      for (const language of ["en-GB", "es-ES"]) {
        await t.fresh({ width, language });
        await t.open("withdraw");
        await t.fits(`${language} ${width} first`);
        await t.click(START);
        await t.fits(`${language} ${width} second`);
        await fill({ account: "a.very.long.address.of.somebody@subdomain.example.com" });
        await t.click(CONFIRM);
        await done();
        await t.fits(`${language} ${width} done`);
      }
    }
    assert.deepEqual(t.page.problems, []);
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
