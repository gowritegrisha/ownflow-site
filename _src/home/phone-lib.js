/* Building blocks: icons, Eclipse, bar, take, keyboard, editor. */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (h) => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const still = () => STILL;
const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const ic = (d, w = 22, sw = 1.9) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}<\/svg>`;
const I = {
  back: '<path d="m15 5-7 7 7 7"/>', next: '<path d="m9 5 7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', check: '<path d="m4.5 12.5 5 5L19.5 7"/>', pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3"/>', play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/><\/g>', find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', user: '<circle cx="12" cy="8" r="3.7"/><path d="M4.8 20c.6-4 3.4-6 7.2-6s6.600 2 7.200 6"/>',
  pen: '<path d="M4 20h16M6 16l1-4L16.500 2.500l3 3L10 15z"/>', warn: '<path d="M12 4 2.800 20h18.400z"/><path d="M12 10v4.500M12 17.300v.1"/>', kb: '<rect x="2.500" y="4" width="19" height="12.500" rx="2.500"/><path d="M6.500 8h.1M10 8h.1M13.700 8h.1M17.300 8h.1M7 12.500h10M9.500 20.500l2.500-1.700 2.500 1.700"/>', globe: '<circle cx="12" cy="12" r="9.500"/><path d="M2.500 12h19M12 2.500c3 2.700 4 6 4 9.500s-1 6.800-4 9.500c-3-2.700-4-6-4-9.500s1-6.800 4-9.500"/>',
  mic: '<rect x="8.700" y="2.500" width="6.600" height="12" rx="3.300"/><path d="M5 11.500a7 7 0 0 0 14 0M12 18.500v3M8.500 21.500h7"/>', copy: '<rect x="8" y="8" width="12" height="12.500" rx="3"/><path d="M16 5a2.500 2.500 0 0 0-2.500-2H6.500A3 3 0 0 0 3.500 6v7A2.500 2.500 0 0 0 5.500 15.500"/>', share: '<path d="M12 15V3M8 6.500 12 3l4 3.500M7 10H5.500v11h13V10H17"/>', note: '<path d="M6 3h8.500L19 7.500V21H6zM9.500 12h6M9.500 16h6"/>', del: '<path d="M8.500 5H21v14H8.500L2.500 12zM12 9.500l5 5M17 9.500l-5 5"/>', shift: '<path d="M12 4 3.500 12.500H8V19h8v-6.500h4.500z"/>', shiftf: '<path d="M12 4 3.500 12.500H8V19h8v-6.500h4.500z" fill="currentColor"/>', undo: '<path d="M8.500 5 4 9.500 8.500 14M4.500 9.500H14a5.500 5.500 0 0 1 0 11h-3"/>', cloud: '<path d="M7 18.500a4.500 4.500 0 0 1-.5-9 6 6 0 0 1 11.400 1.200A4 4 0 0 1 17.500 18.500z"/>', phone: '<rect x="6.500" y="2.500" width="11" height="19" rx="2.800"/><path d="M11 18.500h2"/>', bin: '<path d="M4.500 6.500h15M9.500 6V3.800h5V6M6.500 6.500l1 14h9l1-14M10.300 10.500v6M13.700 10.500v6"/>', smile: '<circle cx="12" cy="12" r="9.3"/><path d="M8 14c1 1.700 2.300 2.500 4 2.500s3-.8 4-2.500M9 9.200v.6M15 9.200v.6"/>', off: '<path d="M12 3v8M6.500 6.500a8 8 0 1 0 11 0"/>', sound: '<path d="M11 5 6.500 9H3v6h3.500L11 19zM15 9a4.500 4.500 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/>', left: '<path d="M14 5 6 12l8 7z" fill="currentColor" stroke="none"/>',
};
const SIG = '<svg width="19" height="13" viewBox="0 0 19 13" fill="currentColor" aria-hidden="true"><rect x="0" y="8.500" width="3.400" height="4.500" rx="1"/><rect x="5.200" y="6" width="3.400" height="7" rx="1"/><rect x="10.400" y="3" width="3.400" height="10" rx="1"/><rect x="15.600" y="0" width="3.400" height="13" rx="1"/><\/svg><svg width="18" height="13" viewBox="0 0 18 13" fill="none" stroke="currentColor" stroke-width="2.200" aria-hidden="true"><path d="M1 4.600a11.500 11.500 0 0 1 16 0M4 7.800a7.200 7.200 0 0 1 10 0"/><circle cx="9" cy="11" r="1" fill="currentColor" stroke-width="1"/><\/svg><svg width="28" height="14" viewBox="0 0 28 14" aria-hidden="true"><rect x=".6" y=".6" width="24" height="12.800" rx="4" fill="none" stroke="currentColor" opacity=".4" stroke-width="1.100"/><rect x="2.300" y="2.300" width="18" height="9.400" rx="2.500" fill="currentColor"/><path d="M26 5v4q1.500-.6 1.500-2T26 5" fill="currentColor" opacity=".5"/><\/svg>';
/* the Eclipse carries the state: idle Sand, live Persimmon, done Jade, "" empty (paused), work ring */
const ecl = (st, w = 22) => `<svg class="ec" viewBox="0 0 64 64" width="${w}" height="${w}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M32 5a27 27 0 1 0 0 54a27 27 0 1 0 0 -54zM37.500 14.500a15 15 0 1 0 0 30a15 15 0 1 0 0 -30z"/>${st === "work" ? '<circle cx="37.500" cy="29.500" r="10.500" fill="none" stroke="currentColor" stroke-width="5" opacity=".45"/>' : st ? `<circle class="h h-${st}" cx="37.500" cy="29.500" r="13"/>` : ""}<\/svg>`;

class Life {
  constructor() { this.dead = false; this.offs = []; }
  after(ms, fn) { const t = setTimeout(() => !this.dead && fn(), ms); this.offs.push(() => clearTimeout(t)); return t; }
  every(ms, fn) { const t = setInterval(() => !this.dead && fn(), ms); this.offs.push(() => clearInterval(t)); return () => clearInterval(t); }
  wait(ms) { return new Promise((r) => this.after(ms, r)); }
  end() { this.dead = true; this.offs.forEach((f) => f()); }
}
/* choices that carry from screen to screen, as they would in the app */
const pref = { live: true, ru: false, lk: false, clean: false, keep: "5 minutes", fullAccess: false, added: false };
const SZ = { s: { w: 375, h: 667, sb: 22, hi: 0 }, m: { w: 402, h: 874, sb: 58, hi: 24 }, l: { w: 440, h: 956, sb: 60, hi: 24 }, land: { w: 874, h: 402, kw: 750, sb: 0, hi: 18 } };
let size = "m";

/* ---------- text that people type into and talk into, at one cursor ---------- */
class Ed {
  constructor(n, o = {}) { this.n = n; this.o = o; n.classList.add("ed"); n.innerHTML = ""; this.caret = el('<i class="caret" aria-hidden="true"><\/i>'); n.append(this.caret); n.classList.add("empty"); if (o.own) n.classList.add("own"); if (o.text) this.put(o.text, "t"); }
  spans() { return $$(".s,.t", this.n); }
  text() { return this.spans().map((s) => s.textContent).join(""); }
  put(t, k, cls = "", at = this.caret) {
    const p = at.previousElementSibling;
    if (k === "t" && p?.classList.contains("t")) p.textContent += t; else { const s = el(`<span class="${k} ${cls}"><\/span>`); s.textContent = t; at.before(s); }
    this.moved();
  }
  say(w, at) { const p = (at ?? this.caret).previousElementSibling, prev = p ? this.before(at ?? this.caret) : ""; this.put((prev && !/\s$/.test(prev) ? " " : "") + w, "s", "now", at); }
  before(n) { let t = ""; for (const s of this.n.children) { if (s === n) break; if (s.matches(".s,.t")) t += s.textContent; } return t; }
  mark() { const m = el('<i class="mk"><\/i>'); this.caret.before(m); return m; }
  back() { const s = this.spans().at(-1); if (!s) return; s.textContent = [...new Intl.Segmenter().segment(s.textContent)].slice(0, -1).map((g) => g.segment).join(""); if (!s.textContent) s.remove(); this.moved(); }
  settle(tint) { $$(".s.now", this.n).forEach((s) => { s.classList.remove("now"); s.classList.add("last"); if (tint) s.classList.add("tint"); }); }
  untint() { $$(".tint", this.n).forEach((s) => s.classList.remove("tint")); }
  drop(c = ".s.now") { $$(c, this.n).forEach((s) => s.remove()); this.moved(); }
  forget() { $$(".last", this.n).forEach((s) => s.classList.remove("last")); }
  clear() { this.spans().forEach((s) => s.remove()); this.moved(); }
  moved() { this.n.classList.toggle("empty", !this.text()); const b = this.o.scroll ?? this.n; b.scrollTop = b.scrollHeight; this.o.on?.(this.text()); }
}

/* ---------- the one bar: way out | what is happening | next step ---------- */
class Bar {
  constructor(host, cls) { this.n = el(`<div class="bar ${cls}" role="group" aria-label="Ownflow"><div class="l"><\/div><div class="m"><\/div><div class="r"><\/div><\/div>`); this.k = {}; host.append(this.n); }
  put(slot, h, on = {}) {
    const s = $("." + slot, this.n);
    if (this.k[slot] !== h) { const f = s.contains(ROOT.activeElement) && ROOT.activeElement.className; s.innerHTML = h; if (this.k[slot] !== undefined) [...s.children].forEach((c) => c.classList.add("in")); this.k[slot] = h; if (f) ($("button", s) ?? $("button", this.n))?.focus({ preventScroll: true }); }
    for (const [q, fn] of Object.entries(on)) { const b = $(q, s); if (b) b.onclick = fn; }
  }
  cls(c) { this.n.classList.toggle("idle", c === "idle"); }
}
const rd = (icon, label, q, extra = "") => `<button type="button" class="rd ${q}" aria-label="${label}" title="${label}">${icon}${extra}<\/button>`;
const go_ = (t, q = "main", c = "") => `<button type="button" class="go ${q} ${c}">${t}<\/button>`;
const msg = (t, s, w) => `${w ? `<span class="wi">${ic(I.warn, 21)}<\/span>` : ""}<span class="msg ${w ? "w" : ""}" role="status"><b>${t}<\/b>${s ? `<small>${s}<\/small>` : ""}<\/span>`;

/* ---------- one take: the same states in the keyboard and in the app ---------- */
function take(L, bar, ed, o) {
  const words = (o.words ?? "").split(" ").filter(Boolean), at = ed.mark(), T = { st: "rec", pend: [], armed: false, sec: o.sec ?? null };
  const kb = !!o.kb, live = () => (kb ? pref.live : o.live ?? pref.live); let hint = !!o.hint, t = 0, talking = true;
  const LV = `<span class="lv" aria-hidden="true">${"<i><\/i>".repeat(kb ? 8 : 9)}<\/span>`, SW = kb ? `<button type="button" class="lvs" role="switch" aria-checked="${live()}" aria-label="Live words">Live<i><\/i><\/button>` : "";
  T.draw = () => {
    if (T.end) return; const e = ecl(T.st === "work" ? "work" : T.st === "paused" ? "" : "live", kb ? 22 : 28), sw = SW.replace(/aria-checked="\w+"/, `aria-checked="${live()}"`);
    const mid = T.armed ? msg("Tap × again to discard") : T.st === "work" ? `${e}<span role="status">Writing<\/span>` : T.st === "paused" ? `${e}<span role="status">Paused<\/span>${sw}` : T.sec !== null ? `${e}<span role="status" style="font-variant-numeric:tabular-nums">0:${String(T.sec).padStart(2, "0")} left<\/span>${sw}` : hint ? `${e}${msg("Listening", "You can type too")}` : still() ? `${e}<span>Listening<\/span>${sw}` : `${e}${LV}${sw}`;
    bar.cls(""); bar.put("m", mid, { ".lvs": () => { pref.live = !pref.live; if (pref.live) flush(); T.draw(); o.onlive?.(); } });
    bar.put("l", rd(ic(I.x), T.armed ? "Discard now" : "Discard", "x" + (T.armed ? " arm" : "")), { ".x": () => { if (T.st === "work") return; if (T.armed) return T.discard(); T.armed = true; T.draw(); L.after(3000, () => { T.armed = false; T.draw(); }); } });
    bar.put("r", T.st === "work" ? go_(ic(I.check, kb ? 22 : 25, 2.4), "ck", "wt") : rd(ic(T.st === "paused" ? I.play : I.pause), T.st === "paused" ? "Resume" : "Pause", "pz") + go_(ic(I.check, kb ? 22 : 25, 2.4), "ck"), { ".pz": () => { T.st = T.st === "paused" ? "rec" : "paused"; hint = false; T.draw(); o.on?.(T.st); }, ".ck": () => T.finish() });
    const c = $(".ck", bar.n); if (c) { c.setAttribute("aria-label", o.finish ?? "Finish"); c.title = "Finish"; c.disabled = T.st === "work"; c.style.opacity = T.st === "work" ? 0.5 : 1; }
  };
  const flush = () => { T.pend.splice(0).forEach((w) => ed.say(w)); };
  T.stop = () => { T.end = true; };
  T.discard = () => { T.stop(); ed.drop(); at.remove(); o.on?.("off"); o.done?.(null); };
  T.finish = async (why) => {
    if (T.st === "work") return; const was = T.pend.length; T.st = "work"; T.armed = false; T.draw(); o.on?.("work"); await L.wait(was || !live() ? 1000 : 420); if (T.end) return;
    if (T.pend.length) { ed.say(T.pend.splice(0).join(" "), at.nextElementSibling); } ed.settle(o.tint); at.remove(); T.stop(); o.on?.("off"); o.done?.(ed.text(), why);
  };
  L.every(90, () => { if (T.end) return; t += 0.09; const on = T.st === "rec" && !still(); $$(".lv i", bar.n).forEach((b, i) => (b.style.height = (on ? (o.lvl ? 4 + 19 * o.lvl(i) : talking ? 4 + 19 * Math.abs(Math.sin(t * (4.2 + i * 1.3) + i * 1.7)) * (0.4 + 0.6 * Math.random()) : 4 + 2 * Math.random()) : 4) + "px")); });
  if (T.sec !== null) L.every(1000, () => { if (T.end || T.st !== "rec") return; T.sec--; T.draw(); if (T.sec <= 0) T.finish("limit"); });
  (async () => {
    await L.wait(o.at ? o.at(0) : o.lead ?? 450); if (o.hint) L.after(2600, () => { hint = false; T.draw(); });
    for (let i = 0; i < words.length && !T.end; ) { if (T.st !== "rec") { await L.wait(120); if (T.st === "work") return; continue; } const w = words[i++]; if (live()) ed.say(w); else T.pend.push(w); o.word?.(i, words.length); await L.wait(o.at ? o.at(i) : 120 + w.length * 24); }
    talking = !!o.talk; if (!T.end) o.quiet?.(T);
  })();
  o.on?.("rec"); T.draw(); return T;
}

/* ---------- the Ownflow keyboard ---------- */
const ROWS = {
  en: ["qwertyuiop", "asdfghjkl", "zxcvbnm"], ru: ["йцукенгшщзх", "фывапролджэ", "ячсмитьбю"], num: ["1234567890", "-/:;()$&@\"", ".,?!'"], sym: ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"],
};
class Kbd {
  constructor(L, scr, ed, o = {}) {
    this.L = L; this.ed = ed; this.o = o; this.pg = "abc"; this.sh = false;
    this.n = el(`<div class="kb" role="group" aria-label="${o.apple ? "iPhone keyboard" : "Ownflow keyboard"}"><div class="body"><\/div><div class="glb"><button type="button" class="gb" aria-label="Next keyboard">${ic(I.globe, 27, 1.500)}<\/button><button type="button" aria-label="iPhone dictation">${ic(I.mic, 27, 1.500)}<\/button><\/div><\/div>`);
    scr.append(this.n); this.b = $(".body", this.n); $(".gb", this.n).onclick = () => o.onglobe?.();
    if (o.apple) this.n.prepend(el('<div style="height:44px;margin-bottom:8px"><\/div>')); else { const h = el("<div><\/div>"); this.n.prepend(h); this.bar = new Bar(h, "kbar"); }
    this.keys(); if (!o.apple) this.idle();
  }
  /* same bottom row on every page and in both languages */
  keys() {
    const W = SZ[size].kw ?? SZ[size].w, u = (W - 14 - 54) / 10, lang = pref.ru && !this.o.apple ? "ru" : "en", num = this.pg !== "abc", R = ROWS[num ? this.pg : lang], uw = lang === "ru" && !num ? (W - 14 - 60) / 11 : u;
    const k = (c, w, i) => `<button type="button" tabindex="-1" class="key" data-c="${esc(c)}" style="width:${w}px">${esc(this.sh && !num ? c.toUpperCase() : c)}${i !== undefined && lang === "en" && !num && !this.o.apple ? `<small>${(i + 1) % 10}<\/small>` : ""}<\/button>`, f = (a, h, w, l) => `<button type="button" class="key f ${a === "shift" && this.sh ? "on" : ""}" data-a="${a}" style="width:${w}px" aria-label="${l}">${h}<\/button>`;
    const w3 = num ? u * 1.4 + 2 : uw, side = lang === "ru" && !num ? uw : u * 1.35, lk = pref.lk && !this.o.apple;
    this.b.innerHTML = `<div class="keys"><div class="kr">${[...R[0]].map((c, i) => k(c, uw, i)).join("")}<\/div><div class="kr">${[...R[1]].map((c) => k(c, uw)).join("")}<\/div><div class="kr" style="justify-content:space-between">${num ? f("alt", this.pg === "num" ? "#+=" : "123", side, "More symbols") : f("shift", ic(this.sh ? I.shiftf : I.shift, 21, 1.700), side, "Shift")}<span class="kr">${[...R[2]].map((c) => k(c, w3)).join("")}<\/span>${f("del", ic(I.del, 23, 1.700), side, "Delete")}<\/div><div class="kr">${f("num", num ? (lang === "ru" ? "АБВ" : "ABC") : "123", 44, num ? "Letters" : "Numbers")}${size === "s" ? f("globe", ic(I.globe, 21, 1.600), 40, "Next keyboard") : ""}${pref.emo && !this.o.apple ? f("emo", ic(I.smile, 23, 1.7), 40, "Emoji") : ""}${lk ? f("lang", lang === "ru" ? "RU" : "EN", 40, "Switch language") : ""}<button type="button" class="key sp" data-c=" ">${lang === "ru" ? "пробел" : "space"}<\/button>${this.o.apple || (size === "s" && lk && pref.emo) ? "" : k(".", u)}${f("ret", this.o.ret ?? "return", 60, this.o.ret ?? "Return")}<\/div><\/div>`;
    this.b.onpointerdown = (e) => { if (e.target.closest(".key")) e.preventDefault(); };
    this.b.onclick = (e) => { const q = e.target.closest(".key"); if (q) this.tap(q.dataset.c, q.dataset.a); };
  }
  tap(c, a) {
    this.o.onkey?.(); this.noUndo();
    if (c !== undefined) { this.ed.put(this.sh && this.pg === "abc" ? c.toUpperCase() : c, "t"); if (this.sh) { this.sh = false; this.keys(); } this.suggest(); return; }
    if (a === "emo") return this.emoji(); if (a === "del") { this.ed.back(); this.suggest(); } else if (a === "ret") this.o.onret ? this.o.onret() : this.ed.put("\n", "t"); else if (a === "globe") this.o.onglobe?.();
    else { if (a === "shift") this.sh = !this.sh; if (a === "num") this.pg = this.pg === "abc" ? "num" : "abc"; if (a === "alt") this.pg = this.pg === "num" ? "sym" : "num"; if (a === "lang") pref.ru = !pref.ru; this.keys(); }
  }
  /* word suggestions borrow the middle while a word is being typed; Rewrite keeps its left edge as a pencil */
  suggest() {
    if (!this.o.words2 || this.T || this.o.rewrite === false) return; const w = this.ed.text().match(/[\p{L}’]+$/u)?.[0] ?? "", hit2 = w.length > 1 ? this.o.words2.filter((x) => x.toLowerCase().startsWith(w.toLowerCase()) && x.toLowerCase() !== w.toLowerCase()).slice(0, 2) : []; if (size === "s" && hit2.join("").length > 13) hit2.pop();
    if (!hit2.length) return this.idle(); this.bar.put("m", `<button type="button" class="rd rw" aria-label="Rewrite" title="Rewrite" style="padding:0 11px">${ic(I.pen, 19)}<\/button><span class="sg">${hit2.map((x) => `<button type="button" data-w="${x}">${x}<\/button>`).join("")}<\/span>`, { ".rw": () => (this.o.onrewrite ?? (() => this.rewrite()))() });
    $$("[data-w]", this.bar.n).forEach((b) => (b.onclick = () => { for (let i = 0; i < w.length; i++) this.ed.back(); this.ed.put(b.dataset.w + " ", "t"); this.idle(); }));
  }
  /* a drawn finger types, so the design can show typing and talking at once */
  async type(t) { for (const c of t) { const q = $$(".key", this.b).find((n) => n.dataset.c === c.toLowerCase()); q?.classList.add("dn"); this.ed.put(c, "t"); await this.L.wait(120); q?.classList.remove("dn"); await this.L.wait(45); } }
  noUndo() { if (this.undo) { this.undo = null; this.ed.forget(); $(".undo", this.n)?.remove(); this.bar.k.m = ""; } }
  idle(undo) {
    this.T = null; this.undo = undo ?? null; this.bar.cls("idle"); const rw = this.o.rewrite !== false;
    this.bar.put("l", rd(ic(I.more), "More", "mo"), { ".mo": () => this.more() });
    this.bar.put("m", (rw ? `<button type="button" class="rd rw">${ic(I.pen, 19)}Rewrite<\/button>` : "") + (undo ? `<button type="button" class="rd undo">Undo<\/button>` : ""), { ".rw": () => (this.o.onrewrite ?? (() => this.rewrite()))(), ".undo": () => { undo(); this.idle(); } });
    this.bar.put("r", this.dict(), { ".main": () => this.start() });
  }
  dict() { return go_(`${ecl("idle", 21)}Dictate`, "main", "dict"); }
  start(o = {}) {
    if ($(".pan", this.b)) this.keys(); this.ed.forget(); if (this.o.ontap?.()) return;
    this.T = take(this.L, this.bar, this.ed, { kb: 1, words: this.o.words, at: this.o.at, lvl: this.o.lvl, hint: !this.seen, finish: "Finish and insert", ...o, on: (s) => { mic(this.n, s === "rec" || s === "paused"); this.o.on?.(s); }, onlive: this.o.onlive,
      done: (t, why) => { if (t === null) this.idle(); else if (why === "limit") this.say({ t: "Stopped at 5 minutes", s: "Your words are in", b: "Go on", f: () => this.start({ sec: null }), w: 0 }); else { this.idle(() => this.ed.drop(".last")); this.L.after(6000, () => this.noUndo()); } this.o.done?.(t); } });
    this.seen = true; return this.T;
  }
  /* one pattern for every message: line in the middle, the fix on the right, × on the left */
  say(e) {
    if ($(".pan", this.b) && !e.keep) this.keys(); this.bar.cls("");
    this.bar.put("l", rd(ic(I.x), "Close", "cl"), { ".cl": () => (e.x ?? (() => { this.keys(); this.idle(); }))() });
    this.bar.put("m", msg(e.t, e.s, e.w ?? 1)); this.bar.put("r", e.b ? go_(e.b) : e.b === "" ? "" : this.dict(), { ".main": e.f ?? (() => { this.keys(); this.idle(); }) });
  }
  /* emoji: ABC and delete stay in the bottom row, the bar doesn't change */
  emoji(cat = 0) {
    const C = [["Recent", "🕘", "😂 👍 ❤️ 🙏 🎉 😊 🔥 👀 ✅ 🙌 😅 🤝 ☕️ 🚪 💡 🎬 🥳 😍 👏 💪 🌙"], ["Faces", "😀", "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤔 🤗 🤫 😐 😌 😴 😎 🥳 😢 😭 😡"], ["Hands", "👋", "👋 🤚 ✋ 👌 🤌 ✌️ 🤞 🤟 🤘 👈 👉 👆 👇 👍 👎 ✊ 👊 👏 🙌 🤝 🙏"], ["Nature", "🐻", "🐶 🐱 🐻 🐼 🦊 🐸 🐝 🦋 🌱 🌳 🌸 🌞 🌙 ⭐️ 🌧 ❄️"], ["Food", "🍎", "🍎 🍋 🍓 🥑 🥐 🧀 🍕 🍜 🍣 🍰 ☕️ 🍵 🍷 🥂"], ["Things", "💡", "💡 📎 📌 📅 🎧 🎤 📷 💻 📱 🔑 🚪 🎬 🎁 🎈"], ["Signs", "❤️", "❤️ 🧡 💛 💚 💙 💜 ✅ ❌ ❗️ ❓ ➕ 🔔 🏁"]];
    this.b.innerHTML = `<div class="keys"><div class="emo" role="group" aria-label="${C[cat][0]}">${C[cat][2].split(" ").map((e) => `<button type="button" data-e="${e}">${e}<\/button>`).join("")}<\/div><div class="kr"><button type="button" class="key f" data-a="abc" style="width:44px" aria-label="Letters">${pref.ru ? "АБВ" : "ABC"}<\/button><div class="ecat" role="tablist">${C.map((c, i) => `<button type="button" role="tab" aria-selected="${i === cat}" aria-label="${c[0]}" data-i="${i}">${c[1]}<\/button>`).join("")}<\/div><button type="button" class="key f" data-a="del" style="width:60px" aria-label="Delete">${ic(I.del, 23, 1.7)}<\/button><\/div><\/div>`;
    this.b.onclick = (e) => { const t = e.target.closest("button"); if (!t) return; if (t.dataset.e) { this.noUndo(); this.ed.put(t.dataset.e, "t"); } else if (t.dataset.i) this.emoji(+t.dataset.i); else if (t.dataset.a === "del") this.ed.back(); else this.keys(); };
  }
  panel(h, title, back) {
    this.b.innerHTML = `<div class="pan in">${h}<\/div>`; this.bar.cls("idle"); this.bar.put("l", rd(ic(I.kb, 25, 1.700), "Back to the keys", "bk"), { ".bk": back ?? (() => { this.keys(); this.idle(); }) });
    this.bar.put("m", `<span role="heading" aria-level="2">${title}<\/span>`); this.bar.put("r", this.dict(), { ".main": () => this.start() }); return $(".pan", this.b);
  }
  more(warm = this.o.warm) {
    const p = this.panel(`<div class="gp"><div><span>Letters<\/span><span class="seg" role="group" aria-label="Letters"><button type="button" aria-pressed="${!pref.ru}" data-en>English<\/button><button type="button" aria-pressed="${pref.ru}" data-ru>Русский<\/button><\/span><\/div><div><span id="lk">Language key<\/span><button type="button" class="sw" role="switch" aria-checked="${pref.lk}" aria-label="Language key"><\/button><\/div><button type="button" data-sn><span>Snippets<\/span>${ic(I.next, 18)}<\/button>${warm ? '<div><span>Microphone is on<small>Turns off in 4 min<\/small><\/span><button type="button" class="rd" data-off>Turn off<\/button><\/div>' : ""}<\/div>`, "More");
    $("[data-en]", p).onclick = () => { pref.ru = false; this.more(); }; $("[data-ru]", p).onclick = () => { pref.ru = true; this.more(); }; $(".sw", p).onclick = () => { pref.lk = !pref.lk; this.more(); }; $("[data-sn]", p).onclick = () => this.snippets();
    const off = $("[data-off]", p); if (off) off.onclick = () => { this.o.warm = false; mic(this.n, false); this.more(); };
  }
  snippets() {
    const S = [["Sign-off", "Best, Sam"], ["Studio address", "14 Mill Lane, second floor, blue door"], ["Directions", "Take the side door on Mill Lane, go up one floor, and ring the bell marked Studio. If nobody answers, call me and I’ll come down. The lift is on the left."]];
    const p = this.panel(`<div class="gp">${S.map((s, i) => `<button type="button" data-i="${i}"><span>${s[0]}<small>${s[1]}<\/small><\/span><\/button>`).join("")}<\/div>`, "Snippets", () => { this.keys(); this.idle(); });
    const put = (t) => { this.ed.forget(); this.ed.say(t); this.ed.settle(); this.keys(); this.idle(() => this.ed.drop(".last")); this.L.after(6000, () => this.noUndo()); };
    $$("[data-i]", p).forEach((b) => (b.onclick = () => { const s = S[b.dataset.i]; if (s[1].length < 60) return put(s[1]); this.panel(`<div class="rwt">${s[1]}<\/div>`, s[0], () => this.snippets()); this.bar.put("r", go_("Insert"), { ".main": () => put(s[1]) }); }));
  }
  /* Rewrite: the whole message, clean result first, changes on request */
  rewrite(style = "Improve", o = {}) {
    const D = this.o.rw ?? RW, src = D.src; let orig = false; const run = (this.run = {}); this.style = style;
    const close = () => { this.run = null; this.ed.n.classList.remove("sel"); this.keys(); this.idle(); };
    this.b.innerHTML = `<div class="pan in"><div class="rwt dim"><\/div><div class="chips" role="group" aria-label="Style">${Object.keys(D.out).map((k) => `<button type="button" aria-pressed="${k === style}" data-k="${k}">${k}<\/button>`).join("")}<\/div><\/div>`;
    const p = $(".pan", this.b), t = $(".rwt", p); $$("[data-k]", p).forEach((b) => (b.onclick = () => this.rewrite(b.dataset.k)));
    const fit = () => { p.style.height = size === "land" ? 146 : Math.min(size === "s" ? 270 : 390, Math.max(204, t.scrollHeight + 56)) + "px"; const f = () => t.classList.toggle("fade", t.scrollHeight - t.clientHeight - t.scrollTop > 6); f(); t.onscroll = f; setTimeout(f, 280); };
    t.textContent = src; fit(); this.bar.cls(""); this.bar.put("l", rd(ic(I.x), "Cancel", "cl"), { ".cl": close });
    if (o.fail) { this.say({ ...o.fail, keep: 1, x: close, f: o.fail.f ?? (() => this.rewrite(style)) }); return; }
    const wait = (n) => this.bar.put("m", `${ecl("work", 22)}${msg({ Improve: "Improving", Shorter: "Making it shorter", Formal: "Making it formal", Friendly: "Making it friendly" }[style], n)}`); wait(D.long ? "Part 1 of 3" : ""); this.bar.put("r", "");
    if (D.long) { this.L.after(700, () => this.run === run && wait("Part 2 of 3")); this.L.after(1400, () => this.run === run && wait("Part 3 of 3")); }
    if (o.hold) return; const done = () => {
      if (this.run !== run) return; const out = D.out[style];
      const show = () => { t.classList.remove("dim"); t.innerHTML = orig ? esc(src) : out.replace(/\[([^\]>]*)>([^\]]*)\]/g, (_, a, b) => `<mark role="button" tabindex="0" data-a="${a}" data-b="${b}">${a}<\/mark>`); $$("mark", t).forEach((m) => (m.onclick = () => pop(m))); fit(); head(); };
      const head = () => { const c = $$("mark:not(.old)", t).length; this.bar.put("m", `<span class="msg" role="status"><b>Whole message<\/b><small>${orig ? "Before" : c ? c + (c === 1 ? " change" : " changes") : "Rewritten"}<\/small><\/span><button type="button" class="rd ob" style="margin-left:auto;font-weight:500">${orig ? "New" : "Before"}<\/button>`, { ".ob": () => { keep(); orig = !orig; show(); restore(); } }); };
      let kept = []; const keep = () => { if (!orig) kept = $$("mark", t).map((m) => m.classList.contains("old")); }, restore = () => { if (!orig) $$("mark", t).forEach((m, i) => kept[i] && flip(m)); }, flip = (m) => { const old = m.classList.toggle("old"); m.textContent = old ? m.dataset.b : m.dataset.a; head(); };
      const pop = (m) => { $(".wpop", p)?.remove(); const old = m.classList.contains("old"), q = el(`<div class="wpop in"><span>${old ? "Suggested" : "Was"} “${old ? m.dataset.a : m.dataset.b}”<\/span><button type="button">${old ? "Use it" : "Keep mine"}<\/button><\/div>`); p.style.position = "relative"; p.append(q); const a = m.getBoundingClientRect(), b = p.getBoundingClientRect(), z = b.width / p.offsetWidth; q.style.left = Math.max(8, Math.min(p.offsetWidth - q.offsetWidth - 8, (a.left - b.left) / z - 30)) + "px"; q.style.top = Math.min(p.offsetHeight - 50, (a.bottom - b.top) / z + 5) + "px"; $("button", q).onclick = () => { flip(m); q.remove(); }; t.addEventListener("click", (e) => e.target !== m && q.remove(), { once: true, capture: true }); };
      show(); this.bar.put("r", go_("Replace"), { ".main": () => { if (orig) { orig = false; show(); restore(); } const v = t.textContent, was = this.ed.text(); this.run = null; this.ed.n.classList.remove("sel"); this.ed.clear(); this.ed.put(v, "t"); this.keys(); this.idle(() => { this.ed.clear(); this.ed.put(was, "t"); }); this.L.after(10000, () => this.noUndo()); this.o.replaced?.(); } }); if (o.tap) this.L.after(500, () => pop($$("mark", t)[1]));
    }; this.L.after(o.now ? 60 : D.long ? 2100 : 1100, done);
  }
  consent(next) { this.b.innerHTML = `<div class="pan in"><div class="rwt" style="font-size:16px">Your text goes to Ownflow’s server and on to Groq, a model provider. The new text comes back here. Ownflow doesn’t store it.<br><br>Nothing is sent until you tap Continue, and nothing changes until you tap Replace.<\/div><\/div>`; this.bar.cls(""); this.bar.put("l", rd(ic(I.x), "Not now", "cl"), { ".cl": () => { this.keys(); this.idle(); } }); this.bar.put("m", msg("Rewrite uses the cloud")); this.bar.put("r", go_("Continue"), { ".main": next }); }
}
const mic = (n, on) => n.closest(".scr")?.classList.toggle("mic", on);

