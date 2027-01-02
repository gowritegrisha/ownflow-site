// Provider availability and account creation by email are independent.
// /account, /buy and /withdraw share one sign-in, so the cases run on all three.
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
import { SESSION, SESSION_KEY, SITE, setup, word } from "./pay-harness.mjs";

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

    test(`/${name}: paste replaces a partial entry and submits only an unambiguous code once`, async () => {
      await askForCode(t, name, "name@example.com");
      assert.ok(await codeField(t));
      await t.type("#signin-code", "999");
      const paste = (text) => t.page.js(`(() => {
        const data = new DataTransfer();
        data.setData("text/plain", ${JSON.stringify(text)});
        const field = document.querySelector("#signin-code");
        const event = new ClipboardEvent("paste", { clipboardData: data, cancelable: true });
        field.dispatchEvent(event);
        return [event.defaultPrevented, field.value];
      })()`);
      for (const text of ["", "456", "12345678901", "30.12.2026 21:20", "123.456-78 90", "1234567890 or 9876543210"]) {
        assert.deepEqual(await paste(text), [true, "999"]);
      }
      assert.equal(await t.page.js("window.__sb.calls.filter(c => c[0] === 'verifyOtp').length"), 0);
      assert.deepEqual(await paste("30.12.2026 21:20\nOrder 4821\n123-456 7890"), [true, CODE]);
      await t.sees(SIGNED_IN[name]);
      assert.deepEqual(await t.page.js("window.__sb.calls.filter(c => c[0] === 'verifyOtp').map(c => c[1].token)"), [CODE]);
    });

    test(`/${name}: invalid paste after a refusal keeps only the digits still visible`, async () => {
      await askForCode(t, name, "name@example.com");
      assert.ok(await codeField(t));
      await enterCode(t, "1111111111");
      await t.sees(word("err_code_wrong"));
      const visible = name === "account" ? "1111111111" : "";
      assert.equal(await t.page.js(`(() => {
        const field = document.querySelector("#signin-code");
        field.value += "xx";
        field.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", data: "xx" }));
        return field.value;
      })()`), visible);
      assert.equal(await t.page.js("window.__sb.calls.filter(c => c[0] === 'verifyOtp').length"), 1);
    });

    for (const inputType of ["insertFromPaste", "insertCompositionText"]) {
      test(`/${name}: ${inputType} respects the typed digits`, async () => {
        await askForCode(t, name, "name@example.com");
        assert.ok(await codeField(t));
        await t.type("#signin-code", "123");
        const insert = (data) => t.page.js(`(() => {
          const field = document.querySelector("#signin-code");
          const data = ${JSON.stringify(data)};
          field.value += data ?? "4567890";
          field.dispatchEvent(new InputEvent("input", {
            inputType: "${inputType}", data, isComposing: "${inputType}" === "insertCompositionText",
          }));
          return field.value;
        })()`);
        if (inputType === "insertFromPaste") assert.equal(await insert(null), "123");
        assert.equal(await insert("45"), inputType === "insertFromPaste" ? "123" : "12345");
        assert.equal(await t.page.js("window.__sb.calls.filter(c => c[0] === 'verifyOtp').length"), 0);
        assert.equal(await insert(inputType === "insertFromPaste" ? CODE : "67890"), CODE);
        await t.sees(SIGNED_IN[name]);
        assert.deepEqual(await t.page.js("window.__sb.calls.filter(c => c[0] === 'verifyOtp').map(c => c[1].token)"), [CODE]);
      });
    }

    test(`/${name}: an account that exists still gets its code and gets in`, async () => {
      await askForCode(t, name, "name@example.com");
      assert.ok(await codeField(t), await t.text("main"));
      assert.deepEqual(await asked(t), [false]);
      await enterCode(t, CODE);
      assert.ok(await t.page.until("window.__sb.calls.some(c => c[0] === 'verifyOtp')"));
      await t.sees(SIGNED_IN[name]);
      assert.deepEqual(t.page.problems, []);
    });
  }

  test("with additional providers closed, billing choices are stripped and ignored", async () => {
    await t.fresh();
    await t.open("account?from=max");
    assert.equal(await t.page.js("location.search"), "");
    await t.page.js("localStorage.setItem('ownflow_email_return', Date.now() + '|max')");
    await t.open("account?code=mail");
    await t.sees("name@example.com");
    assert.equal(await t.page.js("location.pathname"), "/account");
  });

  test("the code field takes all ten digits", async () => {
    await askForCode(t, "account", "name@example.com");
    assert.ok(await codeField(t), await t.text("main"));
    // Digit by digit, as typed: a whole code at once would be sent and the field gone.
    for (const digit of CODE) await enterCode(t, digit);
    assert.equal(await t.page.js("document.querySelector('#signin-code').value"), CODE);
  });
});

describe("email registration and additional providers enabled", { skip }, () => {
  let t;
  before(async () => (t = await setup({ codeSignUpOpen: true, providersOpen: true, maxOpen: true })));
  after(async () => t?.close());

  test("/account#sign-up offers the code too", async () => {
    await t.fresh();
    await t.open("account#sign-up");
    assert.equal(await t.visible("#signin-email"), true);
  });

  test("/account can send a code to a new address", async () => {
    await askForCode(t, "account", "stranger@example.com");
    assert.ok(await codeField(t), await t.text("main"));
    assert.deepEqual(await asked(t), [true]);
    assert.equal(await t.text("#signin-error"), "");
  });

  for (const lang of ["en", "es"]) {
    for (const plan of ["pro", "max"]) {
      test(`${lang}: Apple returns to ${plan} checkout with the relay account`, async () => {
        await t.fresh({ language: lang });
        t.srv.state.extra = { takes_purchase_source: true, max_prices: [{ amount: 6900, currency: "eur" }] };
        const target = plan === "max" ? "buy?plan=max" : "buy";
        await t.open(target);
        await t.sees(word("apple_relay", {}, lang));
        assert.equal(await t.page.js("location.pathname"), "/account");
        await t.click("[data-action=sign_in_apple]");
        assert.ok(await t.page.until("window.__sb?.calls.some(([name]) => name === 'signInWithOAuth')"));
        const args = await t.page.js("window.__sb.calls.find(([name]) => name === 'signInWithOAuth')[1]");
        assert.equal(args.provider, "apple");
        assert.equal(args.options.redirectTo, t.base + "/account");
        await t.open("account?code=relay");
        await t.sees("relay@example.com");
        assert.equal(await t.page.js("location.href"), t.base + (plan === "max" ? "/buy?plan=max&src=" : "/buy?src="));
        assert.equal(await t.page.js("document.documentElement.lang"), lang);
        await t.click("#buy-consent");
        await t.click("[data-buy-continue]");
        assert.ok(await t.page.until("location.hostname === 'checkout.stripe.test'"));
        const [checkout] = t.calls("/billing/checkout");
        assert.equal(checkout.auth, "Bearer relay-token");
        assert.equal(checkout.body.plan_id, plan);
        assert.equal(checkout.body.purchase_source, undefined);
      });
    }

    test(`${lang}: withdrawal stays open, optional code sign-in returns without a redirect loop`, async () => {
      await t.fresh({ language: lang });
      await t.open("withdraw");
      assert.equal(await t.visible("[data-withdraw-start]"), true);
      assert.equal(await t.page.js("!!document.querySelector('#signin-email')"), false);
      await t.click("[data-withdraw-sign-in-open]");
      assert.ok(await t.page.until("location.pathname === '/account' && document.querySelector('.relay')"));
      await t.sees(word("apple_relay", {}, lang));
      await t.type("#signin-email", "name@example.com");
      await t.click(SEND);
      assert.ok(await codeField(t));
      await enterCode(t, CODE);
      assert.ok(await t.page.until("location.pathname === '/withdraw' && document.querySelector('[data-signed-in-only]')?.checkVisibility()"));
      assert.equal(await t.page.js("document.documentElement.lang"), lang);
      await t.page.js("history.back()");
      await t.page.wait(300);
      assert.equal(await t.page.js("location.pathname"), "/withdraw");
      assert.deepEqual(t.calls("/billing/withdraw"), []);
    });
  }

  test("both plan links keep an unknown source after another tab signs in during a purchase", async () => {
    await t.fresh();
    t.srv.state.extra = { takes_purchase_source: true, max_prices: [{ amount: 6900, currency: "eur" }] };
    await t.open("buy?src=settings");
    await t.sees(word("apple_relay"));
    await t.page.js(`localStorage.setItem('${SESSION_KEY}', ${JSON.stringify(JSON.stringify(SESSION))})`);
    await t.page.reload();
    const links = () => t.page.js(`Array.from(document.querySelectorAll('[data-cta-id="account-get_pro"], [data-cta-id="account-get_max"]'), a => a.getAttribute("href"))`);
    await t.sees(word("get_max"));
    assert.deepEqual(await links(), ["buy?src=", "buy?plan=max&src="]);
    await t.open("account");
    await t.sees(word("get_max"));
    assert.deepEqual(await links(), ["buy", "buy?plan=max"]);
  });

  test("a purchase through account cannot inherit an unrelated pricing source or default to website", async () => {
    await t.fresh();
    t.srv.state.extra = { takes_purchase_source: true };
    // Both redirects replace the current entry. The previous pricing entry is unrelated.
    await t.page.open(t.base + "/pricing?src=history_wall");
    await t.open("buy?src=settings");
    await t.sees(word("apple_relay"));
    assert.equal(await t.page.js("location.search"), "?from=pro");
    await t.type("#signin-email", "name@example.com");
    await t.click(SEND);
    assert.ok(await codeField(t));
    await enterCode(t, CODE);
    assert.ok(await t.page.until("document.querySelector('#buy-consent')?.checkVisibility()"));
    await t.click("#buy-consent");
    await t.click("[data-buy-continue]");
    assert.ok(await t.page.until("location.hostname === 'checkout.stripe.test'"));
    const [checkout] = t.calls("/billing/checkout");
    assert.equal(checkout.body.plan_id, "pro");
    assert.equal(checkout.body.purchase_source, undefined);
  });

  test("Back through sign-up history after Max sign-in does not reopen checkout", async () => {
    await t.fresh();
    t.srv.state.extra = { max_prices: [{ amount: 6900, currency: "eur" }] };
    await t.open("withdraw");
    await t.open("buy?plan=max");
    await t.sees(word("apple_relay"));
    await t.click("[data-way=sign_up]");
    assert.ok(await t.page.until("document.querySelector('[data-way=log_in]')"));
    await t.click("[data-way=log_in]");
    assert.ok(await t.page.until("document.querySelector('[data-way=sign_up]')"));
    await t.type("#signin-email", "name@example.com");
    await t.click(SEND);
    assert.ok(await codeField(t));
    await enterCode(t, CODE);
    assert.ok(await t.page.until("location.search === '?plan=max&src=' && document.querySelector('#buy-consent')?.checkVisibility()"));
    await t.page.js("history.back()");
    assert.ok(await t.page.until("location.pathname === '/account'"));
    await t.page.wait(300);
    assert.equal(await t.page.js("location.pathname"), "/account");
  });

  test("the public withdrawal form still submits without a session", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.click("[data-withdraw-start]");
    await t.type("#withdraw-name", "Ana Example");
    await t.type("#withdraw-account-email", "name@example.com");
    await t.click("[data-withdraw-confirm]");
    assert.ok(await t.page.until("document.querySelector('[data-withdraw-step=done]').checkVisibility()"));
    assert.deepEqual(t.calls().map(({ route, auth }) => [route, auth]), [["/billing/withdraw_form", null]]);
  });

  async function requestFromBilling(target) {
    await t.fresh();
    t.srv.state.extra = { max_prices: [{ amount: 6900, currency: "eur" }] };
    await t.open(target);
    if (target === "withdraw") await t.click("[data-withdraw-sign-in-open]");
    assert.ok(await t.page.until("location.pathname === '/account' && document.querySelector('#signin-email')"));
    await t.type("#signin-email", "name@example.com");
    await t.click(SEND);
    assert.ok(await codeField(t));
  }

  for (const target of ["buy?plan=max", "withdraw"]) {
    test(`email button in a fresh tab returns to ${target} only once`, async () => {
      await requestFromBilling(target);
      await t.page.js("sessionStorage.clear()");
      await t.open("account?code=mail");
      assert.equal(await t.page.js("location.href"), t.base + (target === "withdraw" ? "/withdraw" : "/buy?plan=max&src="));
      await t.open("account?code=another");
      await t.sees("name@example.com");
      assert.equal(await t.page.js("location.pathname"), "/account");
    });
  }

  test("Back from Max and Log out leave the next person on their own account", async () => {
    await requestFromBilling("buy?plan=max");
    await t.open("account?code=mail");
    assert.ok(await t.page.until("location.search === '?plan=max&src=' && document.querySelector('#buy-consent')?.checkVisibility()"));
    await t.page.js("history.back()");
    assert.ok(await t.page.until("location.pathname === '/account'"));
    // Back can restore the pre-sign-in code form from the browser cache.
    if (await t.visible("#signin-code")) await t.page.reload();
    assert.ok(await t.page.until("document.querySelector('[data-way=log_out]')?.checkVisibility()"));
    const afterBack = await t.page.js("location.href");
    await t.click("[data-way=log_out]");
    assert.ok(await t.page.until("document.querySelector('#signin-email')?.checkVisibility()"));
    await t.type("#signin-email", "second@example.com");
    await t.click(SEND);
    assert.ok(await codeField(t));
    await enterCode(t, CODE);
    await t.sees("second@example.com");
    assert.equal(await t.page.js("location.href"), t.base + "/account");
    assert.equal(afterBack, t.base + "/account");
  });

  test("an emailed button error in a fresh tab keeps Max for a retry", async () => {
    await requestFromBilling("buy?plan=max");
    await t.page.js("sessionStorage.clear()");
    await t.open("account?error=expired");
    await t.sees(word("err_sign_in_failed"));
    assert.equal(await t.page.js("location.search"), "?from=max");
    assert.equal(await t.page.js("localStorage.getItem('ownflow_email_return')"), null);
    await t.type("#signin-email", "name@example.com");
    await t.click(SEND);
    assert.ok(await codeField(t));
    await enterCode(t, CODE);
    assert.ok(await t.page.until("location.pathname === '/buy' && location.search === '?plan=max&src='"));
  });

  for (const cancelled of [false, true]) {
    test(`reload before code sign-in keeps Max, provider cancelled: ${cancelled}`, async () => {
      await t.fresh();
      t.srv.state.extra = { max_prices: [{ amount: 6900, currency: "eur" }] };
      await t.open("buy?plan=max");
      await t.sees(word("apple_relay"));
      if (cancelled) {
        await t.click("[data-action=sign_in_apple]");
        assert.ok(await t.page.until("window.__sb?.calls.some(([name]) => name === 'signInWithOAuth')"));
        await t.open("account?error=cancelled");
      }
      await t.page.reload();
      await t.type("#signin-email", "name@example.com");
      await t.click(SEND);
      assert.ok(await codeField(t));
      await enterCode(t, CODE);
      assert.ok(await t.page.until("location.pathname === '/buy' && location.search === '?plan=max&src='"));
    });
  }

  test("a refused purchase session explains why sign-in is needed again", async () => {
    await t.fresh({ session: SESSION, language: "es" });
    t.srv.state.fail["GET /billing/status"] = { status: 401, code: "unauthorized" };
    await t.open("buy");
    await t.sees(word("err_unauthorized", {}, "es"));
    assert.equal(await t.page.js("location.pathname"), "/account");
  });

  test("a later email requested outside billing clears the previous choice", async () => {
    await requestFromBilling("buy?plan=max");
    await t.open("account");
    await t.type("#signin-email", "name@example.com");
    await t.click(SEND);
    assert.ok(await codeField(t));
    await t.open("account?code=mail");
    await t.sees("name@example.com");
    assert.equal(await t.page.js("location.pathname"), "/account");
  });

  test("an expired email return is ignored, and only exact choices survive address cleanup", async () => {
    await t.fresh();
    await t.open("account?from=withdraw&from=unknown&from=//example.invalid&from=max123");
    assert.equal(await t.page.js("location.search"), "?from=withdraw");
    await t.page.js("localStorage.setItem('ownflow_email_return', (Date.now() - 3600000) + '|max')");
    await t.open("account?code=mail");
    await t.sees("name@example.com");
    assert.equal(await t.page.js("location.pathname"), "/account");
    assert.equal(await t.page.js("localStorage.getItem('ownflow_email_return')"), null);
  });

  test("a stored URL cannot redirect a provider callback", async () => {
    await t.fresh();
    await t.open("account");
    await t.page.js("sessionStorage.setItem('ownflow_billing_return', '//example.invalid')");
    await t.open("account?code=relay");
    await t.sees("relay@example.com");
    assert.equal(await t.page.js("location.href"), t.base + "/account");
  });
});

describe("Apple and GitHub available before email registration", { skip }, () => {
  let t;
  before(async () => (t = await setup({ providersOpen: true, maxOpen: true })));
  after(async () => t?.close());

  for (const target of ["account", "buy", "buy?plan=max", "withdraw"]) {
    test(`${target} offers providers without creating an account by code`, async () => {
      await t.fresh();
      await t.open(target);
      if (target === "withdraw") await t.click("[data-withdraw-sign-in-open]");
      assert.ok(await t.page.until("location.pathname === '/account' && document.querySelector('.relay')"));
      await t.type("#signin-email", "stranger@example.com");
      await t.click(SEND);
      assert.ok(await t.page.until("document.querySelector('#signin-error')"));
      await t.sees("If you don’t have an Ownflow account yet, sign up with Google, Apple or GitHub.", "#signin-error");
      await t.click("[data-action=language][data-lang=es]");
      await t.sees("Si aún no tienes una cuenta de Ownflow, regístrate con Google, Apple o GitHub.", "#signin-error");
      await t.click("[data-action=language][data-lang=en]");
      assert.ok(await t.page.until("document.documentElement.lang === 'en'"));
      assert.deepEqual(await asked(t), [false]);
      assert.equal(await t.visible("#signin-code"), false);
      await t.click("[data-way=sign_up]");
      assert.ok(await t.page.until("document.querySelector('[data-way=log_in]')"));
      assert.equal(await t.visible("#signin-email"), false);
      assert.equal(await t.visible(".help"), false);
      assert.equal(await t.visible(".relay"), false);
      await t.click("[data-action=sign_in_github]");
      assert.ok(await t.page.until("window.__sb.calls.some(c => c[0] === 'signInWithOAuth' && c[1].provider === 'github')"));
      await t.open("account?code=example");
      if (target === "account") await t.sees(word("mac_in_app_github"));
      else {
        const path = target === "withdraw" ? "/withdraw" : "/buy";
        assert.ok(await t.page.until(`location.pathname === '${path}'`));
        assert.equal(await t.page.js("new URLSearchParams(location.search).get('plan')"), target.includes("max") ? "max" : null);
      }
    });
  }

  test("the code limit names every available provider in both languages", async () => {
    await t.fresh();
    await t.open("buy");
    assert.ok(await t.page.until("location.pathname === '/account' && document.querySelector('#signin-email')"));
    await t.type("#signin-email", "limit@example.com");
    await t.click(SEND);
    assert.ok(await t.page.until("document.querySelector('#signin-error')"));
    await t.sees("Too many codes for now. Wait a few minutes, or sign in with Google, Apple or GitHub.", "#signin-error");
    await t.click("[data-action=language][data-lang=es]");
    await t.sees("Demasiados códigos por ahora. Espera unos minutos o inicia sesión con Google, Apple o GitHub.", "#signin-error");
    assert.deepEqual(await asked(t), [false]);
  });

  test("an existing account can still sign in by email and return to withdrawal", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.click("[data-withdraw-sign-in-open]");
    assert.ok(await t.page.until("location.pathname === '/account' && document.querySelector('#signin-email')"));
    await t.type("#signin-email", "name@example.com");
    await t.click(SEND);
    assert.ok(await codeField(t));
    assert.deepEqual(await asked(t), [false]);
    await enterCode(t, CODE);
    assert.ok(await t.page.until("location.pathname === '/withdraw' && document.querySelector('[data-signed-in-only]')?.checkVisibility()"));
  });
});

test("Apple and GitHub open with Mac 0.12.0 and email registration stays closed for its launch", () => {
  const read = (name) => fs.readFileSync(path.join(SITE, name), "utf8");
  const code = read("billing.js");
  const providers = code.match(/providers_open: (?:false|true),/g) || [];
  const registration = code.match(/code_sign_up_open: (?:false|true),/g) || [];
  assert.equal(providers.length, 1);
  assert.equal(registration.length, 1);
  const [, major, minor, patch] = read("download.html").match(/\bOwnflow (\d+)\.(\d+)\.(\d+)/).map(Number);
  if (major === 0 && minor < 12) assert.equal(providers[0], "providers_open: false,");
  else assert.equal(providers[0], "providers_open: true,");
  if (major === 0 && (minor < 12 || (minor === 12 && patch === 0))) assert.equal(registration[0], "code_sign_up_open: false,");
});
