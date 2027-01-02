// What guards the pages that keep a session: a content security policy, no
// framing, payment links to Stripe only, and the CAPTCHA answer with the
// emailed code once a site key is set.
//
//   node --test _tests/sale-pages.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// browser cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRO, SESSION, SITE, setup, word } from "./pay-harness.mjs";

const PAGES = ["account.html", "billing/done.html", "buy.html", "withdraw.html"];
const read = (name) => fs.readFileSync(path.join(SITE, name), "utf8");
const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;
// What the site key slot may hold: nothing, or a real site key. A secret key starts with the same 0x and is
// longer, so the length is what keeps one out of this public repository.
const SITE_KEY_SLOT = /^(0x[A-Za-z0-9_-]{18,28})?$/;

/** The page's policy as { directive: [sources] }. */
function policy(name) {
  const found = read(name).match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/);
  assert.ok(found, `${name}: a policy`);
  return Object.fromEntries(found[1].split(";").map((part) => part.trim().split(/\s+/)).map(([key, ...rest]) => [key, rest]));
}

describe("the files", () => {
  test("each page with a session has a policy that lets nothing else in", () => {
    const billing = read("billing.js");
    const supabaseSrc = billing.match(/supabase_js_src: "([^"]*)"/)[1];
    for (const name of PAGES) {
      const csp = policy(name);
      assert.deepEqual(csp["default-src"], ["'none'"], name);
      assert.deepEqual(csp["base-uri"], ["'none'"], name);
      assert.deepEqual(csp["form-action"], ["'none'"], name);
      assert.ok(csp["script-src"].includes(supabaseSrc), `${name}: the pinned supabase-js`);
      assert.doesNotMatch(Object.values(csp).flat().join(" "), /unsafe|\*/, name);
      assert.ok(read(name).indexOf("Content-Security-Policy") < read(name).indexOf("<link"), `${name}: before anything loads`);
    }
  });

  // /account ends its own wait with a script written into the page, which no lost download can take away.
  test("account.html has one script of its own, and its policy names it by hash", () => {
    const own = [...read("account.html").matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    assert.equal(own.length, 1);
    const hash = `'sha256-${crypto.createHash("sha256").update(own[0]).digest("base64")}'`;
    assert.ok(policy("account.html")["script-src"].includes(hash), `script-src names ${hash}`);
  });

  // Each of them draws the analytics question with the style that analytics.js writes into the page.
  test("each page's policy allows exactly the style that analytics.js writes", () => {
    const style = read("analytics.js").split("const STYLE = `")[1].split("`;")[0];
    const hash = `'sha256-${crypto.createHash("sha256").update(style).digest("base64")}'`;
    for (const name of PAGES) assert.deepEqual(policy(name)["style-src"], ["'self'", hash], name);
  });

  // Cloudflare's test keys start with 1x, 2x or 3x and check nobody, so they never belong in the site.
  test("the site key slot is empty or holds a real key, the same one the apps' page has", () => {
    const site = read("billing.js").match(/turnstile_site_key: "([^"]*)"/)[1];
    assert.equal(site, read("captcha.js").match(/var SITE_KEY = "([^"]*)"/)[1]);
    assert.match(site, SITE_KEY_SLOT);
    assert.match(read("billing.js"), /stripe_domain: "stripe\.com",/);
    assert.match(read("billing.js"), /sales_open: true,/);
  });

  // Made-up values with the shape of each kind, so the check is tried while the slot is empty.
  test("the site key slot takes a site key and refuses a secret or a test key", () => {
    const shaped = (length) => "0x4" + "A".repeat(length - 3);
    for (const value of ["", shaped(24), shaped(25)]) assert.match(value, SITE_KEY_SLOT);
    for (const value of [shaped(34), shaped(37), "0x4", "1x00000000000000000000AA"]) assert.doesNotMatch(value, SITE_KEY_SLOT);
  });
});

describe("in a frame", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  for (const name of PAGES) {
    test(`/${name} shows nothing, loads nothing and calls nothing`, async () => {
      await t.fresh({ session: SESSION });
      await t.page.open(`${t.base}/terms`);
      t.srv.log.length = 0;
      await t.page.js(`(() => { const f = document.createElement("iframe"); f.src = "/${name}"; document.body.append(f); })()`);
      const root = "document.querySelector('iframe').contentDocument.documentElement";
      assert.ok(await t.page.until(`${root}?.style.display === "none"`), "hidden");
      await t.page.wait(300);
      assert.equal(t.srv.log.filter((r) => r.path.startsWith("/api/") || r.path === "/sb/supabase.js").length, 0);
    });
  }
});

describe("payment links", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  const BAD = [
    "https://evil.test/c/1",
    "https://stripe.test.evil.test/c/1",
    "https://evilstripe.test/c/1",
    "https://checkout.stripe.test@evil.test/c/1",
    "http://checkout.stripe.test/c/1",
    "javascript:alert(1)",
  ];

  test("an open invoice is offered only when it is Stripe's", async () => {
    for (const url of BAD.concat("https://invoice.stripe.test/i/1")) {
      await t.fresh({ session: SESSION });
      t.srv.state.sub = { ...PRO, status: "past_due", pending_payment_url: url };
      await t.open("account");
      assert.ok(await t.page.until("document.querySelector('[data-plan-box] button')"), url);
      const href = await t.page.js("document.querySelector('[data-cta-id=account-pay_invoice]')?.getAttribute('href') ?? null");
      assert.equal(href, BAD.includes(url) ? null : url, url);
    }
  });

  test("Manage billing does not follow a link to another host", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    await t.open("account");
    assert.ok(await t.page.until("document.querySelector('[data-action=portal]')"));
    await t.page.js(`(() => { const real = window.fetch; window.fetch = (url, o) => String(url).endsWith("/billing/portal")
      ? Promise.resolve(new Response(JSON.stringify({ url: "https://evil.test/p" }), { status: 200 })) : real(url, o); })()`);
    await t.click("[data-action=portal]");
    await t.sees(word("err_fallback"));
    assert.equal(await t.page.js("location.pathname"), "/account");
  });
});

describe("the emailed code with a site key set", { skip }, () => {
  let t;
  before(async () => (t = await setup({ captcha: true })));
  after(async () => t?.close());

  const sent = () => t.page.js("window.__sb.calls.filter((c) => c[0] === 'signInWithOtp').map((c) => c[1].options.captchaToken ?? null)");

  async function ask(email) {
    await t.type("#signin-email", email);
    await t.click("[data-signin] button[type=submit]");
  }

  /** The person's first touch of the email field, which starts the check. */
  async function touch() {
    // headless Chrome has no system focus, and without it focus() fires no event
    await t.page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await t.page.js("document.querySelector('#signin-email').focus()");
    assert.ok(await t.page.until("window.__ts?.rendered.length > 0"), "a widget");
  }

  test("the check starts with the email field, not with the page or the Google button", async () => {
    await t.fresh();
    await t.open("account");
    await t.page.wait(300);
    assert.equal(await t.page.js("window.__ts?.rendered.length ?? 0"), 0, "none on the page as it opens");
    await t.click("[data-action=sign_in_google]");
    assert.ok(await t.page.until("window.__sb && window.__sb.calls.some((c) => c[0] === 'signInWithOAuth')"));
    assert.equal(await t.page.js("window.__ts?.rendered.length ?? 0"), 0, "none for Google");
  });

  test("the newest answer goes with the request, and one that ran out does not", async () => {
    await t.fresh();
    await t.open("account");
    await touch();
    await t.page.wait(200);
    await t.page.js("window.__ts.options[0].callback('captcha-renewed')");
    await ask("limit@example.com");
    await t.sees(word("err_too_many_emails"));
    assert.deepEqual(await sent(), ["captcha-renewed"]);
    // the widget after a refusal is a new one; its answer runs out, and the request waits for the next
    assert.ok(await t.page.until("window.__ts.options.length > 1"), "a new widget");
    await t.page.wait(200);
    await t.page.js("window.__ts.options.at(-1)['expired-callback']()");
    await ask("name@example.com");
    await t.page.wait(300);
    assert.equal((await sent()).length, 1, "nothing sent while there is no answer");
    await t.page.js("window.__ts.options.at(-1).callback('captcha-after')");
    assert.ok(await t.page.until("document.querySelector('#signin-code')"));
    assert.deepEqual((await sent()).at(-1), "captcha-after");
  });

  test("a change of language while the sign-in library loads still sends an answer", async () => {
    await t.fresh();
    t.srv.state.libraryDelay = 1500;
    await t.open("account");
    await touch();
    await ask("name@example.com");
    await t.click("[data-action=language][data-lang=es]");
    assert.ok(await t.page.until("document.documentElement.lang === 'es'"), "the form is drawn again in Spanish");
    assert.equal(await t.page.js("window.__sb?.calls.length ?? 0"), 0, "before the library came");
    assert.ok(await t.page.until("document.querySelector('#signin-code')"));
    const answers = await sent();
    assert.equal(answers.length, 1);
    assert.match(String(answers[0]), /^captcha-answer-\d+$/);
  });

  test("a code asked for without focus on the email field carries an answer", async () => {
    await t.fresh();
    await t.open("account");
    // as a browser's autofill leaves it: filled and sent, never focused
    await t.page.js("document.querySelector('#signin-email').value = 'name@example.com'; document.querySelector('[data-signin] form').requestSubmit()");
    assert.ok(await t.page.until("document.querySelector('#signin-code')"));
    assert.equal(await t.page.js("window.__ts.rendered.length"), 1, "one widget");
    assert.deepEqual(await sent(), ["captcha-answer-1"]);
  });

  for (const page of ["account", "buy", "withdraw"]) {
    for (const failure of ["blocked", "error", "timeout", "host", "render", "silent"]) {
      test(`${page}: send and resend without a token when the widget fails (${failure})`, async () => {
        await t.fresh();
        t.srv.state.blockTurnstile = failure === "blocked";
        await t.open(page);
        if (page === "withdraw") await t.click("[data-withdraw-sign-in-open]");
        await t.page.js(`window.__tsFailure = ${JSON.stringify(failure)}`);
        if (failure === "silent") {
          // Advance only the wait for a missing answer.
          await t.page.js(`{
            const schedule = window.setTimeout;
            window.setTimeout = (fn, ms, ...args) => schedule(fn, ms === 20000 ? 200 : ms, ...args);
          }`);
        }
        await ask("name@example.com");
        assert.ok(await t.page.until("document.querySelector('#signin-code')"), "first send");
        if (page === "account") await t.click("[data-cta-id=account-resend_code]");
        else {
          // The cards return to the filled address to request another code.
          await t.click(`[data-cta-id=${page}-other_email]`);
          assert.equal(await t.page.js("document.querySelector('#signin-email').value"), "name@example.com");
          await t.click("[data-signin] button[type=submit]");
        }
        assert.ok(await t.page.until("window.__sb.calls.filter(c => c[0] === 'signInWithOtp').length === 2"), "resend");
        const requests = await t.page.js("window.__sb.calls.filter(c => c[0] === 'signInWithOtp').map(c => [c[1].email, 'captchaToken' in c[1].options])");
        assert.deepEqual(requests, [["name@example.com", false], ["name@example.com", false]]);
        if (failure === "blocked") assert.equal(t.srv.log.filter(r => r.path === "/ts/api.js").length, 2);
        else {
          assert.equal(await t.page.js("window.__ts.rendered.length"), 2);
          assert.deepEqual(t.page.problems, []);
        }
      });
    }
  }

  test("a refused code request still shows the error when the widget is unavailable", async () => {
    await t.fresh();
    t.srv.state.blockTurnstile = true;
    await t.open("account");
    await ask("limit@example.com");
    await t.sees(word("err_too_many_emails"));
    assert.deepEqual(await sent(), [null]);
  });

  test("each request carries a fresh CAPTCHA answer", async () => {
    await t.fresh();
    await t.open("account");
    await touch();
    await ask("limit@example.com");
    await t.sees(word("err_too_many_emails"));
    await ask("name@example.com");
    assert.ok(await t.page.until("document.querySelector('#signin-code')"));
    const answers = await sent();
    assert.equal(answers.length, 2);
    for (const answer of answers) assert.match(answer, /^captcha-answer-\d+$/);
    assert.notEqual(answers[0], answers[1]);
    assert.deepEqual(t.page.problems, []);
  });
});

describe("the emailed code with no site key", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  test("no widget is loaded, Cloudflare is asked nothing, and no answer is sent", async () => {
    await t.fresh();
    await t.open("account");
    // the first use of the email field is what starts the check when there is a key
    await t.page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await t.page.js("document.querySelector('#signin-email').focus()");
    await t.type("#signin-email", "name@example.com");
    await t.click("[data-signin] button[type=submit]");
    assert.ok(await t.page.until("document.querySelector('#signin-code')"));
    assert.deepEqual(await t.page.js("window.__sb.calls.filter((c) => c[0] === 'signInWithOtp').map((c) => 'captchaToken' in c[1].options)"), [false]);
    assert.equal(await t.page.js("document.querySelector('[data-captcha]') === null"), true);
    assert.deepEqual(t.cloudflare, []);
  });
});

// The pretend server is the page's own host, so this shows the policy lets the page's own parts work: the word
// files, the sign-in library, the analytics question's style and PostHog's script.
describe("under the policy", { skip }, () => {
  let t;
  before(async () => (t = await setup({ banner: true })));
  after(async () => t?.close());

  test("each page works with analytics allowed, and nothing is refused", async () => {
    for (const name of PAGES) {
      const address = name.replace(".html", "");
      await t.fresh({ session: SESSION });
      t.srv.state.sub = address === "buy" ? null : PRO;
      await t.open(address);
      assert.ok(await t.page.until("document.querySelector('[data-analytics-choice=granted]')"), name);
      await t.click("[data-analytics-choice=granted]");
      assert.ok(await t.page.until("window.posthog?.__loaded === true"), `${name}: PostHog started`);
      await t.page.wait(500);
      assert.deepEqual(t.page.problems.filter((p) => /Content Security Policy/i.test(p)), [], name);
    }
  });
});
