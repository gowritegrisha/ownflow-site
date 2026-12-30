// The sale pages, /pricing and /terms on a phone screen (390 × 664, touch), in headless Chrome against the pretend
// server of pay-harness.mjs.
//
//   node --test _tests/phone.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRO, SESSION, setup, word } from "./pay-harness.mjs";

const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;
const SUPPORT = "mailto:support@ownflow.ai";

async function phone(t, options = {}) {
  await t.fresh({ width: 390, height: 664, ...options });
  await t.page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
}

const fit = async (t, label) => {
  const [wide, room] = await t.page.js("[document.documentElement.scrollWidth, document.documentElement.clientWidth]");
  assert.ok(wide <= room && room === 390, `${label}: ${wide} > ${room}`);
};

/** Whether a touch 21 px above and below the middle of the link's first line still lands on it. */
const tall = (selector) => `(() => {
  const link = document.querySelector(${JSON.stringify(selector)});
  link.scrollIntoView({ block: "center", behavior: "instant" });
  const r = link.getClientRects()[0];
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  return [-21, 0, 21].every((dy) => link.contains(document.elementFromPoint(x, y + dy)));
})()`;

/** The footer links that the page, scrolled to its end, leaves under something else. */
const HIDDEN_AT_END = `(() => {
  scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
  return [...document.querySelectorAll(".site-footer a, .site-footer button")].filter((n) => {
    const r = n.getBoundingClientRect();
    return !n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }).map((n) => n.textContent);
})()`;

describe("on a phone", { skip }, () => {
  let t;
  before(async () => (t = await setup()));
  after(async () => t?.close());

  const done = { account: "account", "billing/done": "billing_done" };

  test("/account in Spanish: the header link, the footer and the terms link", async () => {
    await phone(t, { language: "es-ES" });
    await t.open("account");
    const say = (slot) => t.text(`[data-cta-id=account-${slot}]`);
    for (const [slot, expected] of [["header_sign_up", "Regístrate"], ["footer_support", "Soporte"], ["footer_privacy", "Privacidad"],
      ["footer_terms", "Condiciones"], ["footer_legal", "Aviso legal"], ["footer_withdraw", "Desistir del contrato aquí"]]) {
      assert.equal(await say(slot), expected, slot);
    }
    const terms = await t.page.js(`(() => { const a = document.querySelector("[data-cta-id=account-footer_terms]"); return [new URL(a.href).pathname, new URL(a.href).hash]; })()`);
    assert.deepEqual(terms, ["/terms", "#es"]);
    await t.fits("account");
  });

  // /account has its own screens (above); the site's header and signed-in line stay on /billing/done.
  for (const [name, id] of [["billing/done", "billing_done"]]) {
    test(`/${name} in Spanish: the header button, the footer and the terms link`, async () => {
      await phone(t, { session: SESSION, language: "es-ES" });
      await t.open(name);
      const say = (slot) => t.text(`[data-cta-id=${id}-${slot}]`);
      assert.equal(await say("header_send_link"), "Enviarme el enlace para Mac");
      for (const [slot, expected] of [["footer_pricing", "Precios"], ["footer_support", "Soporte"], ["footer_log_in", "Iniciar sesión"],
        ["footer_privacy", "Privacidad"], ["footer_terms", "Condiciones"], ["footer_legal", "Aviso legal"], ["footer_changelog", "Novedades"]]) {
        assert.equal(await say(slot), expected, slot);
      }
      // The header's links are not shown at this width, so their text is read from the page.
      assert.equal(await t.page.js(`document.querySelector("[data-cta-id=${id}-header_jobs]").textContent`), "Qué hace");
      const terms = await t.page.js(`(() => { const a = document.querySelector("[data-cta-id=${id}-footer_terms]"); return [new URL(a.href).pathname, new URL(a.href).hash]; })()`);
      assert.deepEqual(terms, ["/terms", "#es"]);
      await fit(t, name);
    });

    test(`/${name}: the signed-in line has no dot, and no link splits`, async () => {
      for (const language of ["en-GB", "es-ES"]) {
        await phone(t, { session: SESSION, language });
        await t.open(name);
        assert.doesNotMatch(await t.text("[data-billing-who]"), /·/);
        const heights = await t.page.js(`[...document.querySelectorAll("[data-billing-who] .who-links > *")].map((n) => [n.getClientRects().length, n.getBoundingClientRect().height])`);
        assert.ok(heights.length >= 1);
        for (const [boxes, height] of heights) assert.ok(boxes === 1 && height >= 44 && height < 60, `${boxes} boxes, ${height} px`);
        await fit(t, name);
      }
    });
  }


  test("/account: the Manage billing sentence comes and goes with the button", async () => {
    const sentence = "[data-portal-line]";
    await phone(t, { session: SESSION });
    t.srv.state.extra = { granted_plan_id: "pro" };
    await t.open("account");
    await t.sees(word("account_given_pro"));
    assert.equal(await t.visible(sentence), false, "given Pro");

    await phone(t, { session: SESSION });
    t.srv.state.delay = 2000;
    await t.open("account");
    // Said, not shown: the words stand outside main.
    await t.sees(word("account_loading"), "body");
    assert.equal(await t.visible(sentence), false, "loading");

    await phone(t, { session: SESSION });
    t.srv.state.fail["GET /billing/status"] = { status: 500, code: "internal" };
    await t.open("account");
    await t.sees(word("account_load_failed"));
    assert.equal(await t.visible(sentence), false, "failed");

    await phone(t, { session: SESSION });
    t.srv.state.sub = PRO;
    await t.open("account");
    await t.sees(word("manage_billing"));
    assert.equal(await t.visible(sentence), true, "with the button");
  });

  test("/billing/done: a full stop after the link to confirm, in both languages", async () => {
    for (const [language, lang] of [["en-GB", "en"], ["es-ES", "es"]]) {
      await phone(t, { session: SESSION, language });
      t.srv.state.sub = { ...PRO, status: "incomplete", pending_payment_url: "https://invoice.stripe.test/i/1" };
      await t.open("billing/done");
      await t.sees(`${word("done_confirm_link", {}, lang)}. ${word("still_checking", {}, lang)}`);
    }
  });

  test("a disabled account: \"write to support\" is a link to the address", async () => {
    for (const name of Object.keys(done)) {
      for (const [language, words] of [["en-GB", "Write to support"], ["es-ES", "escribe a soporte"]]) {
        await phone(t, { session: SESSION, language });
        t.srv.state.fail["GET /billing/status"] = { status: 403, code: "account_disabled" };
        await t.open(name);
        const link = `.billing-message a[href="${SUPPORT}"]`;
        await t.page.until(`document.querySelector('${link}')`);
        assert.equal(await t.text(link), words, name);
        if (name === "billing/done") {
          assert.equal(await t.text("[data-done-title]"), language === "es-ES" ? "Esta cuenta está desactivada" : "This account is turned off");
        }
        assert.ok(await t.page.js(tall(link)), `${name}: 44 px`);
      }
    }
  });

  test("small links take a touch 44 px high, and \"terms\" opens without ticking the box", async () => {
    await phone(t, { session: SESSION });
    await t.open("buy");
    await t.sees(word("continue_to_payment"));
    for (const id of ["buy-withdraw", "buy-terms"]) assert.ok(await t.page.js(tall(`[data-buy-view=ready] [data-cta-id=${id}]`)), id);
    const ticked = await t.page.js(`(() => {
      const a = document.querySelector("[data-buy-agree] a");
      a.addEventListener("click", (e) => e.preventDefault(), { once: true });
      a.click();
      return document.querySelector("[data-buy-box]").checked;
    })()`);
    assert.equal(ticked, false);
    await fit(t, "buy");

    await phone(t, { session: SESSION });
    await t.open("account");
    await t.sees(word("see_plans"));
    assert.ok(await t.page.js(tall("[data-cta-id=account-see_plans]")), "See the plans");
    await phone(t, { session: SESSION });
    t.srv.state.extra = { granted_plan_id: "pro" };
    await t.open("account");
    await t.sees(word("see_what_plans_have"));
    assert.ok(await t.page.js(tall("[data-cta-id=account-see_plans]")), "See what each plan has");
  });

  test("/buy: a tap on the first words ticks the box, a tap on the terms link opens it, at every width", async () => {
    for (const [language, words, link] of [["en-GB", "Start Pro", "terms"], ["es-ES", "Quiero Pro", "condiciones"]]) {
      for (const width of [320, 390, 1280]) {
        const at = `${language} ${width}`;
        await phone(t, { session: SESSION, language, width });
        await t.open("buy");
        await t.sees(word("continue_to_payment", {}, language.slice(0, 2)));
        const [first, terms, buttonOwnsItsTop] = await t.page.js(`(() => {
          const label = document.querySelector("[data-buy-agree]"), a = label.querySelector("a");
          label.scrollIntoView({ block: "center", behavior: "instant" });
          a.addEventListener("click", (e) => { e.preventDefault(); window.__opened = true; });
          const range = document.createRange(), text = label.firstChild, start = text.data.indexOf("${words}");
          range.setStart(text, start);
          range.setEnd(text, start + ${words.length});
          const middle = (r) => [r.left + r.width / 2, r.top + r.height / 2];
          const button = document.querySelector("[data-buy-continue]"), b = button.getBoundingClientRect();
          return [middle(range.getClientRects()[0]), middle(a.getClientRects()[0]), button.contains(document.elementFromPoint(a.getBoundingClientRect().left + 5, b.top + 0.5))];
        })()`);
        const tap = async ([x, y]) => {
          for (const type of ["mousePressed", "mouseReleased"]) await t.page.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
        };
        const state = () => t.page.js(`[document.querySelector("[data-buy-box]").checked, window.__opened === true]`);
        await tap(first);
        assert.deepEqual(await state(), [true, false], `${at}: "${words}"`);
        await tap(first);
        await tap(terms);
        assert.deepEqual(await state(), [false, true], `${at}: "${link}"`);
        assert.ok(buttonOwnsItsTop, `${at}: the button's top`);
        assert.ok(await t.page.js(tall("[data-buy-agree] a")), `${at}: 44 px`);
      }
    }
  });

  test("/privacy: the rows of the contents list keep their height", async () => {
    await phone(t);
    await t.page.open(`${t.base}/privacy`);
    const rows = await t.page.js(`[...document.querySelectorAll(".toc a")].map((a) => [getComputedStyle(a).paddingTop, a.getBoundingClientRect().height])`);
    assert.ok(rows.length > 5);
    // A row whose words take two lines is taller than 48 px; its padding stays 8 px.
    for (const [padding, height] of rows) assert.equal(padding, "8px", `${height} px`);
    assert.ok(rows.some(([, height]) => height === 48), "a one-line row is 48 px");
  });

  test("/legal and /privacy: no link takes a touch on another link's words", async () => {
    for (const name of ["legal", "privacy"]) {
      for (const width of [320, 390, 1280]) {
        await phone(t, { width });
        await t.page.open(`${t.base}/${name}`);
        const taken = await t.page.js(`(() => {
          const out = [];
          for (const a of document.querySelectorAll("main a, article a")) {
            if (!a.checkVisibility()) continue;
            a.scrollIntoView({ block: "center", behavior: "instant" });
            const style = getComputedStyle(a);
            for (const r of a.getClientRects()) {
              for (const fx of [0.1, 0.5, 0.9]) {
                for (const y of [r.top + parseFloat(style.paddingTop) + 2, r.bottom - parseFloat(style.paddingBottom) - 2]) {
                  const hit = document.elementFromPoint(r.left + r.width * fx, y)?.closest("a");
                  if (hit && hit !== a) out.push(a.textContent + " <- " + hit.textContent);
                }
              }
            }
          }
          return [...new Set(out)];
        })()`);
        assert.deepEqual(taken, [], `${name} at ${width}`);
      }
    }
  });

  test("/terms: a switch to the Spanish half on the first screen", async () => {
    await phone(t);
    await t.page.open(`${t.base}/terms`);
    const link = "[data-cta-id=terms-lang_es]";
    assert.ok(await t.page.js(`(() => { const a = document.querySelector("${link}"); return a?.getAttribute("href") === "#es" && a.getBoundingClientRect().bottom < innerHeight && a.getBoundingClientRect().height >= 44; })()`));
    await t.click(link);
    assert.ok(await t.page.until("document.querySelector('#es').getBoundingClientRect().top < 100"), "at the Spanish");
    await fit(t, "terms");
  });

  test("/pricing, /terms, /account and /support link to the withdrawal page from the footer", async () => {
    // /terms and /support show both languages; /account follows the visitor's.
    const both = "Withdraw from contract here\nDesistir del contrato aquí";
    const feet = [
      ["pricing", "en-GB", "Withdraw from contract here"],
      ["terms", "en-GB", both],
      ["account", "en-GB", "Withdraw from contract here"],
      ["account", "es-ES", "Desistir del contrato aquí"],
      ["support", "en-GB", both],
      ["support", "es-ES", both],
    ];
    for (const [name, language, words] of feet) {
      await phone(t, { language });
      await t.page.open(`${t.base}/${name}`);
      const links = `[...document.querySelectorAll(".site-footer a[href=withdraw]")].map((a) => a.innerText).join("\\n")`;
      assert.ok(await t.page.until(`${links} === ${JSON.stringify(words)}`), `${name} ${language}: ${await t.page.js(links)}`);
    }
  });

  test("/pricing: the column heads of the comparison say \"a month\"", async () => {
    await phone(t);
    await t.page.open(`${t.base}/pricing`);
    assert.deepEqual(await t.page.js(`[...document.querySelectorAll(".cp thead small span")].map((n) => n.checkVisibility() && n.getBoundingClientRect().right <= 390)`), [true, true]);
    await fit(t, "pricing");
  });
});

describe("on a phone, with the question about analytics open", { skip }, () => {
  let t;
  before(async () => (t = await setup({ banner: true })));
  after(async () => t?.close());

  for (const name of ["pricing", "terms"]) {
    test(`/${name}: the question stands in the page, over no link of the footer`, async () => {
      await phone(t);
      await t.page.open(`${t.base}/${name}`);
      await t.page.until("document.querySelector('[data-analytics-banner]')");
      assert.equal(await t.page.js("getComputedStyle(document.querySelector('[data-analytics-banner]')).position"), "static");
      await t.page.js("scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })");
      await t.page.wait(300);
      assert.deepEqual(await t.page.js(HIDDEN_AT_END), []);
      await fit(t, name);
      await t.click("[data-analytics-choice=denied]");
      assert.equal(await t.page.js("document.querySelector('[data-analytics-banner]')"), null);
      await fit(t, name);
    });
  }
});
