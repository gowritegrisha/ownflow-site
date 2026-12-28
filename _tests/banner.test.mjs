// The analytics question on the pages of a purchase, in headless Chrome against
// the pretend server of pay-harness.mjs. It stands in the page after the content
// and before the footer, so that at no size of window does it lie over a button
// or a field, wherever the page is scrolled to, and answering it moves nothing.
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

// Where the box stands: in the document after main and before the footer, static,
// without a shadow, centred and no wider than 28rem, with room around it.
const PLACE = `(() => {
  const box = document.querySelector("[data-analytics-banner]");
  const main = document.querySelector("main"), footer = document.querySelector(".site-footer");
  const follows = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const r = box.getBoundingClientRect(), style = getComputedStyle(box);
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const width = document.documentElement.clientWidth;
  const left = r.left, right = width - r.right;
  const above = r.top - box.previousElementSibling.getBoundingClientRect().bottom;
  const below = footer.getBoundingClientRect().top - r.bottom;
  const wrong = [];
  if (!follows(main, box) || !follows(box, footer) || main.contains(box) || footer.contains(box)) wrong.push("not between main and the footer");
  if (style.position !== "static") wrong.push("position " + style.position);
  if (style.boxShadow !== "none") wrong.push("a shadow");
  if (r.width > 28 * rem + 0.5) wrong.push("width " + r.width);
  if (left < rem - 0.5 || right < rem - 0.5 || Math.abs(left - right) > 1.5) wrong.push("sides " + left + " and " + right);
  if (above < 2 * rem - 0.5) wrong.push("above " + above);
  if (below < 2 * rem - 0.5) wrong.push("below " + below);
  return wrong;
})()`;

// The words of the box, as accepted (the Spanish: item 354, e11280).
const WORDS = {
  en: {
    text: "Can we count this visit? If you allow it, PostHog in the EU gets your pages and clicks, page speed, heatmaps and a recording kept 30 days, with typed text hidden. This browser keeps random IDs and details of your visit (the page you arrived on, the site that sent you and campaign tags), and for 90 days how you first found us. Change it later under Analytics.",
    privacy: "Privacy",
    more: "More",
    allow: "Allow",
    deny: "Don't allow",
    allowed: "Your choice now: allowed.",
    denied: "Your choice now: not allowed.",
    footer: "Analytics",
    region: "Analytics choice",
  },
  es: {
    text: "¿Podemos contar esta visita? Si lo permites, PostHog recibe en la UE las páginas que abres y tus clics, la velocidad de las páginas, mapas de calor y una grabación de la visita que se guarda 30 días, con el texto que escribes oculto. Este navegador guarda identificadores aleatorios y datos de tu visita (la página a la que llegaste, el sitio desde el que viniste y las etiquetas de campaña) y, durante 90 días, cómo nos encontraste por primera vez. Puedes cambiar tu elección más adelante en «Analítica».",
    privacy: "Privacidad",
    more: "Más",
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
  const link = box.querySelector("a"), summary = box.querySelector("summary");
  const [allow, deny] = box.querySelectorAll("button");
  const worded = (word) => box.querySelector('[data-analytics-word="' + word + '"]')?.textContent.trim() ?? "";
  return { ...out, lang: box.lang, region: box.getAttribute("aria-label"), privacy: link.textContent,
    text: ["question", "what", "keeps"].map(worded).join(" "), now: worded("allowed") + worded("denied"),
    more: summary ? summary.textContent : null,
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
    await measure();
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

  // The pricing page is marked as a billing page too, but its box waits unseen
  // until the plans are above the screen: in the page it would leave a hole.
  test("/pricing keeps its box floating, so that the waiting one takes no room", async () => {
    await t.fresh();
    await t.page.open(`${t.base}/pricing`);
    assert.ok(await t.page.until("document.querySelector('[data-analytics-banner]')"), "the question is there");
    assert.equal(await t.page.js("getComputedStyle(document.querySelector('[data-analytics-banner]')).position"), "fixed");
  });

  const PAGES = [["buy", SESSION], ["account", null], ["withdraw", null], ["billing/done", SESSION]];
  const TWO_SIZES = [[1440, 707], [390, 844]];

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
    for (let i = 0; i < 40 && !order.includes("account-footer_pricing"); i += 1) {
      await t.key("Tab");
      order.push(await t.page.js("document.activeElement.getAttribute('data-cta-id') || document.activeElement.id"));
    }
    const at = (id) => order.indexOf(id);
    assert.ok(at("account-send_code") >= 0 && at("account-send_code") < at("account-banner_allow"), order.join(", "));
    assert.ok(at("account-banner_deny") < at("account-footer_pricing"), order.join(", "));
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

  test("Analytics in the footer opens the box in the same place, in view, on its first button", async () => {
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
          return [r.top, r.bottom, innerHeight, document.activeElement === box.querySelector("button")];
        })()`);
        assert.ok(top >= -1 && bottom <= windowHeight + 1, `${label}: in view, ${top} to ${bottom} of ${windowHeight}`);
        assert.ok(focused, `${label}: its first button has the focus`);
        const before = await t.page.js(SEEN);
        await t.click('[data-analytics-choice="denied"]');
        await t.page.js(SETTLED);
        assert.deepEqual(await t.page.js(SEEN), before, `${label}: answered again`);
      }
    }
  });
  /** What the box should say in `lang`; `now` is the line of a box asked again. */
  // Every page asks in two layers: the question and what is sent, then the rest under "More". The words are the same.
  const expected = (lang, now = "") => {
    const { text, privacy, more, allow, deny, footer, region } = WORDS[lang];
    return { footer, footerLang: lang, lang, region, privacy, text, now, more, allow, deny };
  };

  /** The page's words arrive after its scripts run, so the box is waited for. */
  async function says(lang, now, label) {
    await t.page.until(`document.querySelector("[data-analytics-banner]")?.lang === ${JSON.stringify(lang)}`);
    const { href, ...said } = await t.page.js(SAID);
    assert.deepEqual(said, expected(lang, now), label);
    assert.match(href, /privacy#site-analytics$/, label);
  }

  // Both pages style their own questions and answers with bare details and summary rules.
  test("on /index and /pricing, the page's own fold styles stay out of the box", async () => {
    for (const name of ["index.html", "pricing.html"]) {
      await t.fresh();
      await t.page.open(`${t.base}/${name}`);
      assert.ok(await t.page.until("document.querySelector('[data-analytics-banner] summary')"), name);
      const look = await t.page.js(`(() => {
        const box = document.querySelector("[data-analytics-banner]"), fold = getComputedStyle(box.querySelector("details"));
        box.querySelector("details").open = true;
        // What "More" opens reads like what stands above it: the same ink, the same full width.
        const above = getComputedStyle(box.querySelector(":scope > p")), under = getComputedStyle(box.querySelector("details p"));
        return [fold.borderTopWidth, fold.borderBottomWidth, getComputedStyle(box.querySelector("summary")).fontSize, getComputedStyle(box).fontSize,
          under.color === above.color, under.paddingLeft, under.paddingRight];
      })()`);
      assert.deepEqual(look, ["0px", "0px", look[3], look[3], true, "0px", "0px"], name);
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
