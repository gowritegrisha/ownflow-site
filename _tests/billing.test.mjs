// billing.js on /account and /billing/done, and what holds for all four of its
// pages. /buy and /withdraw have their own files.
//
//   node --test _tests/billing.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH overrides the macOS
// default); without Chrome the browser cases are skipped, and a run that skips
// them is not a pass. The pages run against the pretend server of
// pay-harness.mjs; nothing leaves this machine.

import { after, afterEach, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRO, SESSION, SITE, WORDS, setup, swapped, switches, word } from "./pay-harness.mjs";

const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;

// Every page and text file GitHub Pages publishes, as paths from the repo
// root. Folders starting with "_" or "." aren't published, and fonts/ holds
// only the fonts' licenses.
function publishedTextFiles(rel = "") {
  return fs.readdirSync(path.join(SITE, rel), { withFileTypes: true }).flatMap((entry) => {
    if (/^[._]/.test(entry.name) || (!rel && entry.name === "fonts")) return [];
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return publishedTextFiles(name);
    return /\.(html|txt)$/.test(entry.name) ? [name] : [];
  });
}

/** Each line of the published pages and text files that matches `re`, as "file:line: text". */
function publishedLinesMatching(re) {
  return publishedTextFiles().flatMap((file) =>
    fs
      .readFileSync(path.join(SITE, file), "utf8")
      .split("\n")
      .flatMap((line, i) => (re.test(line) ? [`${file}:${i + 1}: ${line.trim().slice(0, 140)}`] : []))
  );
}

// These read files only, so they run without Chrome.
describe("one paid plan, in the files", () => {
  test("no published page or text file sells a trial", () => {
    const files = publishedTextFiles();
    for (const file of ["pricing.html", "download.html", "meetings.html", "llms.txt", "llms-full.txt", "billing/done.html"]) {
      assert.ok(files.includes(file), `${file} is checked`);
    }
    // The no-card Pro trial comes back once the published Mac app can start it.
    assert.deepEqual(publishedLinesMatching(/\btrials?\b|try pro free|meeting hours or 7 days/i), []);
  });

  test("no published page or text file offers Business, €30 or $30", () => {
    // The ticket's second grep, on every published page, so a page that
    // merges later with Business in it fails here. \b leaves the
    // BusinessApplication category in index.html's structured data alone.
    // The one exception is the home page's <meta name="business-profile-verification">, which the ChatGPT business
    // profile check needs; \b matches inside its hyphenated name, so lines holding that meta name are skipped.
    assert.deepEqual(publishedLinesMatching(/^(?!.*name="business-profile-verification").*(\bbusiness\b|€30|\$30)/i), []);
  });

  test("billing.js never calls change_plan and names no other plan", () => {
    const code = fs
      .readFileSync(path.join(SITE, "billing.js"), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert.doesNotMatch(code, /change_plan|€30|\$30/);
    // The one place left: the alias that reads an older ?plan=business, or a
    // subscription still reported as business, as Pro.
    assert.deepEqual(
      code.split("\n").filter((l) => /business/i.test(l)).map((l) => l.trim()),
      ['const PLAN_ALIASES = { business: "pro" };']
    );
  });
});

test("only one standalone code of the expected length is accepted", () => {
  const script = fs.readFileSync(path.join(SITE, "billing.js"), "utf8");
  const source = script.match(/function readCode\(text, length\) \{[\s\S]*?\n    \}/)[0];
  const readCode = vm.runInNewContext(`(${source})`);
  for (const code of ["123456", "1234567890"]) {
    const length = code.length;
    const spaced = code.slice(0, 3) + " " + code.slice(3);
    assert.equal(readCode(`30.12.2026 21:20 ${code}`, length), code);
    assert.equal(readCode(`Order 4821\n${code}`, length), code);
    assert.equal(readCode(`${code}\n${code}`, length), "");
    assert.equal(readCode("30.12.2026 21:20", length), "");
    assert.equal(readCode(`Order 4821\n${code.slice(4)}`, length), "");
    assert.equal(readCode(`Order 4821\n${code}\n${spaced.replace(" ", "\n")}`, length), "");
    for (const separator of ["\n\n", "\r\n\r\n", "-\n", "\u00a0", "\u202f", "\t"]) {
      assert.equal(readCode(code.slice(0, 5) + separator + code.slice(5), length), code);
    }
    const localized = (zero) => code.replace(/\d/g, (digit) => String.fromCharCode(zero.charCodeAt(0) + Number(digit)));
    for (const text of [
      code, spaced, spaced.replace(" ", "-"), spaced.replace(" ", "\n"),
      `\n${code}\n`, `Your code is ${code}, it works for 10 minutes`, localized("٠"), localized("۰"), localized("０"),
    ]) assert.equal(readCode(text, length), code, text);
    assert.equal(readCode("0" + code.slice(1), length), "0" + code.slice(1));
    assert.equal(readCode(code + "１", length), "");
  }
  for (const [text, expected] of [
    ["123456", "123456"],
    ["123-456", "123456"],
    [" 123 456 ", "123456"],
    ["\n123.456\r\n", ""],
    ["Your code is 123456, it works for 10 minutes", "123456"],
    ["012345 or 654321", ""],
    ["1234567 then 000001", "000001"],
    ["12\n34 / 56", ""],
    ["1234567", ""],
    ["1-234-567", ""],
    ["123456 7", ""],
    ["12345", ""],
    ["no code", ""],
  ]) assert.equal(readCode(text, 6), expected, text);
  for (const text of ["Order 123 4567890123", "Order 12-1234567890", "1.234 567 890 1234", "+49.30 1234567890"]) {
    assert.equal(readCode(text, 10), "", text);
  }
  assert.equal(readCode("123456", 10), "");
  assert.equal(readCode("01234.56789, valid for 10 minutes", 10), "");
});

describe("words and publishing", () => {
  const code = fs.readFileSync(path.join(SITE, "billing.js"), "utf8");
  const pages = ["account.html", "billing/done.html", "buy.html", "withdraw.html"];

  test("both word files hold the same keys, and every key a page asks for", () => {
    assert.deepEqual(Object.keys(WORDS.es), Object.keys(WORDS.en));
    const asked = [
      ...[...code.matchAll(/\b(?:t|sayKey|fail|add)\(\s*"([a-z0-9_]+)"/g)].map((m) => m[1]),
      ...pages.flatMap((file) =>
        [...fs.readFileSync(path.join(SITE, file), "utf8").matchAll(/data-(?:title-)?word="([a-z0-9_]+)"/g)].map((m) => m[1])
      ),
    ];
    assert.ok(asked.length > 100, `${asked.length} found`);
    for (const key of asked) assert.ok(key in WORDS.en, key);
  });

  test("a word nobody accepted yet is marked with its own key; the labels the law fixes are real", () => {
    for (const lang of ["en", "es"]) {
      for (const [key, value] of Object.entries(WORDS[lang])) {
        if (value.includes("[[")) assert.ok(value.startsWith(`[[words: ${key}]]`), `${lang} ${key}: ${value}`);
      }
    }
    assert.equal(WORDS.en.continue_to_payment, "Continue to payment");
    assert.equal(WORDS.en.withdraw_here, "Withdraw from contract here");
    assert.equal(WORDS.en.withdraw_confirm, "Confirm withdrawal");
    assert.equal(WORDS.es.withdraw_here, "Desistir del contrato aquí");
    assert.equal(WORDS.es.withdraw_confirm, "Confirmar desistimiento");
  });

  test("the text written in the HTML is the English word file's", () => {
    let checked = 0;
    for (const file of pages) {
      const html = fs.readFileSync(path.join(SITE, file), "utf8");
      for (const [, , key, inner] of html.matchAll(/<(\w+)\b[^>]*\bdata-word="([a-z0-9_]+)"[^>]*>([\s\S]*?)<\/\1>/g)) {
        const text = inner.replace(/<[^>]*>/g, "").trim();
        if (!text) continue;
        checked += 1;
        assert.equal(text, WORDS.en[key], `${file} ${key}`);
      }
    }
    assert.ok(checked > 20, `${checked} checked`);
  });

  test("publish-ready fails while a mark is left", () => {
    // A copy of the site with a mark put into the two sale pages, so that this
    // holds after the seller's details are typed in too.
    const copy = fs.mkdtempSync(path.join(os.tmpdir(), "ownflow-site-marks-"));
    try {
      fs.cpSync(SITE, copy, { recursive: true, filter: (src) => src === SITE || !/^(\.|node_modules$)/.test(path.basename(src)) });
      for (const file of ["buy.html", "terms.html"]) fs.appendFileSync(path.join(copy, file), "<p>[[seller: name]]</p>\n");
      const run = spawnSync(process.execPath, [path.join(copy, "_tests/publish-ready.mjs")], { encoding: "utf8" });
      assert.equal(run.status, 1);
      for (const part of ["buy.html", "terms.html", "[[seller: name]]"]) assert.ok(run.stderr.includes(part), part);
    } finally {
      fs.rmSync(copy, { recursive: true, force: true });
    }
  });

  test("publish-ready on the site as it is names every page that still holds a mark", () => {
    const marked = publishedTextFiles().filter((file) => fs.readFileSync(path.join(SITE, file), "utf8").includes("[["));
    for (const [lang, words] of Object.entries(WORDS)) {
      if (JSON.stringify(words).includes("[[")) marked.push(`billing/words.${lang}.json`);
    }
    const run = spawnSync(process.execPath, [path.join(SITE, "_tests/publish-ready.mjs")], { encoding: "utf8" });
    assert.equal(run.status, marked.length ? 1 : 0, run.stderr);
    for (const file of marked) assert.ok(run.stderr.includes(`${file}:`), file);
  });

  test("the sales switch is on in the repository", () => {
    assert.match(code, /sales_open: true,/);
    assert.doesNotMatch(code, /sales_open: false/);
  });

  test("the tests' copy of the site takes the two switches either way", () => {
    for (const was of [false, true]) {
      const file = `sales_open: ${was},\n    max_open: ${was},`;
      assert.equal(swapped(file, switches(!was, !was)), `sales_open: ${!was},\n    max_open: ${!was},`);
    }
  });

  test("no price is written in the site's scripts or these pages", () => {
    // The one price written: the list price /buy shows a signed-out visitor, who has no status to read it from.
    // buy.test.mjs holds it to the pricing page's.
    const listPrice = /<span data-buy-list-price [^>]*>€\d+<\/span>/g;
    assert.equal((fs.readFileSync(path.join(SITE, "buy.html"), "utf8").match(listPrice) || []).length, 1);
    for (const file of ["billing.js", ...pages, "billing/words.en.json", "billing/words.es.json"]) {
      assert.doesNotMatch(fs.readFileSync(path.join(SITE, file), "utf8").replace(listPrice, ""), /[€$]\s?\d/, file);
    }
  });
});

describe("with sales closed (the site as it is)", { skip }, () => {
  let t;
  before(async () => (t = await setup({ salesOpen: false })));
  after(async () => t?.close());

  test("account: Free and Pro both say so, and nothing leads to a payment", async () => {
    await t.fresh({ session: SESSION });
    await t.open("account");
    await t.sees(word("payments_closed"));
    assert.equal(await t.visible("[data-cta-id=account-get_pro]"), false);
    assert.equal(await t.page.js("document.querySelectorAll('a[href*=\"buy\"]').length"), 0);
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    await t.open("account");
    await t.sees(word("payments_closed"));
    assert.deepEqual(t.calls("/billing/checkout"), []);
    assert.deepEqual(t.page.problems, []);
  });

  const INVOICE = "https://invoice.stripe.test/i/1";
  const NO_LINK = `document.querySelectorAll('a[href="${INVOICE}"]').length`;

  test("account: an open invoice has no link to pay it", async () => {
    for (const status of ["incomplete", "past_due"]) {
      await t.fresh({ session: SESSION });
      t.srv.state.sub = { ...PRO, status, pending_payment_url: INVOICE };
      await t.open("account");
      await t.sees(word("payments_closed"));
      assert.equal(await t.page.js(NO_LINK), 0, status);
      assert.ok(!(await t.text("main")).includes(word("account_open_invoice")), status);
    }
  });

  test("done: an unconfirmed payment gets no link, and the page says payments aren't open", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = { ...PRO, status: "incomplete", pending_payment_url: INVOICE };
    await t.open("billing/done");
    await t.sees(word("still_checking"));
    await t.sees(word("payments_closed"));
    assert.equal(await t.page.js(NO_LINK), 0);
    assert.ok(!(await t.text("main")).includes(word("done_confirm_link")));
  });
});

describe("account and done", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  async function account({ sub = null, extra = {}, ...options } = {}) {
    await t.fresh({ session: SESSION, ...options });
    t.srv.state.sub = sub;
    t.srv.state.extra = extra;
    await t.open("account");
    assert.ok(await t.page.until("document.querySelector('[data-plan-box] .plan-name')"), await t.text("main"));
  }

  test("signed out: Google or email, back to /account, and no billing call", async () => {
    await t.fresh();
    await t.open("account");
    await t.sees(word("welcome_lead"));
    assert.equal(await t.visible("#signin-email"), true);
    // Google's G as Google draws it now, from the site: the policy takes no picture from anywhere else.
    const mark = "[data-action=sign_in_google] img";
    assert.ok(await t.page.until(`document.querySelector('${mark}')?.naturalWidth === 80`), "Google's mark");
    assert.match(await t.page.js(`document.querySelector('${mark}').getAttribute("src")`), /^assets\/pages\/google-g\.png$/);
    assert.equal(await t.visible(mark), true);
    assert.equal(await t.text("[data-action=sign_in_google]"), word("continue_google"));
    await t.click("[data-action=sign_in_google]");
    assert.ok(await t.page.until("window.__sb && window.__sb.calls.some((c) => c[0] === 'signInWithOAuth')"));
    assert.equal(await t.page.js("window.__sb.calls.find((c) => c[0] === 'signInWithOAuth')[1].options.redirectTo"), `${t.base}/account`);
    assert.deepEqual(t.calls(), []);
  });

  test("the word files carry account.html's script number, so a cached one can't meet a newer script", async () => {
    const [, number] = fs.readFileSync(path.join(SITE, "account.html"), "utf8").match(/"billing\.js\?v=(\d+)"/);
    for (const [language, file] of [["en-GB", "words.en.json"], ["es-ES", "words.es.json"]]) {
      for (const page of ["account", "buy", "withdraw", "billing/done"]) {
        await t.fresh({ language });
        await t.open(page);
        const asked = await t.page.js(`performance.getEntriesByType("resource").map((e) => e.name).filter((n) => n.includes("/billing/words."))`);
        assert.deepEqual(asked, [`${t.base}/billing/${file}?v=${number}`], `${page}, ${language}`);
      }
    }
  });

  test("Google's G has no box of its own behind it, on the black button of /buy and /withdraw", async () => {
    const mark = "[data-action=sign_in_google] img";
    for (const page of ["buy", "withdraw"]) {
      await t.fresh();
      await t.open(page);
      // /withdraw keeps its sign-in closed until asked.
      if (page === "withdraw") await t.click("[data-withdraw-sign-in-open]");
      assert.ok(await t.page.until(`document.querySelector('${mark}')?.naturalWidth === 80`), page);
      assert.equal(await t.visible(mark), true, page);
      // The four corners are outside the G, so the button's colour has to show through there.
      const corners = await t.page.js(`(() => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 80;
        const draw = canvas.getContext("2d");
        draw.drawImage(document.querySelector('${mark}'), 0, 0);
        return [[0, 0], [79, 0], [0, 79], [79, 79]].map(([x, y]) => draw.getImageData(x, y, 1, 1).data[3]);
      })()`);
      assert.deepEqual(corners, [0, 0, 0, 0], page);
    }
  });

  test("Free: what Pro adds, the way to buy it, and the withdrawal button", async () => {
    await account();
    await t.sees(word("pro_includes"));
    assert.equal(await t.page.js("document.querySelector('[data-cta-id=account-get_pro]').getAttribute('href')"), "buy");
    assert.equal(await t.text("[data-cta-id=account-withdraw]"), "Withdraw from contract here");
  });

  test("Pro shows the price the server reports, Manage billing and Link's line", async () => {
    await account({ sub: PRO, extra: { price: { amount: 1800, currency: "eur" } } });
    await t.sees("€18 a month. Renews on 14 Jan 2027.");
    await t.sees(word("account_link_line"));
    await account({ sub: { ...PRO, currency: "usd" }, extra: { price: { amount: 1500, currency: "usd" } } });
    await t.sees("US$15 a month.");
    await account({ sub: PRO });
    assert.doesNotMatch(await t.text("[data-plan-box]"), /a month\./);
  });

  test("cancel through the portal, then the account says when Pro ends", async () => {
    await account({ sub: PRO });
    await t.click("[data-action=portal]");
    assert.ok(await t.page.until("location.host === 'billing.stripe.test'", 5000));
    assert.equal(t.calls("/billing/portal").length, 1);
    const cancelled = { ...PRO, cancel_at_period_end: true };
    await account({ sub: cancelled });
    await t.sees(word("account_cancelled", { plan: "Pro", date: "14 Jan 2027" }));
  });

  test("portal before any purchase says there is no billing yet", async () => {
    await account();
    t.srv.state.fail["POST /billing/portal"] = { status: 409, code: "subscription_missing" };
    await t.click("[data-action=portal]");
    await t.sees(word("err_subscription_missing"));
  });

  test("the withdrawal row: possible until a date, asked for, sent back", async () => {
    await account({ sub: PRO, extra: { refund_until: "2099-01-14" }, timezone: "America/Los_Angeles" });
    await t.sees(word("account_withdrawal_until", { date: "14 Jan 2099" }), "[data-withdrawal-row]");
    assert.equal(await t.visible("[data-cta-id=account-withdraw]"), true);
    await account({ extra: { withdrawal: { state: "requested", received_at: "2027-01-02T09:30:00.000Z", refund_by: "2027-01-16" } } });
    await t.sees(word("account_withdrawal_requested", { date: "2 Jan 2027" }), "[data-withdrawal-row]");
    await t.sees(word("account_withdrawal_refund_by", { date: "16 Jan 2027" }), "[data-withdrawal-row]");
    assert.equal(await t.visible("[data-cta-id=account-withdraw]"), false);
    await account({ extra: { withdrawal: { state: "returned" } } });
    await t.sees(word("account_withdrawal_returned"), "[data-withdrawal-row]");
  });

  test("a withdrawal already asked for or sent back wins over the last day", async () => {
    await account({ sub: PRO, extra: { refund_until: "2099-01-14", withdrawal: { state: "requested", received_at: "2027-01-02T09:30:00.000Z" } } });
    await t.sees(word("account_withdrawal_requested", { date: "2 Jan 2027" }), "[data-withdrawal-row]");
    assert.equal(await t.visible("[data-cta-id=account-withdraw]"), false);
    assert.ok(!(await t.text("[data-withdrawal-row]")).includes(word("account_withdrawal_until", { date: "14 Jan 2099" })));
    await account({ sub: PRO, extra: { refund_until: "2099-01-14", withdrawal: { state: "returned" } } });
    await t.sees(word("account_withdrawal_returned"), "[data-withdrawal-row]");
    assert.equal(await t.visible("[data-cta-id=account-withdraw]"), false);
  });

  const ASKED = { state: "requested", received_at: "2027-01-02T09:30:00.000Z" };
  const ROW = "[data-withdrawal-row]";

  test("a refund day that has passed with no refund is said to be overdue, not promised", async () => {
    for (const [language, lang, first] of [["en-GB", "en", "your first payment back"], ["es-ES", "es", "la devolución de tu primer pago"]]) {
      const date = new Intl.DateTimeFormat(language, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date("2027-01-16"));
      const sum = new Intl.NumberFormat(language, { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(18);
      for (const [amount, said] of [[{ amount: 1800, currency: "eur" }, sum], [undefined, first]]) {
        await t.fresh({ session: SESSION, language });
        await t.clock("2027-01-17T12:00:00.000Z");
        t.srv.state.extra = { withdrawal: { ...ASKED, refund_by: "2027-01-16", amount } };
        await t.open("account");
        await t.sees(word("withdraw_stuck_refund", { amount: said, date }, lang), ROW);
        const row = await t.text(ROW);
        assert.ok(row.includes(word("account_withdrawal_requested", { date: new Intl.DateTimeFormat(language, { day: "numeric", month: "short", year: "numeric" }).format(new Date(ASKED.received_at)) }, lang)), row);
        assert.ok(!row.includes(word("account_withdrawal_refund_by", { date }, lang)), row);
      }
    }
  });

  test("the refund day lasts to its end in Madrid, and an older server's answer still reads", async () => {
    for (const [now, withdrawal, key] of [
      ["2027-01-16T22:30:00.000Z", { ...ASKED, refund_by: "2027-01-16" }, "account_withdrawal_refund_by"],
      ["2027-01-16T23:30:00.000Z", { ...ASKED, refund_by: "2027-01-16" }, "withdraw_stuck_refund"],
      // An older server leaves a passed day out, and never sends a sum.
      ["2027-01-17T12:00:00.000Z", ASKED, null],
    ]) {
      await t.fresh({ session: SESSION });
      await t.clock(now);
      t.srv.state.extra = { withdrawal };
      await t.open("account");
      await t.sees(word("account_withdrawal_requested", { date: "2 Jan 2027" }), ROW);
      const row = await t.text(ROW);
      const drawn = ["account_withdrawal_refund_by", "withdraw_stuck_refund"].filter((k) =>
        row.includes(word(k, { amount: "your first payment back", date: "16 Jan 2027" }))
      );
      assert.deepEqual(drawn, key ? [key] : [], `${now}: ${row}`);
    }
  });

  test("the withdrawal row names the last day until it has passed in Madrid", async () => {
    // 15 January, 00:30 in Madrid; UTC and Los Angeles still read the 14th.
    for (const [refund_until, shown] of [
      ["2027-01-14", null],
      ["2027-01-14T23:00:00.000Z", null],
      ["2027-01-15", "15 Jan 2027"],
      ["2027-01-15T12:00:00.000Z", "15 Jan 2027"],
    ]) {
      await t.fresh({ session: SESSION, timezone: "America/Los_Angeles" });
      await t.clock("2027-01-14T23:30:00.000Z");
      t.srv.state.sub = PRO;
      t.srv.state.extra = { refund_until };
      await t.open("account");
      await t.sees("Renews on 14 Jan 2027.");
      assert.equal(await t.visible("[data-cta-id=account-withdraw]"), true, refund_until);
      const row = await t.text("[data-withdrawal-row]");
      if (shown) assert.ok(row.includes(word("account_withdrawal_until", { date: shown })), row);
      else assert.equal(row.trim(), word("withdraw_here"), "the button alone");
    }
  });

  test("an older Business subscription reads as Pro; a failed payment and an unconfirmed one say so", async () => {
    await account({ sub: { ...PRO, plan_id: "business", status: "past_due" } });
    assert.equal(await t.text(".plan-name"), "Pro");
    await t.sees(word("account_payment_failed"));
    assert.doesNotMatch(await t.text("main"), /business/i);
    await account({ sub: { ...PRO, status: "incomplete", pending_payment_url: "https://invoice.stripe.test/i/1" } });
    await t.sees(word("still_checking"));
    assert.equal(await t.visible("[data-cta-id=account-pay_invoice]"), true);
  });

  test("an expired sign-in offers sign-in again; a server not reached says so", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.fail["GET /billing/status"] = { status: 401, code: "unauthorized" };
    await t.open("account");
    await t.sees(word("err_unauthorized"));
    assert.equal(await t.visible("#signin-email"), true);
    await t.fresh({ session: SESSION });
    t.srv.state.fail["GET /billing/status"] = "down";
    await t.open("account");
    await t.sees(word("account_load_failed"));
    await t.sees(word("err_network"));
  });

  test("done: the session id leaves the address; confirming, then Pro is on and checkout_done once", async () => {
    await t.fresh({ session: SESSION });
    await t.open("billing/done?session_id=cs_test_1");
    assert.equal(await t.page.js("location.search"), "");
    await t.sees("We're waiting for Stripe to confirm.");
    t.srv.state.extra = { price: { amount: 1800, currency: "eur" } };
    t.srv.state.sub = PRO;
    assert.ok(await t.page.until("document.querySelector('[data-done-title]').textContent === 'Pro is on'", 8000));
    assert.equal(await t.text("[data-done-email]"), "name@example.com");
    await t.page.reload();
    await t.sees("Pro is on");
    assert.deepEqual(t.events(), [["checkout_done", { plan_id: "pro", currency: "eur", status: "active" }]]);
  });

  // The purchase email goes out only with the sale switch, the seller's settings, the
  // Resend key and a paid first invoice, and /billing/status says none of that.
  test("done: an active plan makes no claim of an email or of money received, in both languages", async () => {
    for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
      await t.fresh({ session: SESSION, language });
      t.srv.state.sub = PRO;
      await t.open("billing/done");
      await t.sees(word("done_on", { plan: "Pro" }, lang));
      assert.equal(await t.page.js("document.querySelector('[data-done-detail]').textContent"), "", lang);
      assert.doesNotMatch(await t.text("main"), /emailed|Link sends|por correo los datos|Link te envía|Payment received|Pago recibido/, lang);
    }
  });

  test("done: after a minute without an answer it says not to pay again", async () => {
    await t.fresh({ session: SESSION });
    const added = await t.page.send("Page.addScriptToEvaluateOnNewDocument", {
      source: "const real = Date.now.bind(Date); let calls = 0; Date.now = () => real() + (calls++ > 0 ? 61000 : 0);",
    });
    await t.open("billing/done");
    await t.sees(word("still_checking"));
    await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: added.identifier });
  });

  test("done: a bank that asks to confirm gets the link; signed out leads to the account page", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = { ...PRO, status: "incomplete", pending_payment_url: "https://invoice.stripe.test/i/1" };
    await t.open("billing/done");
    await t.sees("Confirm your payment");
    assert.equal(await t.visible("[data-cta-id=billing_done-confirm_payment]"), true);
    await t.fresh();
    await t.open("billing/done");
    await t.sees(word("done_sign_in"));
    assert.deepEqual(t.calls(), []);
  });

  // "Open Ownflow" on /billing/done waits for the first answer of /billing/status (billing/hold.js).
  const appShown = "getComputedStyle(document.querySelector('[data-cta-id=billing_done-open_app]')).visibility === 'visible'";

  test("done: /billing/status is asked, and Open Ownflow is not there before its first answer", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    t.srv.state.delay = 2000;
    await t.open("billing/done");
    for (let i = 0; i < 40 && !t.calls("/billing/status").length; i += 1) await new Promise((r) => setTimeout(r, 50));
    const asked = t.calls("/billing/status");
    assert.deepEqual(asked.map((c) => [c.method, c.auth, c.plans]), [["GET", "Bearer stub-token", "max"]]);
    assert.equal(await t.page.js(appShown), false, "held while the answer is on its way");
    assert.ok(await t.page.until(appShown, 8000), "shown after the answer");
    assert.equal(await t.text("[data-done-title]"), "Pro is on");
  });

  test("done: Open Ownflow comes after any answer, an error, no sign-in, or a few seconds with none", async () => {
    // an answer without a plan yet, a refusal and a lost connection
    for (const fail of [null, { status: 500, code: "server_error" }, "down"]) {
      await t.fresh({ session: SESSION });
      if (fail) t.srv.state.fail["GET /billing/status"] = fail;
      await t.open("billing/done");
      // sooner than hold.js would let go by itself
      assert.ok(await t.page.until(appShown, 3000), JSON.stringify(fail));
    }
    await t.fresh();
    await t.open("billing/done");
    assert.ok(await t.page.until(appShown, 3000), "not signed in");
    await t.fresh({ session: SESSION });
    t.srv.state.delay = 12000;
    await t.open("billing/done");
    assert.equal(await t.page.js(appShown), false);
    assert.ok(await t.page.until(appShown, 8000), "no answer");
    assert.equal(await t.text("[data-done-title]"), "Confirming your payment", "the answer is still not there");
  });

  test("done: the few seconds start when the status request leaves, not with the page", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.libraryDelay = 6000;
    t.srv.state.delay = 12000;
    // Not t.open: it waits for the page's load, which waits for the library.
    await t.page.send("Page.navigate", { url: `${t.base}/billing/done` });
    await t.page.wait(5500);
    assert.deepEqual(t.calls("/billing/status"), [], "not asked yet");
    assert.equal(await t.page.js(appShown), false, "held while nothing is asked");
    for (let i = 0; i < 80 && !t.calls("/billing/status").length; i += 1) await t.page.wait(50);
    assert.equal(t.calls("/billing/status").length, 1);
    await t.page.wait(3000);
    assert.equal(await t.page.js(appShown), false, "held for the answer");
    assert.ok(await t.page.until(appShown, 5000), "no answer");
  });

  test("done: without billing.js the link comes back by itself, and without JavaScript it is never held", async () => {
    await t.fresh({ session: SESSION });
    await t.page.send("Network.enable");
    await t.page.send("Network.setBlockedURLs", { urls: ["*/billing.js"] });
    try {
      await t.page.open(`${t.base}/billing/done`);
      assert.equal(await t.page.js(appShown), false, "held before billing.js");
      assert.ok(await t.page.until(appShown, 25000));
    } finally {
      await t.page.send("Network.setBlockedURLs", { urls: [] });
    }
    await t.page.send("Emulation.setScriptExecutionDisabled", { value: true });
    try {
      await t.page.open(`${t.base}/billing/done`);
      assert.equal(await t.page.js("document.documentElement.hasAttribute('data-app-held')"), false);
      assert.equal(await t.page.js(appShown), true);
    } finally {
      await t.page.send("Emulation.setScriptExecutionDisabled", { value: false });
    }
  });

  test("Spanish with lang set, and phone and desktop width, on both pages", async () => {
    for (const width of [360, 390, 1440]) {
      for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
        await account({ sub: PRO, width, language });
        assert.equal(await t.page.js("document.documentElement.lang"), lang);
        await t.sees(word("account_link_line", {}, lang));
        await t.fits(`account ${lang} ${width}`);
        await t.open("billing/done");
        await t.fits(`done ${lang} ${width}`);
      }
    }
    assert.deepEqual(t.page.problems, []);
  });

  test("the language buttons and Sign out are at least 44 px high, on both pages", async () => {
    await account({ sub: PRO, width: 390 });
    for (const [page, out] of [["account", "log_out"], ["billing/done", "sign_out"]]) {
      await t.open(page);
      await t.sees(word(out), "body");
      // /account keeps the languages in a menu in its header
      await t.page.js("document.querySelector('.lang-menu')?.setAttribute('open', '')");
      const low = await t.page.js("[...document.querySelectorAll('[data-lang], [data-action=sign_out]')].filter((n) => n.checkVisibility()).map((n) => n.getBoundingClientRect().height).filter((h) => h < 43.5)");
      assert.deepEqual(low, [], page);
    }
  });

  test("keyboard only: the language menu and Manage billing", async () => {
    await account({ sub: PRO });
    await t.tabTo(".lang-menu summary");
    await t.key("Enter");
    await t.tabTo("[data-lang=es]");
    await t.key("Enter");
    await t.sees(word("account_link_line", {}, "es"));
    assert.equal(await t.page.js("document.querySelector('.lang-menu').open"), false, "the menu closed");
    await t.tabTo("[data-action=portal]");
    await t.key("Enter");
    assert.ok(await t.page.until("location.host === 'billing.stripe.test'", 5000));
  });
});

// The drawn screens of /account: the two signed-out views, the code, what /auth/admit answers and the Mac link.
describe("/account as drawn", { skip }, () => {
  let t;
  let agent;
  before(async () => {
    t = await setup();
    agent = await t.page.js("navigator.userAgent");
    // With its cache on, Chrome makes a request wait for one to the same address that the server still holds, so a
    // library held back in one test would hold it back in the next.
    await t.page.send("Network.enable");
    await t.page.send("Network.setCacheDisabled", { cacheDisabled: true });
  });
  after(async () => t?.close());

  // The address and Copy Mac link go to a phone or tablet. A narrow window on a computer is still a computer.
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
  const onIPhone = () => t.page.send("Emulation.setUserAgentOverride", { userAgent: IPHONE });
  afterEach(() => t.page.send("Emulation.setUserAgentOverride", { userAgent: agent }));

  const CODE = "1234567890";
  const GOOGLE = { ...SESSION, user: { ...SESSION.user, app_metadata: { provider: "google", providers: ["google"] } } };
  const h1 = () => t.text("h1");
  const way = () => t.text(".site-header .way");
  const sb = (name) => t.page.js(`window.__sb.calls.filter((c) => c[0] === ${JSON.stringify(name)}).length`);
  const codeShown = () => t.page.until("document.querySelector('#signin-code')");

  async function signedOut(address = "account", options = {}) {
    await t.fresh({ width: 390, ...options });
    await t.open(address);
  }

  async function signedIn({ session = GOOGLE, admit = null, sub = null, extra = {}, ...options } = {}) {
    await t.fresh({ width: 390, session, ...options });
    Object.assign(t.srv.state, { sub, extra });
    if (admit) t.srv.state.fail["POST /auth/admit"] = admit;
    await t.open("account");
    assert.ok(await t.page.until("document.querySelector('[data-account-body]').checkVisibility()"), await t.text("main"));
  }

  async function codeStep() {
    await signedOut();
    await t.type("#signin-email", "name@example.com");
    await t.click("[data-signin] button[type=submit]");
    assert.ok(await codeShown(), await t.text("main"));
    await t.page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await t.page.js("document.querySelector('#signin-code').focus()");
  }

  /** As a paste or an AutoFill suggestion arrives: everything at once. */
  const insert = (text) => t.page.send("Input.insertText", { text });

  test("Welcome back at /account, Create an account at /account#sign-up, and the link between them", async () => {
    for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
      await signedOut("account", { language });
      assert.equal(await h1(), word("welcome_title", {}, lang));
      // The header has the language only; the way to the other screen is one line under the form.
      assert.equal(await way(), "");
      assert.equal(await t.text("[data-signin] .switch"), `${word("new_here", {}, lang)} ${word("sign_up_action", {}, lang)}`);
      assert.equal(await t.visible("#signin-email"), true);
      await nothingForTheMac();
      await t.click("[data-way=sign_up]");
      assert.ok(await t.page.until(`document.querySelector('h1').textContent === ${JSON.stringify(word("sign_up_title", {}, lang))}`));
      assert.equal(await t.page.js("location.hash"), "#sign-up");
      assert.equal(await t.text("[data-signin] .switch"), `${word("have_account", {}, lang)} ${word("log_in_action", {}, lang)}`);
      // A new person has Google only, and help for somebody without it.
      assert.equal(await t.visible("#signin-email"), false);
      assert.equal(await t.text("[data-signin] .lead"), word("sign_up_lead", {}, lang));
      assert.equal(await t.text("[data-action=sign_in_google]"), word("continue_google", {}, lang));
      assert.equal(await t.text("[data-signin] .help summary"), word("no_google", {}, lang));
      await nothingForTheMac();
      await t.click("[data-way=log_in]");
      assert.ok(await t.page.until(`document.body.hasAttribute('data-billing-ready') && location.hash === '' && document.querySelector('h1')?.textContent === ${JSON.stringify(word("welcome_title", {}, lang))}`));
    }
    assert.deepEqual(t.calls(), []);
  });

  // A value the browser can't read drops the whole declaration, and the page falls back to one flat colour.
  test("the sky is drawn, on a phone and on a computer", async () => {
    for (const width of [390, 1440]) {
      await signedOut("account", { width });
      assert.match(await t.page.js("getComputedStyle(document.body).backgroundImage"), /^radial-gradient\(.*linear-gradient\(/, `${width}`);
    }
  });

  /** Signed out, the page offers no Mac file and names no Mac. */
  async function nothingForTheMac() {
    assert.equal(await t.visible("[data-mac], [data-cta-id=account-download], [data-cta-id=account-copy_mac_link]"), false);
    assert.equal(await t.visible("main a[href='download']"), false);
    assert.doesNotMatch(await t.text("main"), /ownflow\.ai\/download/);
  }

  test("No Google account? tells how to use the Mac without one, and stays open in the other language", async () => {
    await signedOut("account#sign-up");
    assert.equal(await t.visible("[data-signin] .help p"), false, "closed");
    await t.click("[data-signin] .help summary");
    await t.sees(word("no_google_help"));
    assert.equal(await t.text("[data-signin] .help a"), "ownflow.ai/download");
    assert.equal(await t.page.js("document.querySelector('[data-signin] .help a').getAttribute('href')"), "download");
    await t.click('[data-lang="es"]');
    await t.sees(word("no_google_help", {}, "es"));
    assert.equal(await t.page.js("document.querySelector('[data-signin] .help').open"), true);
    // "Welcome back" offers an emailed code instead, and no such help.
    await signedOut();
    assert.equal(await t.page.js("document.querySelector('.help')"), null);
  });

  test("Your account: a Mac gets the download at any width, a phone or tablet the address and Copy Mac link", async () => {
    const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
    const DEVICES = [
      IPHONE,
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
    ];
    try {
      // Width changes the layout, never the way to install.
      await t.page.send("Emulation.setUserAgentOverride", { userAgent: MAC });
      for (const width of [1440, 600, 390, 320]) {
        await signedIn({ width });
        assert.equal(await t.visible("[data-cta-id=account-download]"), true, `Mac ${width}`);
        assert.equal(await t.visible(".mac-route"), false, `Mac ${width}`);
        assert.equal(await t.page.js("document.querySelector('[data-cta-id=account-download]').getAttribute('href')"), "download");
        assert.equal(await t.text("[data-mac-in-app]"), word("mac_in_app_google"));
      }
      // Upright and sideways.
      for (const userAgent of DEVICES) {
        await t.page.send("Emulation.setUserAgentOverride", { userAgent });
        for (const size of [{ width: 390 }, { width: 844, height: 390 }]) {
          await signedIn(size);
          assert.equal(await t.visible("[data-cta-id=account-download]"), false, `${size.width}: ${userAgent}`);
          assert.deepEqual((await t.text(".mac-route")).split("\n").filter(Boolean), [word("mac_open"), "ownflow.ai/download", word("mac_sign_in_google"), word("copy_mac_link")], `${size.width}: ${userAgent}`);
        }
      }
      // An iPad calls itself a Mac and has a touch screen.
      await t.page.send("Emulation.setUserAgentOverride", { userAgent: agent });
      const { identifier } = await t.page.send("Page.addScriptToEvaluateOnNewDocument", { source: 'Object.defineProperty(Navigator.prototype, "userAgent", { get: () => "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.0 Safari/605.1.15" }); Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5 });' });
      try {
        await signedIn({ width: 1024 });
        assert.equal(await t.visible("[data-cta-id=account-download]"), false, "iPad");
        assert.equal(await t.visible("[data-cta-id=account-copy_mac_link]"), true, "iPad");
      } finally {
        await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      }
    } finally {
      await t.page.send("Emulation.setUserAgentOverride", { userAgent: agent });
    }
  });

  test("a Google sign-in that fails on Create an account comes back to it", async () => {
    await signedOut("account#sign-up");
    await t.click("[data-action=sign_in_google]");
    assert.ok(await t.page.until("window.__sb && window.__sb.calls.some((c) => c[0] === 'signInWithOAuth')"));
    await t.open("account?error=access_denied");
    assert.equal(await h1(), word("sign_up_title"));
    await t.sees(word("err_sign_in_failed"));
    // Once: the next failure, started elsewhere, lands on Welcome back.
    await t.open("account?error=access_denied");
    assert.equal(await h1(), word("welcome_title"));
  });

  test("the code: the address stays through Change email, and a new code says so", async () => {
    await codeStep();
    assert.equal(await h1(), word("code_title"));
    assert.equal(await t.text("[data-signin] .lead"), `${word("code_sentence", { address: "" }).replace(/\.$/, "").trim()}\nname@example.com.`);
    assert.equal(await way(), "");
    await t.click("[data-cta-id=account-other_email]");
    assert.equal(await t.page.js("document.querySelector('#signin-email').value"), "name@example.com");
    await t.click("[data-signin] button[type=submit]");
    assert.ok(await codeShown());
    await t.click("[data-cta-id=account-resend_code]");
    await t.sees(word("sign_in_code_sent", { email: "name@example.com" }));
    assert.equal(await sb("signInWithOtp"), 3);
    await t.click("[data-cta-id=account-other_email]");
    assert.equal(await h1(), word("welcome_title"));
    assert.equal(await t.page.js("document.querySelector('#signin-email').value"), "name@example.com");
  });

  test("a code typed waits for Continue, and six of its ten digits send nothing", async () => {
    await codeStep();
    for (const digit of CODE.slice(0, 6)) await insert(digit);
    assert.equal(await sb("verifyOtp"), 0);
    for (const digit of CODE.slice(6)) await insert(digit);
    await t.page.wait(200);
    assert.equal(await sb("verifyOtp"), 0);
    await t.click("[data-signin] button[type=submit]");
    await t.sees("name@example.com", "[data-account-lead]");
    assert.ok(await t.page.until("document.activeElement === document.querySelector('[data-account-heading]')"), "the heading");
  });

  test("a whole code pasted or filled in goes by itself, once", async () => {
    await codeStep();
    // as a mail shows it, with spaces
    await insert("1234 567 890");
    await t.sees("name@example.com", "[data-account-lead]");
    assert.equal(await sb("verifyOtp"), 1);
    assert.equal(await t.page.js("window.__sb.calls.find((c) => c[0] === 'verifyOtp')[1].token"), CODE);
  });

  test("a wrong code and a lost connection say different things, and the field keeps what was typed", async () => {
    for (const [code, key] of [["1111111111", "err_code_wrong"], ["0000000000", "err_network"]]) {
      await codeStep();
      await insert(code);
      await t.sees(word(key));
      assert.equal(await t.page.js("document.querySelector('#signin-code').value"), code);
    }
  });

  // The server's codes have ten digits, and one may start with a zero.
  test("a code that starts with a zero goes whole by a paste and by AutoFill, and typed digit by digit is not cut", async () => {
    const sent = () => t.page.js("window.__sb.calls.filter((c) => c[0] === 'verifyOtp').map((c) => c[1].token)");
    // AutoFill sets the value and says so once; a paste arrives as inserted text.
    for (const arrive of [insert, (code) => t.type("#signin-code", code)]) {
      await codeStep();
      await arrive("0481625739");
      assert.ok(await t.page.until("window.__sb.calls.some((c) => c[0] === 'verifyOtp')"));
      assert.deepEqual(await sent(), ["0481625739"]);
    }
    for (const language of ["en-GB", "es-ES"]) {
      await signedOut("account", { width: 320, height: 568, language });
      await t.type("#signin-email", "name@example.com");
      await t.click("[data-signin] button[type=submit]");
      assert.ok(await codeShown());
      await t.page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
      await t.page.js("document.querySelector('#signin-code').focus()");
      for (const digit of "0481625739") await insert(digit);
      const field = await t.page.js(`(() => { const n = document.querySelector('#signin-code');
        return [n.value, n.getAttribute("inputmode"), n.getAttribute("autocomplete"), n.getAttribute("maxlength"), n.scrollWidth - n.clientWidth]; })()`);
      assert.deepEqual(field, ["0481625739", "numeric", "one-time-code", null, 0], language);
      await t.fits(`code ${language} 320`);
    }
    assert.deepEqual(await sent(), [], "typed, it waits for Continue");
  });

  test("a code past its hour has expired, and Resend code takes Continue's place", async () => {
    await codeStep();
    await t.page.js("{ const real = Date.now; Date.now = () => real() + 3600001; }");
    for (const digit of CODE) await insert(digit);
    await t.click("[data-signin] button[type=submit]");
    await t.sees(word("code_expired"));
    assert.equal(await sb("verifyOtp"), 0, "not asked");
    assert.equal(await t.visible("[data-cta-id=account-verify_code]"), false);
    assert.equal(await t.text("[data-signin] .btn"), word("resend_code"));
    await t.click("[data-cta-id=account-resend_code]");
    assert.ok(await t.page.until("document.querySelector('[data-cta-id=account-verify_code]')"), "a new code");
    assert.equal(await sb("signInWithOtp"), 2);
  });

  test("an admitted account: admission first, then billing, with what Free includes", async () => {
    await onIPhone();
    await signedIn();
    await t.sees(word("inc_rewrites_value"));
    assert.deepEqual(t.calls().map((c) => [c.method, c.route]), [["POST", "/auth/admit"], ["GET", "/billing/status"]]);
    assert.equal(t.calls()[0].auth, "Bearer stub-token");
    assert.equal(await h1(), word("account_title"));
    assert.equal(await t.text("[data-account-lead]"), "name@example.com");
    assert.equal(await t.text(".mac-how"), word("mac_sign_in_google"));
    assert.equal(await way(), word("log_out"));
    // The next step is the page's one white button.
    assert.equal(await t.page.js("document.querySelector('[data-cta-id=account-get_pro]').classList.contains('o')"), true);
    assert.equal(await t.visible("[data-billing-message]"), false);
    await signedIn({ session: SESSION });
    assert.equal(await t.text(".mac-how"), word("mac_sign_in_email", { email: "name@example.com" }));
    await t.click("[data-way=log_out]");
    assert.ok(await t.page.until("document.body.hasAttribute('data-billing-ready') && document.querySelector('[data-signin] h1')"));
  });

  /** What an account without admission must not show, and what stays for everybody. */
  async function unadmitted(label) {
    assert.equal(await h1(), word("account_title"), label);
    assert.equal(await t.visible(".included"), false, label);
    assert.equal(await t.visible(".mac-how, [data-mac-in-app]"), false, label);
    assert.equal(await t.visible("[data-cta-id=account-get_pro]"), false, label);
    assert.equal(await t.visible("[data-cta-id=account-copy_mac_link]"), true, label);
    assert.equal(await t.visible("[data-action=portal]"), true, label);
    assert.equal(await t.visible("[data-cta-id=account-withdraw]"), true, label);
  }

  test("an admission that gets no answer or fails says so, with no Free, sign-in line or Get Pro", async () => {
    await onIPhone();
    for (const [admit, key] of [["down", "err_network"], [{ status: 503, code: "unavailable" }, "err_fallback"],
      [{ status: 500, code: "internal" }, "err_fallback"], [{ status: 404, code: "not_found" }, "err_fallback"]]) {
      await signedIn({ admit });
      await t.sees(word(key), "[data-billing-message]");
      await unadmitted(JSON.stringify(admit));
    }
    // A plan that was bought or given stays.
    await signedIn({ admit: "down", sub: PRO });
    assert.equal(await t.text(".plan-name"), word("plan_pro"));
    assert.equal(await t.visible("[data-action=portal]"), true);
    await signedIn({ admit: "down", extra: { granted_plan_id: "pro" } });
    await t.sees(word("account_given_pro"), "[data-plan-box]");
  });

  test("full or paused is said also when the billing status does not come", async () => {
    for (const [admit, key] of [[{ status: 409, code: "beta_full" }, "signups_full"], [{ status: 403, code: "admission_paused" }, "signups_paused"]]) {
      for (const status of ["down", { status: 500, code: "internal" }]) {
        await t.fresh({ width: 390, session: GOOGLE });
        t.srv.state.fail["POST /auth/admit"] = admit;
        t.srv.state.fail["GET /billing/status"] = status;
        await t.open("account");
        await t.sees(word("account_load_failed"), "[data-plan-box]");
        assert.equal(await h1(), word(key));
        assert.equal(await t.text("[data-account-lead]"), word("mac_without_account"));
        assert.equal(await t.visible(".mac-how"), false);
        assert.equal(await t.visible("[data-cta-id=account-withdraw]"), true);
      }
    }
    await t.fresh({ width: 390, session: GOOGLE });
    t.srv.state.fail["POST /auth/admit"] = { status: 403, code: "beta_not_invited" };
    t.srv.state.fail["GET /billing/status"] = "down";
    await t.open("account");
    await t.sees(word("account_load_failed"), "[data-plan-box]");
    await t.sees(`${word("err_fallback")} support@ownflow.ai`, "[data-billing-message]");
  });

  /** Tab to "Skip to content" and press it, as a keyboard user does. */
  async function skipToContent() {
    await t.page.js("document.activeElement?.blur(); window.scrollTo(0, 0)");
    await t.page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await t.tabTo(".skip");
    await t.key("Enter");
    assert.ok(await t.page.until("location.hash === '#content'"));
    await t.page.wait(200);
  }

  test("Skip to content leaves the screen as it is, and Back from it too", async () => {
    await signedOut("account#sign-up");
    await skipToContent();
    assert.equal(await h1(), word("sign_up_title"));
    // Drawn again in the other language, it is still the same screen.
    await t.click('[data-lang="es"]');
    assert.ok(await t.page.until(`document.querySelector('h1').textContent === ${JSON.stringify(word("sign_up_title", {}, "es"))}`));
    await t.page.js("history.back()");
    assert.ok(await t.page.until("location.hash === '#sign-up'"));
    assert.equal(await h1(), word("sign_up_title", {}, "es"));
    await codeStep();
    await skipToContent();
    assert.equal(await h1(), word("code_title"));
    assert.equal(await t.visible("#signin-code"), true);
  });

  test("a new code that cannot be sent says so, also after the old one expired", async () => {
    for (const [error, key] of [["{ status: 429 }", "err_too_many_emails"], ['{ name: "AuthRetryableFetchError", status: 0 }', "err_network"]]) {
      await codeStep();
      await t.page.js("{ const real = Date.now; Date.now = () => real() + 3600001; }");
      for (const digit of CODE) await insert(digit);
      await t.click("[data-signin] button[type=submit]");
      await t.sees(word("code_expired"));
      await t.page.js(`window.__sb.otpError = ${error}`);
      await t.click("[data-cta-id=account-resend_code]");
      await t.sees(word(key), "#signin-error");
      assert.equal(await t.text("[data-signin] .btn"), word("resend_code"));
    }
  });

  test("the code screen names the address the code went to, whatever was typed meanwhile", async () => {
    await signedOut();
    await t.type("#signin-email", "name@example.com");
    // Loads the library's stand-in, so that its answer can be held back.
    await t.click("[data-signin] button[type=submit]");
    assert.ok(await codeShown());
    await t.click("[data-cta-id=account-other_email]");
    await t.page.js("window.__sb.otpDelay = 600");
    await t.click("[data-signin] button[type=submit]");
    await t.type("#signin-email", "other@example.com");
    assert.ok(await codeShown());
    assert.equal(await t.text("[data-signin] .lead strong"), "name@example.com.");
    await t.page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
    await t.page.js("document.querySelector('#signin-code').focus()");
    await insert(CODE);
    await t.sees("name@example.com", "[data-account-lead]");
    assert.equal(await t.page.js("window.__sb.calls.find((c) => c[0] === 'verifyOtp')[1].email"), "name@example.com");
  });

  test("sign-ups full or paused: the sentence, the Mac without an account and billing, nothing to buy", async () => {
    await onIPhone();
    for (const [admit, key] of [[{ status: 409, code: "beta_full" }, "signups_full"], [{ status: 403, code: "admission_paused" }, "signups_paused"]]) {
      for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
        await signedIn({ admit, language });
        assert.equal(await h1(), word(key, {}, lang));
        assert.equal(await t.text("[data-account-lead]"), word("mac_without_account", {}, lang));
        assert.equal(await t.visible("[data-cta-id=account-copy_mac_link]"), true);
        assert.equal(await t.visible(".mac-how, [data-mac-in-app]"), false);
        assert.equal(await t.visible(".included"), false);
        assert.equal(await t.visible("[data-cta-id=account-get_pro]"), false);
        assert.equal(await t.visible("[data-action=portal]"), true);
        assert.equal(await t.visible("[data-cta-id=account-withdraw]"), true);
      }
    }
    // Somebody who bought keeps the account page, with the sentence above it.
    await signedIn({ admit: { status: 409, code: "beta_full" }, sub: PRO });
    assert.equal(await h1(), word("account_title"));
    await t.sees(`${word("signups_full")} ${word("mac_without_account")}`, "[data-billing-message]");
    assert.equal(await t.visible("[data-action=portal]"), true);
  });

  test("a disabled, an uninvited and an expired sign-in", async () => {
    await signedIn({ admit: { status: 403, code: "account_disabled" } });
    await t.sees(word("err_account_disabled"));
    assert.equal(await t.visible("[data-mac]"), false);
    await signedIn({ admit: { status: 403, code: "beta_not_invited" } });
    await t.sees(`${word("err_fallback")} support@ownflow.ai`, "[data-billing-message]");
    assert.equal(await t.visible("[data-mac]"), false);
    assert.equal(await t.visible(".included"), false);
    await t.fresh({ session: GOOGLE });
    t.srv.state.fail["POST /auth/admit"] = { status: 401, code: "unauthorized" };
    await t.open("account");
    await t.sees(word("err_unauthorized"));
    assert.equal(await h1(), word("welcome_title"));
    assert.ok(!(await t.page.js("document.querySelector('main').textContent")).includes("name@example.com"), "nothing of the account stays");
    assert.deepEqual(t.calls("/billing/status"), []);
  });

  /** Puts a stand-in share sheet and clipboard into the open page. */
  const stubClipboard = (writeText) =>
    t.page.js(`Object.defineProperty(navigator, "share", { value: async () => { window.__shared = true; }, configurable: true });
      Object.defineProperty(navigator, "clipboard", { value: { writeText: ${writeText} }, configurable: true }); window.__copied = null;`);
  const COPY = "[data-cta-id=account-copy_mac_link]";

  test("Copy Mac link copies the address and says so, with no share sheet", async () => {
    await onIPhone();
    await signedIn();
    await stubClipboard("async (text) => { window.__copied = text; }");
    await t.click(COPY);
    await t.sees(word("link_copied"), "[data-mac]");
    assert.equal(await t.page.js("window.__copied"), "https://ownflow.ai/download");
    assert.equal(await t.page.js("window.__shared ?? null"), null);
    // Said again in the other language, not left in the first.
    await t.click('[data-lang="es"]');
    await t.sees(word("link_copied", {}, "es"), "[data-mac]");
    assert.equal(await t.visible(".mac-how"), true);
  });

  test("with no clipboard, the address is on the screen, marked", async () => {
    await onIPhone();
    await signedIn();
    await stubClipboard("async () => { throw new Error('refused'); }");
    await t.click(COPY);
    assert.ok(await t.page.until("String(window.getSelection()) === 'ownflow.ai/download'"));
    assert.ok(!(await t.text("main")).includes(word("link_copied")));
  });

  test("inside another app's browser: the sentence instead of Google, and the rest stays", async () => {
    const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
    try {
      for (const [userAgent, inside] of [
        [`${IPHONE} Instagram 350.0.0`, true],
        [`${IPHONE} [FBAN/FBIOS;FBAV/480.0]`, true],
        [`${IPHONE} [LinkedInApp]`, true],
        ["Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36", true],
        [IPHONE, true],
        [`${IPHONE} Safari/604.1`, false],
        ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1", false],
        ["Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36", false],
      ]) {
        await t.page.send("Emulation.setUserAgentOverride", { userAgent });
        await signedOut("account#sign-up");
        assert.equal(await t.visible("[data-action=sign_in_google]"), !inside, userAgent);
        assert.equal((await t.text("main")).includes(word("in_app_browser")), inside, userAgent);
        assert.equal(await t.visible("[data-signin] .help summary"), true, userAgent);
      }
      await t.page.send("Emulation.setUserAgentOverride", { userAgent: `${IPHONE} Instagram 350.0.0` });
      await signedOut();
      assert.equal(await t.visible("#signin-email"), true, "the code still works there");
    } finally {
      await t.page.send("Emulation.setUserAgentOverride", { userAgent: agent });
    }
  });

  /** The loading ring now: "absent" from the page, "gone" (not drawn), "waiting" (not shown yet) or "shown". */
  const ringState = () =>
    t.page.js(`(() => {
      const ring = document.querySelector("[data-loading-ring]");
      if (!ring) return "absent";
      if (!ring.getClientRects().length) return "gone";
      return getComputedStyle(ring).visibility === "visible" ? "shown" : "waiting";
    })()`);
  const busy = () => t.page.js("document.querySelector('main').getAttribute('aria-busy')");
  /** Puts the ring's animations `ms` after their start, so that no test waits for a real second. */
  async function ringAt(ms) {
    await t.page.js(`document.querySelector("[data-loading-ring]")?.getAnimations().forEach((a) => { a.pause(); a.currentTime = ${ms}; })`);
    return ringState();
  }

  /** /account with nothing drawn yet: a stored sign-in, and the library that reads it held back. */
  async function stillLoading({ reduceMotion = false, ...options } = {}) {
    await t.fresh({ width: 390, session: GOOGLE, ...options });
    if (reduceMotion) await t.page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    t.srv.state.libraryDelay = 20000;
    // Not t.open: it waits for the page's load, which waits for the library.
    await t.page.send("Page.navigate", { url: `${t.base}/account` });
    assert.ok(await t.page.until("location.pathname === '/account' && document.body?.hasAttribute('data-billing-ready')"), "billing.js runs");
  }

  test("while nothing is drawn, a ring stands between header and footer, shown only after one second", async () => {
    for (const [width, language] of [[320, "en-GB"], [390, "es-ES"], [1440, "en-GB"]]) {
      await stillLoading({ width, language });
      assert.equal(await busy(), "true");
      assert.equal(await ringAt(0), "waiting");
      assert.equal(await ringAt(999), "waiting", "the usual load is over before this");
      assert.equal(await ringAt(1000), "shown");
      // The graphic alone: no words, nothing for VoiceOver, and the focus stays where it was.
      assert.equal(await t.page.js("document.querySelector('main').innerText.trim()"), "");
      assert.equal(await t.page.js("document.querySelector('[data-loading-ring]').getAttribute('aria-hidden')"), "true");
      assert.equal(await t.page.js("document.activeElement === document.body"), true);
      assert.equal(await t.page.js("!!document.querySelector('[role=status] [data-account-loading][hidden]')"), true, "a status box, silent");
      const ring = await t.page.js(`(() => {
        const node = document.querySelector("[data-loading-ring]");
        const style = getComputedStyle(node);
        const box = node.getBoundingClientRect();
        const header = document.querySelector(".site-header").getBoundingClientRect();
        const footer = document.querySelector(".site-footer").getBoundingClientRect();
        return {
          size: [node.offsetWidth, node.offsetHeight, style.borderRadius, style.borderTopWidth, style.borderLeftWidth],
          arc: style.borderTopColor,
          track: [style.borderRightColor, style.borderBottomColor, style.borderLeftColor],
          off: [(box.left + box.right) / 2 - document.documentElement.clientWidth / 2, (box.top + box.bottom) / 2 - (header.bottom + footer.top) / 2],
        };
      })()`);
      assert.deepEqual(ring.size, [28, 28, "50%", "3px", "3px"]);
      assert.equal(ring.arc, "rgb(255, 255, 255)");
      assert.deepEqual(ring.track, Array(3).fill("rgba(255, 255, 255, 0.25)"));
      assert.ok(ring.off.every((px) => Math.abs(px) <= 1), `${width}: off centre by ${ring.off}`);
      await t.fits(`the ring at ${width}`);
    }
  });

  test("the ring turns once a second, and stands still with Reduce Motion", async () => {
    const turns = () =>
      t.page.js(`document.querySelector("[data-loading-ring]")?.getAnimations()
        .map((a) => a.effect.getTiming()).filter((time) => time.iterations === Infinity).map((time) => [time.duration, time.easing])`);
    await stillLoading();
    assert.deepEqual(await turns(), [[1000, "linear"]]);
    await stillLoading({ reduceMotion: true });
    assert.deepEqual(await turns(), []);
    assert.equal(await ringAt(999), "waiting");
    assert.equal(await ringAt(1000), "shown");
  });

  /** What a screen reader is told: the words of every status on the page. */
  const said = () =>
    t.page.js("[...document.querySelectorAll('[role=status]')].filter((n) => n.checkVisibility()).map((n) => n.innerText).filter(Boolean)");
  /** Waits for the result, then reads the ring, main's busy state and whether the loading words are still said. */
  async function result() {
    assert.ok(await t.page.until("!document.querySelector('main').hasAttribute('aria-busy')", 10000), await t.text("main"));
    return [await ringState(), await busy(), await t.visible("[data-account-loading]")];
  }
  const OVER = ["gone", null, false];
  const sectionOpen = () => t.page.until("document.querySelector('[data-way=log_out]').checkVisibility()", 10000);

  test("signed out, the first screen takes the ring away and main is busy no longer", async () => {
    await signedOut();
    assert.deepEqual([await ringState(), await busy(), await said()], ["gone", null, []]);
  });

  test("signed in, the ring waits on through Loading your plan, and its second is not counted again", async () => {
    await t.fresh({ width: 390, session: GOOGLE });
    t.srv.state.libraryDelay = 2000;
    t.srv.state.routeDelay = { "POST /auth/admit": 4000 };
    await t.page.send("Page.navigate", { url: `${t.base}/account` });
    assert.ok(await t.page.until("location.pathname === '/account' && document.body?.hasAttribute('data-billing-ready')"), "billing.js runs");
    assert.deepEqual(await said(), [], "nothing to say before the sign-in is read");
    // The animation that counts the second, from the start of the page.
    await t.page.js("window.__show = document.querySelector('[data-loading-ring]').getAnimations().find((a) => a.animationName === 'loading-ring-show')");
    assert.ok(await sectionOpen(), "the signed-in section");
    assert.notEqual(await ringState(), "gone");
    assert.equal(await busy(), "true");
    assert.equal(await t.page.js("document.querySelector('[data-loading-ring]').getAnimations().includes(window.__show)"), true, "the same second");
    // The words: said from outside the busy main, and not to be seen.
    assert.deepEqual(await said(), [word("account_loading")]);
    assert.equal(await t.page.js("!!document.querySelector('[data-account-loading]').closest('main')"), false);
    assert.deepEqual(await t.page.js("(() => { const box = document.querySelector('[data-account-loading]').parentElement.getBoundingClientRect(); return [box.width, box.height]; })()"), [1, 1]);
    assert.equal(await t.page.js("document.querySelector('main').innerText.trim()"), "");
    assert.deepEqual(await result(), OVER);
    assert.equal(await h1(), word("account_title"));
  });

  test("sign-ups full: admission alone shows nothing, so the ring waits for the billing status", async () => {
    await t.fresh({ width: 390, session: GOOGLE });
    t.srv.state.fail["POST /auth/admit"] = { status: 409, code: "beta_full" };
    t.srv.state.routeDelay = { "GET /billing/status": 4000 };
    await t.open("account");
    for (let i = 0; i < 80 && !t.calls("/billing/status").length; i += 1) await t.page.wait(50);
    assert.equal(t.calls("/billing/status").length, 1);
    assert.notEqual(await ringState(), "gone");
    assert.equal(await busy(), "true");
    assert.deepEqual(await said(), [word("account_loading")]);
    assert.deepEqual(await result(), OVER);
    assert.equal(await h1(), word("signups_full"));
  });

  test("every admission outcome and error ends the wait: ring and busy go together", async () => {
    for (const [name, fail] of [
      ["no answer", { "POST /auth/admit": "down" }],
      ["a server error", { "POST /auth/admit": { status: 500, code: "internal" } }],
      ["disabled", { "POST /auth/admit": { status: 403, code: "account_disabled" } }],
      ["not invited", { "POST /auth/admit": { status: 403, code: "beta_not_invited" } }],
      ["an expired sign-in", { "POST /auth/admit": { status: 401, code: "unauthorized" } }],
      ["no billing status", { "GET /billing/status": "down" }],
      ["paused, no billing status", { "POST /auth/admit": { status: 403, code: "admission_paused" }, "GET /billing/status": "down" }],
    ]) {
      await t.fresh({ width: 390, session: GOOGLE });
      Object.assign(t.srv.state.fail, fail);
      await t.open("account");
      assert.deepEqual(await result(), OVER, name);
    }
  });

  test("a sign-in by code waits under the ring too, with a second of its own", async () => {
    await codeStep();
    t.srv.state.routeDelay = { "POST /auth/admit": 4000 };
    await insert(CODE);
    assert.ok(await sectionOpen(), "the signed-in section");
    assert.equal(await busy(), "true");
    assert.equal(await ringAt(999), "waiting");
    assert.equal(await ringAt(1000), "shown");
    assert.deepEqual(await said(), [word("account_loading")]);
    assert.deepEqual(await result(), OVER);
    assert.ok(await t.page.until("document.activeElement === document.querySelector('[data-account-heading]')"), "the heading");
  });

  test("a sign-in library that does not come ends the wait with its error", async () => {
    await t.fresh({ width: 390, session: GOOGLE });
    await t.page.send("Network.enable");
    await t.page.send("Network.setBlockedURLs", { urls: ["*/sb/supabase.js"] });
    try {
      await t.open("account");
      await t.sees(word("err_sign_in_unavailable"), "[data-billing-message]");
      assert.deepEqual([await ringState(), await busy()], ["gone", null]);
    } finally {
      await t.page.send("Network.setBlockedURLs", { urls: [] });
    }
  });

  test("billing.js that does not come ends the wait: no ring that turns for ever", async () => {
    // Alone, and with the site's other script lost on the same dropped connection.
    for (const urls of [["*/billing.js"], ["*/billing.js", "*/site.js"]]) {
      await t.fresh({ width: 390, session: GOOGLE });
      await t.page.send("Network.setBlockedURLs", { urls });
      try {
        await t.page.open(`${t.base}/account`);
        assert.deepEqual([await ringState(), await busy()], ["gone", null], urls.join(" and "));
      } finally {
        await t.page.send("Network.setBlockedURLs", { urls: [] });
      }
    }
  });

  test("billing.js that throws before it draws anything ends the wait too", async () => {
    for (const [where, sabotage] of [
      // As the file is read: without URL, its own first `new URL` throws. In the middle of its start: on the language.
      ["as it is read", "window.URL = undefined;"],
      ["while it starts", "Object.defineProperty(Navigator.prototype, 'language', { get() { throw new Error('no language'); } });"],
    ]) {
      await t.fresh({ width: 390, session: GOOGLE });
      const { identifier } = await t.page.send("Page.addScriptToEvaluateOnNewDocument", { source: sabotage });
      try {
        await t.page.open(`${t.base}/account`);
        assert.ok(t.page.problems.some((p) => /\/billing\.js(\?v=\d+)?:/.test(p)), `${where}: billing.js did throw`);
        assert.equal(await t.visible("[data-account-signed-out], [data-account-signed-in]"), false, `${where}: nothing drawn`);
        assert.deepEqual([await ringState(), await busy()], ["gone", null], where);
      } finally {
        await t.page.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
      }
    }
  });

  test("without JavaScript: the sentence, outside the busy main, and no ring", async () => {
    await t.fresh({ width: 390 });
    await t.page.send("Emulation.setScriptExecutionDisabled", { value: true });
    try {
      await t.page.open(`${t.base}/account`);
      assert.equal(await ringState(), "gone");
      assert.equal(await t.text("noscript p"), "This page needs JavaScript to sign in.");
      assert.equal(await t.page.js("document.querySelector('main').innerText.trim()"), "", "nothing to read is marked busy");
      // In the column, as before: centred, at most 320 px wide.
      const [left, wide, align] = await t.page.js(`(() => { const p = document.querySelector("noscript p"); const box = p.getBoundingClientRect(); return [box.left, box.width, getComputedStyle(p).textAlign]; })()`);
      assert.deepEqual([left, wide, align], [35, 320, "center"]);
    } finally {
      await t.page.send("Emulation.setScriptExecutionDisabled", { value: false });
    }
  });

  test("ten digits fit at 320 px, and nothing sticks out on any screen", async () => {
    for (const [language] of [["en-GB"], ["es-ES"]]) {
      await t.fresh({ width: 320, language });
      await t.open("account");
      await t.fits(`log in ${language}`);
      await t.type("#signin-email", "name@example.com");
      await t.click("[data-signin] button[type=submit]");
      assert.ok(await codeShown());
      await t.type("#signin-code", CODE.slice(0, 9));
      const [wide, room] = await t.page.js("[document.querySelector('#signin-code').scrollWidth, document.querySelector('#signin-code').clientWidth]");
      assert.ok(wide <= room, `the code: ${wide} > ${room}`);
      await t.fits(`code ${language}`);
      for (const sub of [null, PRO]) {
        await signedIn({ width: 320, language, sub });
        await t.fits(`account ${language}`);
      }
    }
    assert.deepEqual(t.page.problems, []);
  });
});

// The iPhone beta has its own switch, off in the site. It is not one of the ways to sign in.
describe("/account and TestFlight", { skip }, () => {
  const LINK = "https://testflight.apple.com/join/Example1";
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
  const GOOGLE = { ...SESSION, user: { ...SESSION.user, app_metadata: { provider: "google", providers: ["google"] } } };

  async function signedIn(t, userAgent, { admit = null, width = 390, language = "en-GB" } = {}) {
    await t.page.send("Emulation.setUserAgentOverride", { userAgent });
    await t.fresh({ width, session: GOOGLE, language });
    if (admit) t.srv.state.fail["POST /auth/admit"] = admit;
    await t.open("account");
    assert.ok(await t.page.until("document.querySelector('[data-account-body]').checkVisibility()"), await t.text("main"));
  }

  const offered = (t) => t.visible("[data-cta-id=account-testflight]");
  const outlined = (t) => t.page.js("document.querySelector('[data-cta-id=account-copy_mac_link]').classList.contains('o')");

  test("the switch is off in the site, and nothing mentions TestFlight", async () => {
    assert.match(fs.readFileSync(path.join(SITE, "billing.js"), "utf8"), /testflight_open: false,\s*testflight_url: "",/);
    const t = await setup();
    try {
      await signedIn(t, IPHONE);
      assert.equal(await offered(t), false);
      assert.equal(await outlined(t), false);
      assert.doesNotMatch(await t.text("main"), /TestFlight/);
    } finally {
      await t.close();
    }
  });

  test("open: first on an iPhone with iOS 26, for a member only, with the Mac route below", async () => {
    const t = await setup({ testflight: LINK });
    try {
      for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
        await signedIn(t, IPHONE, { language });
        assert.equal(await t.text("[data-cta-id=account-testflight]"), word("testflight_try", {}, lang));
        assert.equal(await t.text("[data-testflight] .under"), word("testflight_where", {}, lang));
        assert.equal(await t.page.js("document.querySelector('[data-cta-id=account-testflight]').getAttribute('href')"), LINK);
        assert.equal(await outlined(t), true, "one white button");
        assert.equal(await t.visible("[data-cta-id=account-copy_mac_link]"), true, "the Mac route stays");
        const [beta, mac] = await t.page.js("['[data-testflight]', '[data-mac]'].map((s) => document.querySelector(s).getBoundingClientRect().top)");
        assert.ok(beta < mac, "the iPhone first");
        await t.fits(`testflight ${lang}`);
      }
      const others = {
        "iOS 18": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1",
        "Android": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
        "a Mac": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
      };
      for (const [name, userAgent] of Object.entries(others)) {
        await signedIn(t, userAgent, { width: name === "a Mac" ? 1440 : 390 });
        assert.equal(await offered(t), false, name);
      }
      // Not without a place in the beta.
      for (const admit of [{ status: 409, code: "beta_full" }, { status: 403, code: "account_disabled" }, "down"]) {
        await signedIn(t, IPHONE, { admit });
        assert.equal(await offered(t), false, JSON.stringify(admit));
      }
      // And never before sign-in.
      await t.fresh({ width: 390 });
      await t.open("account");
      assert.equal(await t.visible("[data-testflight]"), false);
      assert.doesNotMatch(await t.text("main"), /TestFlight/);
    } finally {
      await t.close();
    }
  });
});
