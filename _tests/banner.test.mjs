// The analytics question, in headless Chrome against the pretend server of
// pay-harness.mjs. It stands in the page and never floats: just above the footer
// on the pages of a purchase, after the next step on "Your account", after a
// section of the page on the longer ones. So
// at no size of window does it lie over a button or a field, wherever the page is
// scrolled to, and answering it moves nothing above it.
//
//   node --test _tests/banner.test.mjs
//
// Needs Node 22 or later and Google Chrome (CHROME_PATH); without Chrome the
// browser cases are skipped, and a run that skips them is not a pass.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { CHROME, HAVE_CHROME } from "./chrome.mjs";
import { PRO, SESSION, setup } from "./pay-harness.mjs";

const skip = HAVE_CHROME ? false : `no Chrome at ${CHROME}`;

/** Desktop and laptop windows with and without a browser's bars, then tablets and phones, upright and on their side. */
const SIZES = [
  [1920, 1080], [1920, 960], [1440, 900], [1440, 707], [1366, 768], [1366, 625], [1280, 800], [1280, 600],
  [1024, 768], [1024, 600], [768, 1024], [390, 844], [375, 667], [360, 640], [320, 568], [844, 390], [667, 375],
];

// Which buttons and fields the box lies over. A box that floats over the page
// covers different ones as it scrolls, so each is brought to the bottom and to
// the top of the window too. What is on top is asked of the browser: the sticky
// header passing over the box is not the box covering it.
const MEASURE = `(() => {
  const box = document.querySelector("[data-analytics-banner]");
  const controls = [...document.querySelectorAll("button, input, select, textarea, summary, a.btn")]
    .filter((n) => !box.contains(n) && n.checkVisibility());
  const name = (n) => n.getAttribute("data-cta-id") || n.id || n.textContent.trim() || n.tagName;
  const covered = new Set();
  const look = () => {
    const b = box.getBoundingClientRect();
    for (const n of controls) {
      const r = n.getBoundingClientRect();
      const left = Math.max(r.left, b.left), right = Math.min(r.right, b.right);
      const top = Math.max(r.top, b.top, 0), bottom = Math.min(r.bottom, b.bottom, innerHeight);
      if (right - left < 1 || bottom - top < 1) continue;
      if (box.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))) covered.add(name(n));
    }
  };
  const to = (n, block) => { n.scrollIntoView({ block, behavior: "instant" }); look(); };
  scrollTo({ top: 0, behavior: "instant" });
  look();
  for (const n of [...controls, box]) { to(n, "end"); to(n, "start"); }
  scrollTo({ top: 0, behavior: "instant" });
  return { controls: controls.length, covered: [...covered] };
})()`;

// Where the box stands on a page of one screen: in the document after main and before the footer, or, on "Your
// account", in main right after the next step and before the plan. Static, without a shadow, centred with 16 px at
// least at each side and no wider than the design's 416 px (780 on a computer), 20 px at least below the last action
// above it and 12 above what follows.
const PLACE = `(() => {
  const panel = document.querySelector("[data-analytics-banner]"), box = panel.querySelector(".analytics-panel-box");
  const main = document.querySelector("main"), footer = document.querySelector(".site-footer");
  const follows = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const r = box.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  const left = r.left, right = width - r.right;
  const inside = main.contains(panel);
  const plan = document.querySelector("[data-plan-box]");
  const actions = [...main.querySelectorAll("a, button, input, select, textarea, summary")]
    .filter((n) => n.checkVisibility() && !panel.contains(n) && follows(n, panel));
  const above = r.top - Math.max(0, ...actions.map((n) => n.getBoundingClientRect().bottom));
  const below = (inside ? plan : footer).getBoundingClientRect().top - r.bottom;
  const wrong = [];
  if (inside && (document.querySelector("[data-analytics-after]").nextElementSibling !== panel || !follows(panel, plan))) wrong.push("not after the next step");
  if (!inside && (!follows(main, panel) || !follows(panel, footer) || footer.contains(panel))) wrong.push("not between main and the footer");
  if (getComputedStyle(panel).position !== "static") wrong.push("position " + getComputedStyle(panel).position);
  if (getComputedStyle(box).boxShadow !== "none") wrong.push("a shadow");
  if (r.width > (innerWidth >= 720 ? 780 : 416) + 0.5) wrong.push("width " + r.width);
  if (left < 15.5 || right < 15.5 || Math.abs(left - right) > 1.5) wrong.push("sides " + left + " and " + right);
  if (above < 19.5) wrong.push("above " + above);
  if (below < 11.5) wrong.push("below " + below);
  return wrong;
})()`;

// The words of the box, as the design gives them; the last four are the ones it had before.
const WORDS = {
  en: {
    question: "Allow site analytics?",
    short: "Visits on some pages may be recorded.",
    sends: "If you allow it, PostHog in the EU receives page views, clicks, scrolling, page speed, checkout events, campaign tags and browser details. It uses your IP address to estimate your location, then discards it.",
    limits: "Heatmaps and session recordings are off on pricing, account and checkout pages. Elsewhere, recordings hide what you type in fields, but can show other page text. Recordings are kept for 30 days and events for one year.",
    keeps: "This browser stores random IDs, visit details and how you found us. Your choice lasts 12 months. Change it anytime under Analytics.",
    details: "Details",
    less: "Less",
    privacy: "Privacy",
    allow: "Allow",
    deny: "Don’t allow",
    allowed: "Your choice now: allowed.",
    denied: "Your choice now: not allowed.",
    footer: "Analytics",
    region: "Analytics choice",
  },
  es: {
    question: "¿Permitir analítica web?",
    short: "En algunas páginas se puede grabar tu visita.",
    sends: "Si lo permites, PostHog recibe en la UE las páginas que visitas, los clics, el desplazamiento, la velocidad de carga, los eventos de pago, las etiquetas de campaña y datos del navegador. Usa tu IP para estimar tu ubicación y luego la descarta.",
    limits: "No hay mapas de calor ni grabaciones en las páginas de precios, cuenta o pago. En las demás se oculta lo que escribes en los campos, pero puede verse el resto del texto. Las grabaciones se guardan 30 días y los eventos, un año.",
    keeps: "Este navegador guarda identificadores aleatorios, datos de tu visita y cómo nos encontraste. Tu elección dura 12 meses. Puedes cambiarla en Analítica.",
    details: "Detalles",
    less: "Menos",
    privacy: "Privacidad",
    allow: "Permitir",
    deny: "No permitir",
    allowed: "Tu elección actual: permitido.",
    denied: "Tu elección actual: no permitido.",
    footer: "Analítica",
    region: "Elección sobre la analítica",
  },
};

// Everything the box and the footer's button say, and in which language.
const SAID = `(() => {
  const box = document.querySelector("[data-analytics-banner]"), footer = document.querySelector(".analytics-footer-button");
  const out = { footer: footer.textContent, footerLang: footer.lang };
  if (!box) return out;
  const link = box.querySelector("a");
  const [allow, deny] = box.querySelectorAll("[data-analytics-choice]");
  const worded = (word) => box.querySelector('[data-analytics-word="' + word + '"]')?.textContent.trim() ?? "";
  return { ...out, lang: box.lang, region: box.getAttribute("aria-label"), privacy: link.textContent,
    question: worded("question"), short: worded("short"), sends: worded("sends"), limits: worded("limits"), keeps: worded("keeps"),
    toggle: worded("details") + worded("less"), now: worded("allowed") + worded("denied"),
    allow: allow.textContent, deny: deny.textContent, href: link.getAttribute("href") };
})()`;

/** Two frames, so that layout and scrolling have settled. */
const SETTLED = "new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))";
/** Where the reader sees the content, in the window. */
const SEEN = `["main", "h1"].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top))`;
const BOX_GONE = "!document.querySelector('[data-analytics-banner]')";

describe("the analytics question covers no button or field", { skip }, () => {
  let t;
  before(async () => (t = await setup({ banner: true })));
  after(async () => t?.close());

  const shown = (selector) => t.page.until(`document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`);

  const PAGES = [["buy", SESSION], ["account", null], ["account", SESSION], ["withdraw", null], ["billing/done", SESSION]];
  const TWO_SIZES = [[1440, 707], [390, 844]];

  /** Every size on the page as it stands. */
  async function measure() {
    assert.ok(await shown("[data-analytics-banner]"), "the question is asked");
    const found = [];
    for (const [width, height] of SIZES) {
      await t.page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
      await t.page.js(SETTLED);
      const { controls, covered } = await t.page.js(MEASURE);
      assert.ok(controls > 0, `${width} x ${height}: buttons to measure`);
      if (covered.length) found.push(`${width} x ${height}: covers ${covered.join(", ")}`);
      const wrong = await t.page.js(PLACE);
      if (wrong.length) found.push(`${width} x ${height}: ${wrong.join("; ")}`);
    }
    assert.deepEqual(found, []);
    assert.deepEqual(t.page.problems, []);
  }

  test("/buy, signed out", async () => {
    await t.fresh();
    await t.open("buy");
    assert.ok(await shown("#signin-email"), "sign-in");
    await measure();
  });

  test("/buy, ready to pay", async () => {
    await t.fresh({ session: SESSION });
    await t.open("buy");
    assert.ok(await shown("[data-buy-continue]"), "ready to buy");
    await measure();
  });

  test("/account, signed out", async () => {
    await t.fresh();
    await t.open("account");
    assert.ok(await shown("#signin-email"), "sign-in");
    await measure();
  });

  test("/account, on Pro", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    await t.open("account");
    assert.ok(await shown("[data-plan-box] button"), "the plan");
    assert.equal(await t.page.js(AFTER_NEXT_STEP), true);
    await measure();
  });

  const AFTER_NEXT_STEP = "document.querySelector('[data-analytics-after]').nextElementSibling === document.querySelector('[data-analytics-banner]')";
  const BEFORE_FOOTER = "document.querySelector('.site-footer').previousElementSibling === document.querySelector('[data-analytics-banner]')";

  // /account draws its screen after the script runs: the question waits for it, so that nothing lands on a button
  // somebody is about to press, and it follows a sign-in without a new page.
  test("/account: the question waits for the first screen, and follows a sign-in by code", async () => {
    await t.fresh({ session: SESSION, width: 390, height: 844 });
    t.srv.state.routeDelay = { "POST /auth/admit": 1500 };
    await t.open("account");
    assert.equal(await t.page.js("document.querySelector('[data-analytics-banner]')"), null, "not yet asked");
    assert.ok(await shown("[data-analytics-banner]"), "asked");
    assert.equal(await t.page.js(AFTER_NEXT_STEP), true);

    await t.fresh({ width: 390, height: 844 });
    await t.open("account");
    assert.ok(await shown("[data-analytics-banner]"), "asked signed out");
    assert.equal(await t.page.js(BEFORE_FOOTER), true);
    await t.type("#signin-email", "name@example.com");
    await t.click("[data-signin] button[type=submit]");
    assert.ok(await shown("#signin-code"), "the code");
    await t.type("#signin-code", "1234567890");
    assert.ok(await t.page.until(AFTER_NEXT_STEP), "with the account");
  });

  test("/withdraw, first step with the sign-in open", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.click("[data-withdraw-sign-in-open]");
    assert.ok(await shown("#signin-email"), "sign-in");
    await measure();
  });

  test("/withdraw, the form", async () => {
    await t.fresh();
    await t.open("withdraw");
    await t.click("[data-withdraw-start]");
    assert.ok(await shown("[data-withdraw-confirm]"), "the form");
    await measure();
  });

  test("/billing/done", async () => {
    await t.fresh({ session: SESSION });
    t.srv.state.sub = PRO;
    await t.open("billing/done");
    assert.ok(await shown(".support-act a"), "the steps");
    await measure();
  });

  // The longer pages ask after a section that it is safe to stand under: the two stories on the home page (on a phone,
  // the keyboard demo after them), the plans, the sky of the download page, the first section of a page to read.
  test("on the longer pages the box stands after its section and covers no button", async () => {
    const PAGES_AND_SECTIONS = [["", "#jobs", "#iphone"], ["pricing", "#plans", "#plans"], ["download", "main > .sky", "main > .sky"],
      ["terms", "main .paper section", "main .paper section"]];
    for (const [name, wide, narrow] of PAGES_AND_SECTIONS) {
      for (const [width, height] of TWO_SIZES) {
        const label = `/${name} ${width} x ${height}`;
        await t.fresh({ width, height });
        await t.page.open(`${t.base}/${name}`);
        assert.ok(await shown("[data-analytics-banner]"), label);
        await t.page.wait(300);
        const [after, position] = await t.page.js(`(() => { const box = document.querySelector("[data-analytics-banner]");
          return [box.previousElementSibling === document.querySelector(${JSON.stringify(width <= 600 ? narrow : wide)}), getComputedStyle(box).position]; })()`);
        assert.deepEqual([after, position], [true, "static"], label);
        const { covered } = await t.page.js(MEASURE);
        assert.deepEqual(covered, [], label);
        await t.fits(label);
      }
    }
    assert.deepEqual(t.page.problems, []);
  });

  async function asked(name, session, width, height) {
    await t.fresh({ session, width, height });
    t.srv.state.sub = name === "billing/done" ? PRO : null;
    await t.open(name);
    assert.ok(await shown('[data-analytics-choice="denied"]'), "the question is asked");
    await t.page.wait(300);
  }

  test("Tab reaches the box after the content and before the footer", async () => {
    await asked("account", null, 1280, 800);
    const order = [];
    for (let i = 0; i < 40 && !order.includes("account-footer_terms"); i += 1) {
      await t.key("Tab");
      order.push(await t.page.js("document.activeElement.getAttribute('data-cta-id') || document.activeElement.id"));
    }
    const places = ["account-send_code", "account-banner_details", "account-banner_allow", "account-banner_deny", "account-footer_terms"].map((id) => order.indexOf(id));
    assert.ok(places.every((at, i) => at >= 0 && (!i || places[i - 1] < at)), order.join(", "));
  });

  // Details opens downward: nothing above moves, the question stays, and on a computer so do the two choices.
  test("Details opens in place, and Less brings back the first state", async () => {
    const PARTS = `(() => { const box = document.querySelector(".analytics-panel-box"), toggle = box.querySelector(".analytics-panel-toggle");
      const top = (n) => Math.round(n.getBoundingClientRect().top * 10) / 10;
      return { seen: ${SEEN}, box: top(box), height: Math.round(box.getBoundingClientRect().height), choices: top(box.querySelector("[data-analytics-choice]")),
        open: toggle.getAttribute("aria-expanded"), label: toggle.textContent, short: box.querySelector(".analytics-panel-short").checkVisibility(),
        more: box.querySelector(".analytics-panel-details").checkVisibility() }; })()`;
    for (const [name, session] of PAGES) {
      for (const [width, height] of TWO_SIZES) {
        const label = `${name} ${width} x ${height}`;
        await asked(name, session, width, height);
        const closed = await t.page.js(PARTS);
        assert.deepEqual([closed.open, closed.label, closed.short, closed.more], ["false", "Details", true, false], label);
        await t.click(".analytics-panel-toggle");
        await t.page.js(SETTLED);
        const open = await t.page.js(PARTS);
        assert.deepEqual([open.open, open.label, open.short, open.more], ["true", "Less", false, true], label);
        assert.deepEqual([open.seen, open.box], [closed.seen, closed.box], `${label}: nothing above moves`);
        if (width >= 720) assert.equal(open.choices, closed.choices, `${label}: the choices stay`);
        await t.click(".analytics-panel-toggle");
        await t.page.js(SETTLED);
        assert.deepEqual(await t.page.js(PARTS), closed, label);
        assert.equal(await t.page.js("Object.keys(localStorage).filter((k) => k.startsWith('ownflow_analytics')).length"), 0, `${label}: Details is no answer`);
      }
    }
  });

  // Answered at the end of the page, the box leaves less below than the window
  // was scrolled past: the reader must still not see the content shift.
  test("answering moves nothing the reader sees above the box", async () => {
    const moved = [];
    for (const [name, session] of PAGES) {
      for (const [width, height] of TWO_SIZES) {
        for (const where of ["0", "document.documentElement.scrollHeight"]) {
          await asked(name, session, width, height);
          await t.page.js(`scrollTo({ top: ${where}, behavior: "instant" })`);
          await t.page.js(SETTLED);
          const before = await t.page.js(SEEN);
          await t.click('[data-analytics-choice="denied"]');
          await t.page.js(SETTLED);
          assert.ok(await t.page.js(BOX_GONE), "answered");
          const after = await t.page.js(SEEN);
          if (String(after) !== String(before)) moved.push(`${name} ${width} x ${height} from ${where}: ${before} to ${after}`);
        }
      }
    }
    assert.deepEqual(moved, []);
  });

  test("Analytics in the footer opens the box above the footer, in view, on its question, and gets the focus back", async () => {
    for (const [name, session] of PAGES) {
      for (const [width, height] of TWO_SIZES) {
        const label = `${name} ${width} x ${height}`;
        await asked(name, session, width, height);
        await t.click('[data-analytics-choice="denied"]');
        await t.page.js('scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })');
        await t.click(".analytics-footer-button");
        await t.page.js(SETTLED);
        assert.deepEqual(await t.page.js(PLACE), [], label);
        const [top, bottom, windowHeight, focused] = await t.page.js(`(() => {
          const box = document.querySelector("[data-analytics-banner]"), r = box.getBoundingClientRect();
          return [r.top, r.bottom, innerHeight, document.activeElement === box.querySelector("h2")];
        })()`);
        assert.ok(top >= -1 && bottom <= windowHeight + 1, `${label}: in view, ${top} to ${bottom} of ${windowHeight}`);
        assert.ok(focused, `${label}: its question has the focus`);
        const before = await t.page.js(SEEN);
        await t.click('[data-analytics-choice="denied"]');
        await t.page.js(SETTLED);
        assert.deepEqual(await t.page.js(SEEN), before, `${label}: answered again`);
        assert.equal(await t.page.js("document.activeElement.className"), "analytics-footer-button", `${label}: the focus is back`);
      }
    }
  });

  /** What the box should say in `lang`; `now` is the line of a box asked again. */
  const expected = (lang, now = "") => {
    const { question, short, sends, limits, keeps, details, privacy, allow, deny, footer, region } = WORDS[lang];
    return { footer, footerLang: lang, lang, region, privacy, question, short, sends, limits, keeps, toggle: details, now, allow, deny };
  };

  /** The page's words arrive after its scripts run, so the box is waited for. */
  async function says(lang, now, label) {
    await t.page.until(`document.querySelector("[data-analytics-banner]")?.lang === ${JSON.stringify(lang)}`);
    const { href, ...said } = await t.page.js(SAID);
    assert.deepEqual(said, expected(lang, now), label);
    assert.match(href, /privacy#site-analytics$/, label);
  }

  // These pages style their own headings, buttons and paragraphs; the box keeps to its own.
  test("the page's own styles stay out of the box", async () => {
    for (const name of ["", "pricing", "terms", "account"]) {
      await t.fresh();
      await t.page.open(`${t.base}/${name}`);
      assert.ok(await t.page.until("document.querySelector('[data-analytics-banner] h2')"), name);
      const look = await t.page.js(`(() => {
        const box = document.querySelector("[data-analytics-banner]");
        const of = (selector, ...keys) => { const s = getComputedStyle(box.querySelector(selector)); return keys.map((k) => s[k]).join(" "); };
        return [of("h2", "fontSize", "fontWeight", "color"), of(".analytics-panel-short", "fontSize", "color"),
          of("[data-analytics-choice]", "fontSize", "fontWeight", "borderTopLeftRadius", "backgroundColor")];
      })()`);
      assert.deepEqual(look, ["16px 600 rgb(255, 255, 255)", "14px rgb(223, 227, 242)", "15px 500 22px rgba(255, 255, 255, 0.05)"], name);
    }
  });

  test("in Spanish, the box and the footer's button say the accepted words", async () => {
    for (const [name, session] of PAGES) {
      await t.fresh({ session, language: "es-ES" });
      t.srv.state.sub = name === "billing/done" ? PRO : null;
      await t.open(name);
      await says("es", "", name);
    }
  });

  test("the box follows the page's language button while it is open, and both buttons stay one size", async () => {
    for (const [name, session] of PAGES) {
      for (const [width, height] of TWO_SIZES) {
        await asked(name, session, width, height);
        await says("en", "", name);
        for (const lang of ["es", "en"]) {
          await t.click(`[data-lang-switch] [data-lang="${lang}"]`);
          await says(lang, "", `${name} ${width} x ${height}, switched to ${lang}`);
          await t.click(".analytics-panel-toggle");
          assert.equal(await t.page.js("document.querySelector('.analytics-panel-toggle').textContent"), WORDS[lang].less);
          await t.click(".analytics-panel-toggle");
          const [allow, deny] = await t.page.js(
            `[...document.querySelectorAll("[data-analytics-choice]")].map((b) => { const r = b.getBoundingClientRect(); return [r.width, r.height]; })`);
          assert.ok(Math.abs(allow[0] - deny[0]) < 0.5 && allow[1] === deny[1], `${name} ${width} x ${height} ${lang}: ${allow} and ${deny}`);
        }
      }
    }
  });

  test("asked again in Spanish, the box says the choice now, and an answer counts in English too", async () => {
    for (const [choice, key] of [["denied", "denied"], ["granted", "allowed"]]) {
      await t.fresh({ language: "es-ES" });
      await t.open("account");
      await says("es", "", choice);
      await t.click(`[data-analytics-choice="${choice}"]`);
      await t.click(".analytics-footer-button");
      await says("es", WORDS.es[key], choice);
      await t.click('[data-lang-switch] [data-lang="en"]');
      await says("en", WORDS.en[key], choice);
      await t.open("account");
      assert.equal(await t.page.js("document.querySelector('[data-analytics-banner]') === null"), true, `${choice}: not asked again`);
      assert.equal(await t.page.js("document.querySelector('.analytics-footer-button').textContent"), WORDS.en.footer);
    }
  });

  // The Spanish text is the longer one.
  for (const [name, session] of PAGES) {
    test(`/${name} in Spanish: the box covers nothing and stands in its place`, async () => {
      await t.fresh({ session, language: "es-ES" });
      t.srv.state.sub = name === "billing/done" ? PRO : null;
      await t.open(name);
      await says("es", "", name);
      await measure();
    });
  }
});
