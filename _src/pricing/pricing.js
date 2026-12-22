/*
 * The pricing page. _src/home/build.py writes it to pricing-v2.js.
 *
 * Payments are off, so "Get Pro" and "Get Max" only answer in place. Nothing here signs anyone in, loads anything from
 * another host, or stores more than the currency the visitor picks. billing.js does not run on this page: it still
 * sells Pro at the old price, and could offer a checkout that someone began before.
 */
(function () {
  "use strict";

  const all = (selector, from) => [...(from || document).querySelectorAll(selector)];
  const one = (selector) => document.querySelector(selector);
  const query = new URLSearchParams(window.location.search);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || query.get("still") === "1";

  // ---- currency ------------------------------------------------------------

  // The same rule and the same stored name as billing.js, so a choice made before still holds.
  const CURRENCY_KEY = "ownflow_currency";
  const CURRENCIES = ["eur", "usd"];

  function firstCurrency() {
    const asked = (query.get("currency") || "").toLowerCase();
    if (CURRENCIES.indexOf(asked) >= 0) return asked;
    let saved = null;
    try {
      saved = window.localStorage.getItem(CURRENCY_KEY);
    } catch (e) {
      saved = null;
    }
    if (CURRENCIES.indexOf(saved) >= 0) return saved;
    // No location lookup: the browser's time zone says US or not.
    let zone = "";
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {
      zone = "";
    }
    const us =
      /^America\/(New_York|Detroit|Chicago|Denver|Phoenix|Boise|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)$/.test(
        zone
      ) || zone === "Pacific/Honolulu";
    return us ? "usd" : "eur";
  }

  function showCurrency(currency) {
    const euro = currency === "eur";
    all("[data-currency]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.currency === currency)));
    all("[data-u]").forEach((node) => (node.textContent = euro ? "€" : "$"));
    all("[data-tax-line]").forEach((node) => (node.textContent = euro ? "VAT included" : "Plus sales tax where due"));
  }

  all("[data-currency]").forEach((button) =>
    button.addEventListener("click", () => {
      try {
        window.localStorage.setItem(CURRENCY_KEY, button.dataset.currency);
      } catch (e) {
        // Storage blocked: the choice holds for this page only.
      }
      showCurrency(button.dataset.currency);
    })
  );
  showCurrency(firstCurrency());

  // ---- the two paid buttons, while payments are off ------------------------

  // Without JavaScript both open the download page. With payments on, this part goes and "Get Pro" becomes
  // data-checkout="pro" for billing.js.
  const download = (plan) => '<a href="download.html" data-cta-id="pricing-' + plan + '_note_download">Download for Mac</a>';
  const write = '<a href="mailto:support@ownflow.ai?subject=Ownflow%20Max" data-cta-id="pricing-max_note_write">write to us about Max</a>';
  const NOTE = {
    pro: "Payments aren’t open yet, so nothing is charged. " + download("pro") + " and start free.",
    max: "Payments aren’t open yet, so nothing is charged. " + download("max") + ", or " + write + ".",
  };
  all("[data-buy]").forEach((button) =>
    button.addEventListener("click", (event) => {
      event.preventDefault();
      const plan = button.dataset.buy;
      one('[data-buy-note="' + plan + '"]').innerHTML = NOTE[plan];
    })
  );

  // The Mac app's Upgrade link (?plan=pro) brings that plan's card into view. An older app says business for Pro.
  const asked = query.get("plan");
  const picked = asked === "pro" || asked === "business" ? "pro" : asked === "max" ? "max" : null;
  if (picked) one(".stop." + picked).scrollIntoView();

  // ---- the pictures --------------------------------------------------------

  // The sentence plays once on load, and again when the pill is pressed.
  const plans = one("#plans");
  let playing = 0;
  function play() {
    plans.classList.remove("play");
    void plans.offsetWidth;
    plans.classList.add("play");
    clearTimeout(playing);
    playing = setTimeout(() => plans.classList.remove("play"), 4200);
  }
  one("#say").addEventListener("click", play);
  if (query.get("still") !== "1") play();

  // The Mac window in Free stays hidden until it is well in view, then writes its text once, so nothing appears,
  // vanishes and comes back.
  const dict = one("#dict");
  if (!still && "IntersectionObserver" in window) {
    dict.classList.add("wait");
    const watch = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry.isIntersecting || (entry.intersectionRatio < 0.6 && entry.intersectionRect.height < innerHeight * 0.6)) return;
        watch.disconnect();
        dict.classList.remove("wait");
        dict.classList.add("play");
        setTimeout(() => dict.classList.remove("play"), 4200);
      },
      { threshold: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7] }
    );
    watch.observe(dict);
  }

  // The styles in Write change the text in the card. Each button carries its own.
  const styles = all("[data-m]");
  styles.forEach((button) =>
    button.addEventListener("click", () => {
      styles.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
      one("#wt").textContent = button.dataset.out;
    })
  );

  // The privacy switch, by mouse and by the arrow keys.
  const privacy = one("#data");
  const sides = all('.sw [role="radio"]');
  function choose(button) {
    sides.forEach((other) => {
      other.setAttribute("aria-checked", String(other === button));
      other.tabIndex = other === button ? 0 : -1;
    });
    privacy.classList.toggle("cloud", button.dataset.w === "cloud");
  }
  sides.forEach((button, n) => {
    button.addEventListener("click", () => choose(button));
    button.addEventListener("keydown", (event) => {
      if (!/Arrow/.test(event.key)) return;
      event.preventDefault();
      const next = sides[1 - n];
      choose(next);
      next.focus();
    });
  });
})();
