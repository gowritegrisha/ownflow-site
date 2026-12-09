/* Ownflow home page: the demo engine. Scripted words only: no microphone, no network, nothing stored.
   Every control answers at once, a drawn field or key responds, real controls take canned words at speaking
   speed, by pointer or keyboard, with a live region and Reduce Motion. */
var OF = (function () {
  'use strict';
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var A = {};
  A.reduced = function () { return RM.matches || A.instant === true; };
  A.$ = function (s, r) { return (r || document).querySelector(s); };
  A.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  A.esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  A.mmss = function (s) { return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  A.typing = function (el) { return !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|range|submit)$/.test(el.type)) || el.isContentEditable); };
  A.later = function (ms, fn) { if (A.reduced()) { fn(); return 0; } return setTimeout(fn, ms); };
  A.say = function (el, text) { if (!el) return; el.textContent = ''; setTimeout(function () { el.textContent = text; }, 40); };
  A.cap = function (s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; };

  /* ---------- scripted content ---------- */
  // Mail draft to Jordan. Each word is [what you say, what lands]; '' means the cleanup drops it.
  A.TAKES = [
    { end: '.', w: [['so', ''], ['um', ''], ['I', 'I'], ['moved', 'moved'], ['the', 'the'], ['review', 'review'], ['to', 'to'], ['uh', ''], ['Thursday', 'Thursday'], ['at', 'at'], ['ten', 'ten'], ['and', 'and'], ['added', 'added'], ['the', ''], ['the', 'the'], ['budget', 'budget'], ['sheet', 'sheet']] },
    { end: '?', w: [['um', ''], ['can', 'can'], ['we', 'we'], ['push', 'push'], ['the', 'the'], ['launch', 'launch'], ['to', 'to'], ['Thursday', 'Thursday'], ['if', 'if'], ['the', ''], ['the', 'the'], ['copy', 'copy'], ['is', 'is'], ['locked', 'locked']] },
    { end: '.', w: [['oh', ''], ['and', ''], ['reminder', 'reminder:'], ['book', 'book'], ['the', 'the'], ['room', 'room'], ['for', 'for'], ['the', 'the'], ['hiring', 'hiring'], ['plan', 'plan'], ['call', 'call']] }
  ];
  A.RAW = 'so um I moved the review to uh Thursday at ten and added the the budget sheet';
  A.CLEAN = 'I moved the review to Thursday at ten and added the budget sheet.';
  A.LONG = 'Thanks for the notes, I went through all of them last night and I think that most of them make sense, so I moved the review to Thursday at ten so that we have enough time to look at everything properly.';
  A.MODES = {
    fix: 'Thanks for the notes. I went through all of them last night, and most of them make sense, so I moved the review to Thursday at ten so that we have enough time to look at everything properly.',
    shorter: 'Thanks for the notes; most of them make sense. I moved the review to Thursday at ten so we have time for all of them.',
    formal: 'Thank you for your notes. Having reviewed them, I agree with most of your points, and I have moved the review to Thursday at 10:00 so that we can discuss them properly.',
    friendly: 'Thanks so much for the notes! Most of them make sense to me, so I pushed the review to Thursday at ten to give us time to go through everything.'
  };
  A.MODE_NAMES = { fix: 'Fix', shorter: 'Shorter', formal: 'Formal', friendly: 'Friendly' };
  A.words = function (t) { return t.split(/\s+/).filter(Boolean).length; };
  // The "Hiring plan" call at 15:30 with Priya and Marco (the capture script)
  A.LINES = [
    { who: 'Priya', t: 'Can you walk us through the hiring plan for next quarter?' },
    { who: 'Me', t: 'We want two engineers and one designer. The designer starts first.' },
    { who: 'Marco', t: 'The short version is that we are two engineers short for the second half.' },
    { who: 'Priya', t: 'Can we fund both roles if the launch moves to April?' },
    { who: 'Me', t: 'Yes, if we pause the contractor work in March.' },
    { who: 'Marco', t: 'I’ll send the contractor rates by Friday.' },
    { who: 'Me', t: 'Then we decide on Monday.' }
  ];
  A.NOTE = 'Ask Marco for the contractor rates before Friday.';
  A.notes = function (h) {
    var d = [], n = [], o = [];
    if (h >= 2) d.push('Two engineers and one designer. The designer starts first.');
    if (h >= 5) d.push('Pause the contractor work in March if the launch moves to April.');
    if (h >= 6) n.push('Marco sends the contractor rates by Friday.');
    if (h >= 7) n.push('Decide on Monday.');
    if (h === 1) o.push('The hiring plan for next quarter.');
    if (h === 4) o.push('Can both roles be funded if the launch moves to April?');
    return { decisions: d, next: n, open: o };
  };
  A.notesHTML = function (h, cls) {
    var r = A.notes(h), out = '';
    function sec(t, l) { return l.length ? '<p class="' + cls + '-h">' + t + '</p><ul class="' + cls + '-ul">' + l.map(function (x) { return '<li>' + A.esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
    out = sec('Decisions', r.decisions) + sec('Next steps', r.next) + sec('Open questions', r.open);
    return out || '<p class="' + cls + '-empty">Nothing was said while it recorded, so there are no notes.</p>';
  };
  // Next steps: what the agent lines up from your own words
  A.FOLLOWUP = 'Hi Priya and Marco, thanks for today. We agreed on two engineers and one designer, and the designer starts first. If the launch moves to April, I’ll pause the contractor work in March. Marco, thanks for sending the contractor rates by Friday. We decide on Monday.';
  A.STEPS = [
    { kind: 'You promised', text: 'Decide on the hiring plan with Priya and Marco on Monday.', from: 'From “Hiring plan”, today, 21:40 into the call', act: 'Done' },
    { kind: 'You promised', text: 'Pause the contractor work in March if the launch moves to April.', from: 'From “Hiring plan”, today, 14:05 into the call', act: 'Done' },
    { kind: 'Follow-up draft', text: 'The follow-up to Priya and Marco is ready.', from: 'Written from your notes and your own lines', act: 'Copy', body: A.FOLLOWUP }
  ];
  // Anna's thread on the iPhone. The keyboard writes the words into the field as you speak.
  A.ANNA_TYPED = 'Can we move the call to';
  A.ANNA_SAID = ['um', 'four', 'tomorrow', 'instead', 'I’m', 'in', 'a', 'review', 'until', 'three'];
  A.ANNA_FINAL = 'four tomorrow instead? I’m in a review until three.';

  /* ---------- moving bars ---------- */
  function Bars(els) { this.els = els; this.base = els.map(function (i) { return parseFloat(i.style.height) || 8; }); this.t = 0; }
  Bars.prototype.on = function () {
    var self = this;
    if (this.t || A.reduced()) return;
    this.t = setInterval(function () {
      self.els.forEach(function (i, n) { i.style.height = Math.max(3, Math.round(self.base[n] * (0.35 + Math.random() * 0.9))) + 'px'; });
    }, 90);
  };
  Bars.prototype.off = function () {
    clearInterval(this.t); this.t = 0;
    var self = this;
    this.els.forEach(function (i, n) { i.style.height = self.base[n] + 'px'; });
  };
  A.Bars = Bars;

  /* ---------- a dictation: hold, words at speaking speed, let go, the cleaned text lands ---------- */
  // o: onStart(), onWords(words) with words = [[said, kept]...] so far in this hold,
  //    onBusy(), onLand(text, words, takeDone), onCancel(), onNothing(), onEmpty(), onTick(secs)
  function Dictation(o) { this.o = o; this.takes = o.takes || A.TAKES; this.take = 0; this.i = 0; this.s = 0; this.state = 'idle'; this.secs = 0; this.rev = 0; this.tick = 0; }
  Dictation.prototype.press = function () {
    if (this.state !== 'idle') return false;
    if (this.take >= this.takes.length) { if (this.o.onEmpty) this.o.onEmpty(); return false; }
    var self = this, n = this.takes[this.take].w.length;
    this.state = 'rec'; this.s = this.i; this.secs = 0;
    if (this.o.onStart) this.o.onStart();
    this.tick = setInterval(function () { self.secs++; if (self.o.onTick) self.o.onTick(self.secs); }, 1000);
    if (A.reduced()) { this.i = n; this.emit(); }
    else {
      this.i++; this.emit();
      this.rev = setInterval(function () { if (self.i < n) { self.i++; self.emit(); } else clearInterval(self.rev); }, 380);
    }
    return true;
  };
  Dictation.prototype.emit = function () { if (this.o.onWords) this.o.onWords(this.takes[this.take].w.slice(this.s, this.i)); };
  Dictation.prototype.stopClocks = function () { clearInterval(this.rev); clearInterval(this.tick); this.rev = this.tick = 0; };
  Dictation.prototype.release = function () {
    if (this.state !== 'rec') return;
    this.stopClocks();
    var self = this, t = this.takes[this.take], words = t.w.slice(this.s, this.i);
    if (!words.length) { this.state = 'idle'; if (this.o.onNothing) this.o.onNothing(); return; }
    this.state = 'busy';
    if (this.o.onBusy) this.o.onBusy();
    A.later(650, function () {
      var kept = words.map(function (p) { return p[1]; }).filter(Boolean);
      var done = self.i >= t.w.length;
      var text = kept.join(' ');
      if (self.s === 0) text = A.cap(text);
      if (done) text += t.end;
      if (done) { self.take++; self.i = 0; }
      self.state = 'idle';
      if (self.o.onLand) self.o.onLand(text, words, done);
    });
  };
  Dictation.prototype.finish = Dictation.prototype.release;
  Dictation.prototype.cancel = function () {
    if (this.state !== 'rec') return;
    this.stopClocks(); this.i = this.s; this.state = 'idle';
    if (this.o.onCancel) this.o.onCancel();
  };
  Dictation.prototype.reset = function () { this.stopClocks(); this.take = 0; this.i = 0; this.s = 0; this.state = 'idle'; };
  A.Dictation = Dictation;
  // "You say" line: fillers struck through after cleanup
  A.saidHTML = function (words, struck) {
    return words.map(function (p, n) {
      if (struck && !p[1]) return '<s>' + A.esc(p[0]) + '</s>';
      if (!struck && n === words.length - 1) return '<b>' + A.esc(p[0]) + '</b>';
      return A.esc(p[0]);
    }).join(' ');
  };

  /* ---------- hold a drawn key or button with the pointer, Space or Enter ---------- */
  A.hold = function (el, down, up) {
    var on = false;
    function d(e) { if (on) return; on = true; el.classList.add('down'); el.setAttribute('aria-pressed', 'true'); down(e); }
    function u(e) { if (!on) return; on = false; el.classList.remove('down'); el.setAttribute('aria-pressed', 'false'); up(e); }
    el.addEventListener('pointerdown', function (e) { if (e.button !== 0) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) {} d(e); });
    el.addEventListener('pointerup', u);
    el.addEventListener('pointercancel', u);
    el.addEventListener('lostpointercapture', u);
    el.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !e.altKey) { e.preventDefault(); d(e); } });
    el.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); u(e); } });
    el.addEventListener('blur', u);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return { release: u };
  };

  /* ---------- the real shortcuts act on the demo most in view ---------- */
  var regs = [], held = null;
  var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { regs.forEach(function (r) { if (r.el === e.target) r.ratio = e.isIntersecting ? e.intersectionRatio : 0; }); });
  }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] }) : null;
  A.shortcut = function (el, combo, down, up) {
    var r = { el: el, combo: combo, down: down, up: up, ratio: io ? 0 : 1 };
    regs.push(r); if (io) io.observe(el);
  };
  function active(combo) {
    var best = null;
    regs.forEach(function (r) { if (r.combo === combo && r.ratio >= 0.2 && (!best || r.ratio > best.ratio)) best = r; });
    return best;
  }
  document.addEventListener('keydown', function (e) {
    if (A.typing(e.target)) return;
    var r;
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'Space') {
      r = active('opt-space'); if (!r) return;
      e.preventDefault(); if (e.repeat || held) return;
      held = r; r.down(e);
    } else if (e.altKey && e.ctrlKey && !e.metaKey && e.code === 'KeyR') {
      r = active('ctrl-opt-r'); if (!r) return;
      e.preventDefault(); if (!e.repeat) r.down(e);
    }
  });
  function letGo() { if (held) { var h = held; held = null; if (h.up) h.up(); } }
  document.addEventListener('keyup', function (e) { if (held && (e.code === 'Space' || e.key === 'Alt')) { e.preventDefault(); letGo(); } });
  window.addEventListener('blur', letGo);

  /* ---------- before / after you drag (observation 7) ---------- */
  // root has --cut; .cmp-handle is role=slider. Pointer anywhere on root, arrows, Home and End.
  A.slider = function (root, start, describe) {
    var h = A.$('.cmp-handle', root), pct = start == null ? 50 : start, drag = false;
    function set(p) {
      pct = Math.max(0, Math.min(100, p));
      root.style.setProperty('--cut', pct + '%');
      h.setAttribute('aria-valuenow', String(Math.round(pct)));
      if (describe) h.setAttribute('aria-valuetext', describe(pct));
    }
    function at(e) { var b = root.getBoundingClientRect(); set((e.clientX - b.left) / b.width * 100); }
    root.addEventListener('pointerdown', function (e) { if (e.button !== 0 || e.target.closest('button:not(.cmp-handle),a')) return; drag = true; try { root.setPointerCapture(e.pointerId); } catch (x) {} at(e); h.focus({ preventScroll: true }); root.classList.add('dragging'); });
    root.addEventListener('pointermove', function (e) { if (drag) at(e); });
    function end() { drag = false; root.classList.remove('dragging'); }
    root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
    h.addEventListener('keydown', function (e) {
      var k = e.key, step = e.shiftKey ? 20 : 5;
      if (k === 'ArrowLeft' || k === 'ArrowDown') set(pct - step);
      else if (k === 'ArrowRight' || k === 'ArrowUp') set(pct + step);
      else if (k === 'Home') set(0);
      else if (k === 'End') set(100);
      else return;
      e.preventDefault();
    });
    set(pct);
    return { set: set };
  };

  /* ---------- sign-up: Google, or email and password with a confirmed address ---------- */
  A.signup = function (root) {
    var form = A.$('form', root), em = A.$('input[type=email]', root), pw = A.$('input[type=password]', root);
    var live = A.$('.su-live', root), sent = A.$('.su-sent', root), again = A.$('.su-again', root), back = A.$('.su-back', root);
    var g = A.$('.su-google', root), gnote = A.$('.su-gnote', root), cd = 0, left = 0;
    function err(input, msg) {
      var box = A.$('#' + input.getAttribute('aria-describedby').split(' ')[0], root);
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      box.hidden = !msg; A.$('span', box).textContent = msg || '';
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = true, v = em.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { err(em, v ? 'Check the email address. It needs an @ and a domain, like sam@example.com.' : 'Enter your email address.'); ok = false; } else err(em, '');
      if (pw.value.length < 8) { err(pw, 'Use at least 8 characters.'); ok = false; } else err(pw, '');
      if (!ok) { (em.getAttribute('aria-invalid') === 'true' ? em : pw).focus(); return; }
      A.$('.su-addr', root).textContent = v;
      root.classList.add('is-sent'); sent.hidden = false; form.hidden = true;
      var hd = A.$('.su-sent h3', root); hd.setAttribute('tabindex', '-1'); hd.focus();
      A.say(live, 'Check your email. We sent a link to ' + v + '.');
    });
    em.addEventListener('input', function () { if (em.getAttribute('aria-invalid') === 'true') err(em, ''); });
    pw.addEventListener('input', function () { if (pw.getAttribute('aria-invalid') === 'true' && pw.value.length >= 8) err(pw, ''); });
    var eye = A.$('.su-eye', root);
    if (eye) eye.addEventListener('click', function () { var show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; eye.textContent = show ? 'Hide' : 'Show'; eye.setAttribute('aria-pressed', String(show)); });
    again.addEventListener('click', function () {
      if (left > 0) return;
      left = 60; again.disabled = true;
      A.say(live, 'Sent again. Check your spam folder too.');
      function t() { again.textContent = left > 0 ? 'You can send another in ' + A.mmss(left) : 'Send it again'; if (left <= 0) { again.disabled = false; clearInterval(cd); } left--; }
      t(); cd = setInterval(t, 1000);
    });
    back.addEventListener('click', function () { form.hidden = false; sent.hidden = true; root.classList.remove('is-sent'); em.focus(); });
    g.addEventListener('click', function () { gnote.hidden = false; A.say(live, gnote.textContent); });
  };

  /* ---------- a recorded meeting: lines arrive about every 2.6 s ---------- */
  // o: onLine(line, index, at), onTick(secs), onPhase(phase), onDone(heard)
  function Meeting(o) { this.o = o; this.phase = 'before'; this.heard = 0; this.secs = 0; this.t = 0; this.n = 0; }
  Meeting.prototype.set = function (p) { this.phase = p; if (this.o.onPhase) this.o.onPhase(p); };
  Meeting.prototype.line = function () {
    if (this.heard >= A.LINES.length) return;
    var L = A.LINES[this.heard], at = A.mmss(this.secs);
    this.heard++;
    if (this.o.onLine) this.o.onLine(L, this.heard - 1, at);
  };
  Meeting.prototype.schedule = function () {
    var self = this;
    clearTimeout(this.n);
    if (this.heard >= A.LINES.length) return;
    this.n = setTimeout(function () { if (self.phase === 'live') { self.line(); self.schedule(); } }, this.heard === 0 ? 700 : 2600);
  };
  Meeting.prototype.record = function () {
    var self = this;
    if (this.phase === 'live') return;
    if (this.phase === 'done') { this.heard = 0; this.secs = 0; }
    this.set('live');
    clearInterval(this.t);
    this.t = setInterval(function () { self.secs++; if (self.o.onTick) self.o.onTick(self.secs); }, 1000);
    if (A.reduced()) { while (this.heard < A.LINES.length) this.line(); } else this.schedule();
  };
  Meeting.prototype.pause = function () {
    if (this.phase === 'live') { clearInterval(this.t); clearTimeout(this.n); this.set('paused'); }
    else if (this.phase === 'paused') this.record();
  };
  Meeting.prototype.stop = function () {
    var self = this;
    if (this.phase !== 'live' && this.phase !== 'paused') return;
    clearInterval(this.t); clearTimeout(this.n);
    this.set('busy');
    A.later(1100, function () { self.set('done'); if (self.o.onDone) self.o.onDone(self.heard); });
  };
  Meeting.prototype.jump = function (p) {
    // jump straight to a phase (step buttons, reduced motion, screenshots)
    clearInterval(this.t); clearTimeout(this.n);
    if (p === 'before') { this.heard = 0; this.secs = 0; this.set('before'); return; }
    if (p === 'live') { while (this.heard < 3) this.line(); this.secs = Math.max(this.secs, 14 * 60 + 5); this.phase = 'paused'; this.record(); return; }
    if (p === 'done') { while (this.heard < A.LINES.length) this.line(); this.secs = Math.max(this.secs, 32 * 60); this.set('done'); if (this.o.onDone) this.o.onDone(this.heard); }
  };
  A.Meeting = Meeting;

  /* ---------- a field that types itself until someone takes over (observation 3) ---------- */
  A.typer = function (el, text, cps, done) {
    var i = 0, t = 0, stopped = false;
    function put(v) { if (typeof el === 'function') el(v); else el.textContent = v; }
    if (A.reduced()) { put(text); if (done) done(); return { stop: function () {} }; }
    function step() { if (stopped) return; i++; put(text.slice(0, i)); if (i < text.length) t = setTimeout(step, 1000 / cps); else if (done) done(); }
    t = setTimeout(step, 1000 / cps);
    return { stop: function () { stopped = true; clearTimeout(t); } };
  };

  /* ---------- copy for real, say so either way ---------- */
  A.copy = function (text, cb) {
    function ok() { cb(true); }
    function no() { cb(false); }
    try { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, no); else no(); } catch (e) { no(); }
  };



  /* ---------- dictation into the Mail draft to Jordan ---------- */
  // root holds .d-text (the draft), optional .said (what you say), optional .pill, [data-hold] keys, .d-live
  A.mailDictation = function (root, o) {
    o = o || {};
    var text = A.$('.d-text', root), said = A.$('.said', root), tm = A.$('.pill .tm, .dpill .tm', root), live = A.$('.d-live', root);
    var keys = A.$$('[data-keys]', o.scope || root), bars = new A.Bars(A.$$('.pill .mb i, .dpill .mb i', root)), initial = text.innerHTML;
    function st(s, a, b) { if (o.onState) o.onState(s, a, b); }
    function sayLine(k, html) { if (said) said.innerHTML = '<span class="said-k">' + k + '</span> ' + html; }
    var D = new A.Dictation({
      takes: o.takes,
      onStart: function () { root.classList.add('rec'); root.classList.remove('busy', 'done'); if (tm) tm.textContent = '0:00'; bars.on(); sayLine('You say', '…'); A.say(live, 'Recording. Keep holding while the words come, then let go.'); st('rec'); },
      onTick: function (s) { if (tm) tm.textContent = A.mmss(s); },
      onWords: function (w) { sayLine('You say', A.saidHTML(w, false)); st('words', w); },
      onBusy: function () { root.classList.remove('rec'); root.classList.add('busy'); bars.off(); st('busy'); },
      onLand: function (t, w, done) {
        root.classList.remove('busy'); root.classList.add('done');
        A.$$('.fresh', text).forEach(function (f) { f.classList.remove('fresh'); });
        text.insertAdjacentHTML('beforeend', ' <span class="fresh">' + A.esc(t) + '</span>');
        sayLine('You said', A.saidHTML(w, true));
        A.say(live, 'In the draft: ' + t);
        st('land', t, w);
      },
      onCancel: function () { root.classList.remove('rec', 'busy'); bars.off(); sayLine('Cancelled', 'Nothing landed. Hold again to dictate.'); A.say(live, 'Cancelled. Nothing landed.'); st('cancel'); },
      onNothing: function () { root.classList.remove('rec'); bars.off(); sayLine('Too short', 'The words come while the keys are down. Hold a little longer.'); st('nothing'); },
      onEmpty: function () { sayLine('Done', 'That is the whole draft. Clear it to dictate again.'); A.say(live, 'The draft is finished. Clear it to dictate again.'); st('empty'); }
    });
    function down() { keys.forEach(function (k) { k.classList.add('keys-down'); }); D.press(); }
    function up() { keys.forEach(function (k) { k.classList.remove('keys-down'); }); D.release(); }
    A.$$('[data-hold]', root).forEach(function (k) { A.hold(k, function () { D.press(); }, function () { D.release(); }); });
    A.shortcut(o.scope || root, 'opt-space', down, up);
    return {
      D: D,
      reset: function () { D.reset(); bars.off(); text.innerHTML = initial; root.classList.remove('rec', 'busy', 'done'); if (said) said.innerHTML = said.getAttribute('data-empty') || ''; st('reset'); }
    };
  };

  /* ---------- Rewrite: select, Control+Option+R, pick a mode, replace ---------- */
  A.rewrite = function (root, o) {
    o = o || {};
    var sel = A.$('.sel', root), rw = A.$('.rw', root), prev = A.$('.rw-prev', rw), count = A.$('.rw-count', rw);
    var ok = A.$('.rw-acts .ok', rw), no = A.$('.rw-acts .no', rw), modes = A.$$('.rw-modes button', rw), live = A.$('.r-live', root);
    var keys = A.$$('[data-keys]', root), cur = A.LONG, pick = null, selected = false, t = 0;
    function st(s, a) { if (o.onState) o.onState(s, a); }
    // o.selectHint is what a screen reader hears when the sentence is selected; the default names the app's chord.
    var hint = o.selectHint || 'Sentence selected. Press Control, Option and R.';
    function select(on) { selected = on; sel.classList.toggle('on', on); sel.setAttribute('aria-pressed', String(on)); st(on ? 'selected' : 'idle'); if (on) A.say(live, hint); }
    function open() {
      root.classList.add('rw-open'); rw.hidden = false; rw.setAttribute('aria-hidden', 'false');
      modes.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); b.disabled = !selected; });
      ok.disabled = true; pick = null; count.textContent = '';
      if (!selected) { prev.className = 'rw-prev wait'; prev.textContent = 'Select some text first.'; A.say(live, 'Select some text first.'); st('nosel'); return; }
      prev.className = 'rw-prev wait'; prev.textContent = 'Pick how to rewrite it, or press 1 to 4.';
      A.say(live, 'Rewrite is open. Pick Fix, Shorter, Formal or Friendly.');
      st('open'); (modes[1] || modes[0]).focus();
    }
    // Hiding the panel while it holds focus would drop focus to the page, so the sentence takes it back.
    function close() {
      var had = rw.contains(document.activeElement);
      root.classList.remove('rw-open'); rw.setAttribute('aria-hidden', 'true');
      if (!o.keepOpen) rw.hidden = true;
      if (had) sel.focus();
    }
    function choose(m) {
      if (!selected) return;
      pick = m; clearTimeout(t);
      modes.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === m)); });
      prev.className = 'rw-prev wait'; prev.textContent = 'Writing…'; ok.disabled = true;
      t = A.later(320, function () {
        prev.className = 'rw-prev'; prev.textContent = A.MODES[m];
        count.textContent = A.words(cur) + ' → ' + A.words(A.MODES[m]) + ' words';
        ok.disabled = false; A.say(live, A.MODE_NAMES[m] + ': ' + A.MODES[m]); st('picked', m);
      });
    }
    function replace() {
      if (!pick) return;
      cur = A.MODES[pick]; sel.textContent = cur; sel.classList.add('fresh'); select(false); close();
      A.say(live, 'Replaced. ' + cur); st('replaced', pick);
    }
    sel.addEventListener('click', function () { select(!selected); });
    sel.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); select(!selected); } });
    modes.forEach(function (b) { b.addEventListener('click', function () { choose(b.getAttribute('data-mode')); }); });
    ok.addEventListener('click', replace);
    no.addEventListener('click', function () { close(); st(selected ? 'selected' : 'idle'); A.say(live, 'Closed. The sentence is as it was.'); });
    rw.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); no.click(); }
      var n = '1234'.indexOf(e.key); if (n >= 0 && modes[n]) { e.preventDefault(); choose(modes[n].getAttribute('data-mode')); }
    });
    function trigger() { keys.forEach(function (k) { k.classList.add('keys-down'); }); setTimeout(function () { keys.forEach(function (k) { k.classList.remove('keys-down'); }); }, 160); open(); }
    A.$$('[data-rw]', root).forEach(function (b) { b.addEventListener('click', trigger); });
    A.shortcut(o.scope || root, 'ctrl-opt-r', trigger);
    if (!o.keepOpen) rw.hidden = true;
    return {
      open: open, select: select, choose: choose, replace: replace,
      reset: function () { cur = A.LONG; sel.textContent = cur; sel.classList.remove('fresh'); select(false); close(); },
      text: function () { return cur; }
    };
  };

  /* ---------- the iPhone keyboard: the words go into Anna's field as you speak ---------- */
  // o: onState(state, text) for the page's own steps and live region. States: ready, rec, keys, busy, done, sent, cancel
  A.iphone = function (ph, o) {
    o = o || {};
    var val = A.$('.ph-val', ph), txt = A.$('.ph-text', ph), key = A.$('.ph-key', ph), fin = A.$('.ph-finish', ph), can = A.$('.ph-cancel', ph);
    var keysBtn = A.$('.ph-keysbtn', ph), send = A.$('.ph-send', ph), tm = A.$('.ph-ptop .t', ph), thread = A.$('.ph-thread', ph);
    var s1 = A.$('.ph-stage .s1', ph), s2 = A.$('.ph-stage .s2', ph);
    var bars = new A.Bars(A.$$('.ph-bars i', ph));
    var st = { state: 'ready', i: 0, secs: 0, rev: 0, tick: 0, base: A.ANNA_TYPED };
    function set(s, t) { st.state = s; ph.classList.remove('rec', 'busy', 'typing'); if (s === 'rec') ph.classList.add('rec'); if (s === 'busy') ph.classList.add('busy'); if (s === 'keys') ph.classList.add('rec', 'typing'); if (o.onState) o.onState(s, t); }
    function show(t, liveTail) {
      val.innerHTML = A.esc(t) + (liveTail ? ' <span class="live">' + A.esc(liveTail) + '</span>' : '');
      txt.classList.toggle('over', txt.scrollWidth > txt.clientWidth + 1);
      send.disabled = !(t || liveTail);
    }
    function words() { return A.ANNA_SAID.slice(0, st.i).join(' '); }
    function stop() { clearInterval(st.rev); clearInterval(st.tick); st.rev = st.tick = 0; bars.off(); }
    function start() {
      if (st.state === 'rec' || st.state === 'busy') return;
      if (st.state === 'done' || st.state === 'sent') { st.base = A.ANNA_TYPED; show(st.base); }
      st.i = 0; st.secs = 0; tm.textContent = '0:00';
      set('rec'); bars.on();
      st.tick = setInterval(function () { st.secs++; tm.textContent = A.mmss(st.secs); }, 1000);
      if (A.reduced()) { st.i = A.ANNA_SAID.length; show(st.base, words()); }
      else st.rev = setInterval(function () { if (st.state !== 'rec') return; if (st.i < A.ANNA_SAID.length) { st.i++; show(st.base, words()); } else clearInterval(st.rev); }, 380);
    }
    function finish() {
      if (st.state !== 'rec' && st.state !== 'keys') return;
      stop();
      if (!st.i) { set('ready'); show(st.base); return; }
      set('busy'); s1.classList.add('on'); s2.classList.remove('on');
      A.later(700, function () {
        s2.classList.add('on');
        A.later(700, function () {
          s1.classList.remove('on'); s2.classList.remove('on');
          var full = st.i >= A.ANNA_SAID.length;
          var out = full ? A.ANNA_FINAL : A.ANNA_SAID.slice(0, st.i).filter(function (w) { return w !== 'um'; }).join(' ');
          st.base = A.ANNA_TYPED + ' ' + out; show(st.base);
          set('done', st.base);
        });
      });
    }
    function cancel() { if (st.state !== 'rec' && st.state !== 'keys') return; stop(); st.i = 0; show(st.base); set('cancel'); set('ready'); }
    key.addEventListener('click', start);
    fin.addEventListener('click', finish);
    can.addEventListener('click', cancel);
    keysBtn.addEventListener('click', function () { if (st.state === 'rec') { clearInterval(st.rev); set('keys'); } });
    send.addEventListener('click', function () {
      if (st.state === 'rec' || st.state === 'busy' || st.state === 'keys') return;
      var t = val.textContent.trim(); if (!t) return;
      var b = document.createElement('p'); b.className = 'ph-b ph-out new'; b.textContent = t; thread.appendChild(b);
      st.base = ''; show(''); set('sent', t);
    });
    show(st.base);
    return { start: start, finish: finish, cancel: cancel, reset: function () { stop(); A.$$('.ph-out', thread).forEach(function (b) { b.remove(); }); st.base = A.ANNA_TYPED; st.i = 0; show(st.base); set('ready'); }, state: function () { return st.state; } };
  };

  /* ---------- a drawn QR code (not scannable) ---------- */
  A.qr = function (svg) {
    var n = 25, s = '', seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function finder(x, y) { return '<rect x="' + x + '" y="' + y + '" width="7" height="7"/><rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="5" height="5" fill="var(--qr-bg)"/><rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="3" height="3"/>'; }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var inF = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      if (!inF && rnd() > 0.52) s += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
    }
    svg.setAttribute('viewBox', '-2 -2 ' + (n + 4) + ' ' + (n + 4));
    svg.innerHTML = '<rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="var(--qr-bg)"/><g fill="var(--qr-ink)">' + s + finder(0, 0) + finder(n - 7, 0) + finder(0, n - 7) + '</g>';
  };

  /* ---------- state from the URL for screenshots: ?state=<name> ---------- */
  A.param = function (k) { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } };
  return A;
})();
