// Until Mac 0.12.0 is out, the emailed code signs in only an account that exists: the released Mac apps, 0.11.0
// included, have codes switched off, so an account made with a code on the website has no way into them. /account,
// /buy and /withdraw share one sign-in, so the cases run on all three.
//
//   node --test _tests/sign-up.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// browser cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { SITE, setup, word } from "./pay-harness.mjs";

const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;
const PAGES = ["account", "buy", "withdraw"];
// From Ownflow Design, word for word.
const NO_ACCOUNT = {
  en: "If you don’t have an Ownflow account yet, sign up with Google.",
  es: "Si aún no tienes una cuenta de Ownflow, regístrate con Google.",
};
// What each page shows once name@example.com is in.
const SIGNED_IN = {
  account: "name@example.com",
  buy: word("buy_for_account", { email: "name@example.com" }),
  withdraw: word("withdraw_step1_lead"),
};
// The server's codes have ten digits today.
const CODE = "1234567890";
const SEND = "[data-signin] button[type=submit]";

async function askForCode(t, name, email, options = {}) {
  await t.fresh(options);
  await t.open(name);
  // /withdraw keeps its sign-in behind a link.
  if (name === "withdraw") await t.click("[data-withdraw-sign-in-open]");
  await t.type("#signin-email", email);
  await t.click(SEND);
}

/** shouldCreateUser of every code asked for. */
const asked = (t) =>
  t.page.js("window.__sb.calls.filter((c) => c[0] === 'signInWithOtp').map((c) => c[1].options.shouldCreateUser)");

const codeField = (t) => t.page.until("document.querySelector('#signin-code')");

/** Types the code as a person does: a maxlength cuts this short, and setting .value would not show it. */
async function enterCode(t, code) {
  await t.page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await t.page.js("document.querySelector('#signin-code').focus()");
  await t.page.send("Input.insertText", { text: code });
}

describe("the emailed code, while it creates no account", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  for (const name of PAGES) {
    for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
      test(`/${name}, ${lang}: an address with no account gets the sentence and the Google button, and no code`, async () => {
        await askForCode(t, name, "stranger@example.com", { language });
        await t.sees(NO_ACCOUNT[lang]);
        assert.deepEqual(await asked(t), [false]);
        assert.equal(await t.page.js("!!document.querySelector('#signin-code')"), false);
        assert.equal(await t.text("[data-action=sign_in_google]"), word(name === "account" ? "continue_google" : "sign_in_google", {}, lang));
        await t.click("[data-action=sign_in_google]");
        assert.ok(await t.page.until("window.__sb.calls.some((c) => c[0] === 'signInWithOAuth' && c[1].provider === 'google')"));
        assert.deepEqual(t.page.problems, []);
      });
    }

    test(`/${name}: an account that exists still gets its code and gets in`, async () => {
      await askForCode(t, name, "name@example.com");
      assert.ok(await codeField(t), await t.text("main"));
      assert.deepEqual(await asked(t), [false]);
      await enterCode(t, CODE);
      // /account sends a whole code by itself.
      if (name !== "account") await t.click(SEND);
      await t.sees(SIGNED_IN[name]);
      assert.deepEqual(t.page.problems, []);
    });
  }

  test("the code field takes all ten digits", async () => {
    await askForCode(t, "account", "name@example.com");
    assert.ok(await codeField(t), await t.text("main"));
    // Digit by digit, as typed: a whole code at once would be sent and the field gone.
    for (const digit of CODE) await enterCode(t, digit);
    assert.equal(await t.page.js("document.querySelector('#signin-code').value"), CODE);
  });
});

describe("the emailed code, with the switch turned for Mac 0.12.0", { skip }, () => {
  let t;
  before(async () => (t = await setup({ codeSignUpOpen: true })));
  after(async () => t?.close());

  test("/account#sign-up offers the code too", async () => {
    await t.fresh();
    await t.open("account#sign-up");
    assert.equal(await t.visible("#signin-email"), true);
  });

  for (const name of PAGES) {
    test(`/${name}: an address with no account gets a code, as before`, async () => {
      await askForCode(t, name, "stranger@example.com");
      assert.ok(await codeField(t), await t.text("main"));
      assert.deepEqual(await asked(t), [true]);
      assert.equal(await t.text("#signin-error"), "");
    });
  }
});

test("billing.js holds the switch once, and it is off while the Mac download is older than 0.12.0", () => {
  const read = (name) => fs.readFileSync(path.join(SITE, name), "utf8");
  const found = read("billing.js").match(/code_sign_up_open: (?:false|true),/g) || [];
  assert.equal(found.length, 1, "code_sign_up_open in billing.js");
  const [, major, minor] = read("download.html").match(/\bOwnflow (\d+)\.(\d+)\.\d+/).map(Number);
  if (major === 0 && minor < 12) assert.equal(found[0], "code_sign_up_open: false,");
});
