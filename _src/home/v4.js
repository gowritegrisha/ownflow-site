/* The HTML holds the finished picture. The script replays each scene once, when it comes into view. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).get('still');
if (!still) {
  document.documentElement.classList.add('js');
  /* The race, in real time. Typing: 52 words a minute. Talking: SAY seconds, set in build.py (a measured time replaces it). */
  const T = $('#b2').textContent, W = T.match(/\S+\s*/g), SLOW = W.length / 52 * 60, FAST = {{say_seconds}}, bar = $('#f2'), done = bar.innerHTML,
    listen = '<span class="pill"><span class="mt"><i></i><i></i><i></i><i></i><i></i><i></i></span>Listening</span>',
    clock = s => '0:' + String(Math.floor(s)).padStart(2, '0');
  let raf, t0, over;
  /* One button for the whole race. It stops the motion from the first second and offers a rerun at the end. */
  bar.innerHTML = done + '<button type="button" class="again" id="race" data-cta-id="home-race_skip">Skip the typing</button>';
  const btn = $('#race');
  /* analytics.js reads the button's id while the click is still being handled, so the new id waits until it is done */
  const label = (text, id) => setTimeout(() => { btn.textContent = text; btn.setAttribute('data-cta-id', id) });
  const paint = s => {
    const a = Math.min(1, s / SLOW), b = Math.min(1, s / FAST), x = $('#b1'), y = $('#b2');
    x.textContent = T.slice(0, Math.round(T.length * a)); x.classList.toggle('cr', a < 1); $('#t1').textContent = clock(Math.min(s, SLOW));
    const words = W.slice(0, Math.ceil(W.length * b)).join(''); if (y.textContent !== words) y.textContent = words; $('#t2').textContent = clock(Math.min(s, FAST));
    const talk = b < 1;
    if (talk !== $('#top').classList.contains('talk') || s === 0) { $('#top').classList.toggle('talk', talk); bar.firstElementChild.outerHTML = talk ? listen : done; }
    if (a >= 1) { over = true; label('Run it again', 'home-race_again'); return false }
    return true
  };
  const tick = n => { t0 ??= n; if (paint((n - t0) / 1000)) raf = requestAnimationFrame(tick) },
    start = () => { cancelAnimationFrame(raf); t0 = undefined; over = false; label('Skip the typing', 'home-race_skip'); paint(0); raf = requestAnimationFrame(tick) };
  btn.onclick = () => { clearTimeout(first); if (over) start(); else { cancelAnimationFrame(raf); paint(SLOW) } };
  paint(0); const first = setTimeout(start, 700); /* a press before it fires stops the race for good */
  const on = (e, ms) => setTimeout(() => e.classList.add('on'), ms), run = {
    s_lang(r) { const p = $$('p', r), d = $$('#dock span'); p.forEach((e, n) => setTimeout(() => { if (n) { p[n - 1].classList.add('off'); d[n - 1].classList.remove('on') } e.classList.add('on'); d[n].classList.add('on') }, 150 + n * 1450)) },
    s_call(r) { r.classList.add('on'); $$('.q', r).forEach((e, n) => on(e, 1300 + n * 1500)) },
    s_draft(r) { on($('.q', r), 900) },
    s_phone(r) { const b = $('.tb', r), m = $('em', b); setTimeout(() => { b.classList.add('on'); m.textContent = 'Listening' }, 500); $$('.q', r).forEach((e, n) => on(e, 1300 + n * 1100)); setTimeout(() => { b.classList.remove('on'); m.textContent = 'Dictate' }, 3800) }
  };
  const o = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { o.unobserve(e.target); run[e.target.id](e.target) } }), { threshold: .3 });
  Object.keys(run).forEach(k => o.observe(document.getElementById(k)));
}
