// The analytics question on the pages of a purchase, in headless Chrome against
// the pretend server of pay-harness.mjs: at no size of window does it lie over a
// button or a field, wherever the page is scrolled to.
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
  const first = box.getBoundingClientRect();
  const asks = box.checkVisibility() && first.top < innerHeight && first.bottom > 0;
  look();
  for (const n of controls) { to(n, "end"); to(n, "start"); }
  scrollTo({ top: 0, behavior: "instant" });
  return { asks, controls: controls.length, covered: [...covered] };
})()`;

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
      await t.page.js("new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))");
      const { asks, controls, covered } = await t.page.js(MEASURE);
      assert.ok(controls > 0, `${width} x ${height}: buttons to measure`);
      if (!asks) found.push(`${width} x ${height}: the question is out of sight as the page opens`);
      if (covered.length) found.push(`${width} x ${height}: ${covered.join(", ")}`);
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

  test("asked again from the footer, the box comes into view", async () => {
    await t.fresh({ width: 1440, height: 707 });
    await t.open("account");
    assert.ok(await shown('[data-analytics-choice="denied"]'), "the question is asked");
    await t.click('[data-analytics-choice="denied"]');
    await t.page.js("scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })");
    await t.click(".analytics-footer-button");
    const [top, bottom, height] = await t.page.js(
      "(() => { const b = document.querySelector('[data-analytics-banner]').getBoundingClientRect(); return [b.top, b.bottom, innerHeight]; })()");
    assert.ok(top >= -1 && bottom <= height + 1, `in view: ${top} to ${bottom} of ${height}`);
  });
});
