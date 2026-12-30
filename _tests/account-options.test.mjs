// Run with node --test _tests/account-options.test.mjs and Chrome.
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { setup, word } from "./pay-harness.mjs";

const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;
const order = "[...document.querySelectorAll('.providers button')].map(b => b.dataset.action.slice(8))";

for (const [providersOpen, codeSignUpOpen] of [[false, false], [true, false], [false, true], [true, true]]) {
  describe(`account choices with providers=${providersOpen}, code registration=${codeSignUpOpen}`, { skip }, () => {
    let t;
    before(async () => (t = await setup({ codeSignUpOpen, providersOpen })));
    after(async () => t?.close());

    for (const lang of ["en", "es"]) {
      test(`both forms in ${lang}, on desktop, iPhone and inside another app`, async () => {
        const original = await t.page.js("navigator.userAgent");
        try {
          for (const [ua, first] of [[original, "google"], ["iPhone Safari/604.1", "apple"], ["iPhone Instagram", null]]) {
            await t.page.send("Emulation.setUserAgentOverride", { userAgent: ua });
            for (const name of ["account", "account#sign-up"]) {
              await t.fresh({ language: lang });
              await t.open(name);
              const choices = first === "apple" ? ["apple", "google", "github"] : ["google", "apple", "github"];
              assert.deepEqual(await t.page.js(order), first ? (providersOpen ? choices : ["google"]) : []);
              assert.equal(await t.visible("#signin-email"), codeSignUpOpen || name === "account");
              assert.equal(await t.text(".relay"), providersOpen && name === "account" ? word("apple_relay", {}, lang) : "");
              assert.equal(await t.visible(".help"), !providersOpen && !codeSignUpOpen && name === "account#sign-up");
              if (first && providersOpen) {
                assert.equal(await t.text(".github"), word("continue_github", {}, lang));
                assert.equal(await t.page.js("document.querySelector('.apple img').alt"), word("continue_apple", {}, lang));
                assert.ok(await t.page.until("[...document.querySelectorAll('.providers img')].every(i => i.naturalWidth)"));
              }
              assert.deepEqual(t.page.problems, []);
            }
          }
        } finally {
          await t.page.send("Emulation.setUserAgentOverride", { userAgent: original });
        }
      });
    }

    if (!providersOpen) return;
    for (const provider of ["apple", "github", "google"]) {
      test(`${provider} returns to the account and is named on the Mac step`, async () => {
        await t.fresh();
        await t.open("account#sign-up");
        await t.click(`[data-action=sign_in_${provider}]`);
        assert.ok(await t.page.until("window.__sb?.calls.some(c => c[0] === 'signInWithOAuth')"));
        const args = await t.page.js("window.__sb.calls.find(c => c[0] === 'signInWithOAuth')[1]");
        assert.equal(args.provider, provider);
        assert.equal(args.options.redirectTo, t.base + "/account");
        if (provider !== "google") assert.deepEqual(Object.keys(args.options), ["redirectTo"]);
        await t.open("account?code=example");
        await t.sees(word("mac_in_app_" + provider));
        assert.deepEqual(t.page.problems, []);
      });
    }

    test("Apple survives reload, while a tab without the sign-in record names the primary provider", async () => {
      await t.fresh();
      await t.open("account");
      await t.click("[data-action=sign_in_apple]");
      assert.ok(await t.page.until("window.__sb?.calls.some(c => c[0] === 'signInWithOAuth')"));
      await t.open("account?code=linked");
      await t.sees(word("mac_in_app_apple"));
      await t.page.reload();
      await t.sees(word("mac_in_app_apple"));

      // Drop the opener's sessionStorage copy, keeping the shared Auth session in localStorage.
      await t.page.send("Runtime.evaluate", { expression: "window.otherTab = window.open('about:blank')", userGesture: true });
      assert.ok(await t.page.js("!!window.otherTab"));
      try {
        await t.page.js("otherTab.sessionStorage.clear(); otherTab.location.href = location.href");
        const hint = "otherTab.document.querySelector('[data-mac-in-app]')";
        assert.ok(await t.page.until(`${hint}?.innerText === ${JSON.stringify(word("mac_in_app_google"))}`));
      } finally {
        await t.page.js("otherTab.close()");
      }
      assert.deepEqual(t.page.problems, []);
    });

    test("an email login names a linked provider on a Mac without emailed codes", async () => {
      await t.fresh({ session: {
        access_token: "stub-token",
        user: { email: "name@example.com", app_metadata: { provider: "email", providers: ["email", "apple"] } },
      } });
      await t.open("account");
      await t.sees(codeSignUpOpen ? word("mac_in_app_email", { email: "name@example.com" }) : word("mac_in_app_apple"));
    });

    if (!codeSignUpOpen) return;
    for (const suggestion of ["0481625739", "04816-25739"]) {
      test(`AutoFill replaces nine digits once and keeps the leading zero in ${suggestion}`, async () => {
        await t.fresh();
        await t.open("account#sign-up");
        await t.type("#signin-email", "stranger@example.com");
        await t.click("[data-signin] button[type=submit]");
        assert.ok(await t.page.until("document.querySelector('#signin-code')"));
        await t.type("#signin-code", "123456789");
        await t.page.js(`(() => {
          const field = document.querySelector('#signin-code');
          field.value = '${suggestion}';
          field.dispatchEvent(new InputEvent('input', { inputType: 'insertReplacementText' }));
        })()`);
        await t.sees(word("err_code_wrong"));
        assert.deepEqual(await t.page.js("window.__sb.calls.filter(c => c[0] === 'verifyOtp').map(c => c[1].token)"), ["0481625739"]);
        assert.equal(await t.page.js("document.querySelector('#signin-code').value"), "0481625739");
      });
    }
  });
}
