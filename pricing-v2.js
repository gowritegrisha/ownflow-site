/*
 * The pricing page. _src/home/build.py writes it to pricing-v2.js.
 *
 * Payments are off, so "Get Pro" and "Get Max" only answer in place. Nothing here signs anyone in, loads anything from
 * another host, or stores anything. billing.js does not run on this page: it still
 * sells Pro at the old price, and could offer a checkout that someone began before.
 */
(function () {
  "use strict";

  const all = (selector, from) => [...(from || document).querySelectorAll(selector)];
  const one = (selector) => document.querySelector(selector);
  const query = new URLSearchParams(window.location.search);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || query.get("still") === "1";

  // ---- the two paid buttons, while payments are off ------------------------

  // Without JavaScript both open the download page. With payments on, this part goes and "Get Pro" becomes
  // data-checkout="pro" for billing.js.
  const download = (plan) => '<a href="download" data-cta-id="pricing-' + plan + '_note_download">Download for Mac</a>';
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
