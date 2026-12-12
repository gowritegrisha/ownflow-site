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
/* Ownflow home page: every demo plays by itself while it is in view. A visitor's press takes over, and the loop plays again
   a few seconds after the last press. Pause stops a loop. Reduce Motion (or ?still=1) shows every demo finished, and
   every control still works. Scripted words come from core.js: no microphone, no network.
   One key everywhere: fn on the page, right Shift on the visitor's keyboard (browsers can't see fn). */
(function () {
  'use strict';
  var $ = OF.$, $$ = OF.$$, esc = OF.esc;
  var RMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var STILL = OF.param('still') === '1';
  function reduced() { return RMQ.matches || STILL; }
  if (reduced()) document.documentElement.classList.add('is-reduced');
  var WORD = 340;           // ms per spoken word, about 175 words a minute
  var LINE = 2300;          // ms between transcript lines in the meeting
  var STOP = { stop: true };// a script that was cut off rejects with this
  var TEXT = {
    auto: 'Playing by itself. Press anything in it to take over.',
    turn: 'Your turn. It plays again a few seconds after your last press.',
    paused: 'Paused. Press Play to watch it again.',
    still: 'Shown finished, because your device asks for less motion. Everything in it still works.'
  };
  function gstate(els, s) { els.forEach(function (g) { g.setAttribute('data-state', s); }); }
  function now() { return Date.now(); }

  // The words people say. Dictation needs no account, so the takes drop only what the Mac drops by itself: um and uh.
  var MAIL_TAKE = [
    { end: '.', w: [['um', ''], ['I', 'I'], ['moved', 'moved'], ['the', 'the'], ['review', 'review'], ['to', 'to'], ['uh', ''], ['Thursday', 'Thursday'], ['at', 'at'], ['ten', 'ten'], ['and', 'and'], ['added', 'added'], ['the', 'the'], ['budget', 'budget'], ['sheet', 'sheet']] },
    { end: '?', w: [['um', ''], ['can', 'can'], ['we', 'we'], ['push', 'push'], ['the', 'the'], ['launch', 'launch'], ['to', 'to'], ['Thursday', 'Thursday'], ['if', 'if'], ['the', 'the'], ['copy', 'copy'], ['is', 'is'], ['locked', 'locked']] },
    { end: '.', w: [['uh', ''], ['please', 'please'], ['book', 'book'], ['the', 'the'], ['room', 'room'], ['for', 'for'], ['the', 'the'], ['hiring', 'hiring'], ['plan', 'plan'], ['call', 'call']] }
  ];
  var AI_TAKE = { end: '.', w: [['um', ''], ['help', 'help'], ['me', 'me'], ['plan', 'plan'], ['a', 'a'], ['uh', ''], ['ninety-minute', '90-minute'], ['onboarding', 'onboarding'], ['workshop', 'workshop'], ['for', 'for'], ['twenty', '20'], ['new', 'new'], ['admins', 'admins.'],
    ['most', 'Most'], ['of', 'of'], ['them', 'them'], ['are', 'are'], ['new', 'new'], ['to', 'to'], ['the', 'the'], ['product', 'product,'], ['so', 'so'], ['keep', 'keep'], ['it', 'it'], ['um', ''], ['practical', 'practical.'],
    ['include', 'Include'], ['an', 'an'], ['agenda', 'agenda'], ['with', 'with'], ['timings', 'timings'], ['and', 'and'], ['uh', ''], ['two', 'two'], ['hands-on', 'hands-on'], ['exercises', 'exercises']] };
  function clean(take, n) {
    if (n == null) n = take.w.length;
    var k = take.w.slice(0, n).map(function (p) { return p[1]; }).filter(Boolean);
    if (!k.length) return '';
    var s = k.join(' ');
    s = s.charAt(0).toUpperCase() + s.slice(1);
    if (!/[.?!]$/.test(s)) s += n >= take.w.length ? take.end : '.';
    return s;
  }

  /* ---------- the director ---------- */
  var scenes = [], navG = $$('.logo .gly');
  function mirror() {
    var best = null;
    scenes.forEach(function (s) { if (s.vis > 0 && (!best || s.vis > best.vis)) best = s; });
    gstate(navG, best && !best.paused ? best.state : 'idle');
  }
  function Scene(name, o) {
    var self = this, root = $('[data-scene="' + name + '"]');
    this.name = name; this.root = root; this.o = o; this.gen = 0; this.timers = [];
    this.inView = false; this.vis = 0; this.manual = false; this.paused = false; this.idleT = 0; this.state = 'idle';
    this.glyphs = o.glyphs ? o.glyphs(root) : $$('.gly', root);
    this.pp = $('.pp', root); this.ctlT = $('.ctl-t', root); this.live = $('.live', root);
    this.cur = $('.cur', root) || $('.touch', root); this.curOn = false;
    if (this.pp) this.pp.addEventListener('click', function () { self.setPaused(!self.paused); });
    // Keyboard focus inside a demo hands it to the visitor, so nothing moves under their focus.
    root.addEventListener('focusin', function (e) { if (o.interactive !== false && !e.target.closest('.pp')) self.take(); });
    scenes.push(this);
  }
  Scene.prototype.glyph = function (s) { this.state = s; gstate(this.glyphs, s); if (this.o.onGlyph) this.o.onGlyph(s); mirror(); };
  Scene.prototype.say = function (t) { if (this.ctlT && !this.o.fixedText) this.ctlT.textContent = t; };
  // Only the visitor's own actions are announced. take() marks a scene manual with Reduce Motion too, and play() (which
  // shows the finished state when motion is reduced) clears it, so a finished demo never speaks on its own.
  Scene.prototype.announce = function (t) { if (this.manual) OF.say(this.live, t); };
  Scene.prototype.clear = function () { this.gen++; this.timers.forEach(clearTimeout); this.timers = []; this.hideCur(); };
  Scene.prototype.hideCur = function () { if (this.cur) { this.cur.classList.remove('on', 'tap'); this.curOn = false; } };
  Scene.prototype.runner = function () {
    var self = this, g = this.gen;
    function w(ms) { return new Promise(function (res, rej) { self.timers.push(setTimeout(function () { g === self.gen ? res() : rej(STOP); }, ms)); }); }
    function place(el, opt) {
      var c = self.cur, box = c.parentElement.getBoundingClientRect();
      var r = opt && opt.first ? el.getClientRects()[0] : el.getBoundingClientRect();
      var x = r.left - box.left + (opt && opt.first ? 3 : r.width / 2), y = r.top - box.top + r.height / 2;
      if (c.classList.contains('touch')) c.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      else c.style.transform = 'translate(' + (x - 4) + 'px,' + (y - 3) + 'px)';
    }
    return {
      w: w,
      // move the pointer (or the finger on the iPhone) to an element, then wait for it to arrive
      at: function (el, opt) {
        if (!self.cur || !el) return w(0);
        if (!self.curOn) {
          self.cur.style.transition = 'none';
          var b = self.cur.parentElement.getBoundingClientRect();
          self.cur.style.transform = 'translate(' + (b.width * 0.82) + 'px,' + (b.height * 0.9) + 'px)';
          void self.cur.offsetWidth; self.cur.style.transition = ''; self.cur.classList.add('on'); self.curOn = true;
        }
        place(el, opt);
        return w(760);
      },
      press: function (el) {
        if (self.cur) { self.cur.classList.remove('tap'); void self.cur.offsetWidth; self.cur.classList.add('tap'); }
        el.classList.add('pressing');
        return w(170).then(function () { el.classList.remove('pressing'); });
      },
      hide: function () { self.hideCur(); }
    };
  };
  // A window that fills in as it plays (Next steps, the team page) keeps the height of its tallest state (the start, the
  // finished state and the peak), so the text beside it and the page below never move. Which state is tallest changes with
  // the width, so it is measured again at the start of every loop, at the current width.
  Scene.prototype.reserve = function () {
    var el = this.o.hold && $(this.o.hold, this.root), o = this.o, h = 0; if (!el) return;
    el.style.minHeight = '';
    [o.reset, o.final, o.peak].forEach(function (f) {
      if (!f) return; f.call(o); if (o.settle) o.settle();
      h = Math.max(h, el.getBoundingClientRect().height);
    });
    el.style.minHeight = Math.ceil(h) + 'px';
  };
  // Pause and leaving the view stop every clock a demo runs, its own intervals too (a meeting's timer and transcript,
  // the words of a take), so a paused or off-screen demo changes nothing. The frame stays as it was. A press on a
  // stopped demo starts its clocks again (resume), and Play or coming back into view starts the loop from the top.
  Scene.prototype.stop = function () { this.clear(); clearTimeout(this.idleT); if (this.o.halt) this.o.halt(); this.halted = true; };
  Scene.prototype.play = function () {
    var self = this;
    this.clear(); this.manual = false; this.halted = false; clearTimeout(this.idleT);
    if (reduced()) { this.o.final(); this.glyph('idle'); this.say(TEXT.still); return; }
    this.reserve(); this.o.reset(); this.glyph('idle'); this.say(this.o.autoText || TEXT.auto);
    var r = this.runner();
    Promise.resolve().then(function () { return self.o.script(r); })
      .then(function () { return r.w(self.o.gap || 1200); })
      .then(function () { self.play(); }, function (e) { if (e !== STOP) { if (window.console) console.error(e); } });
  };
  Scene.prototype.take = function () {
    if (this.o.interactive === false) return;
    if (!reduced() && !this.manual) { this.clear(); if (this.o.settle) this.o.settle(); this.manual = true; }
    if (this.halted) { this.halted = false; if (this.o.resume) this.o.resume(); }
    if (this.paused) { this.paused = false; this.root.classList.remove('paused'); this.ppSync(); }
    this.manual = true;
    this.say(reduced() ? TEXT.still : TEXT.turn);
    this.touch();
  };
  Scene.prototype.touch = function () {
    var self = this; clearTimeout(this.idleT);
    if (reduced() || !this.manual) return;
    this.idleT = setTimeout(function () { self.idle(); }, this.o.idle || 7000);
  };
  Scene.prototype.idle = function () {
    if (this.o.busy && this.o.busy()) { this.touch(); return; }
    this.manual = false;
    if (this.inView && !this.paused) this.play();
  };
  Scene.prototype.leave = function () {
    this.stop(); this.manual = false;
    if (this.o.settle && !reduced()) this.o.settle();
    this.glyph('idle');
  };
  // The button's name says what it does next (Pause or Play). It has no aria-pressed, which would make "Play" read as pressed.
  Scene.prototype.ppSync = function () {
    if (!this.pp) return;
    $('span', this.pp).textContent = this.paused ? 'Play' : 'Pause';
  };
  Scene.prototype.setPaused = function (p) {
    this.paused = p; this.ppSync();
    if (p) { this.stop(); this.manual = false; this.root.classList.add('paused'); this.say(TEXT.paused); mirror(); }
    else { this.root.classList.remove('paused'); this.play(); }
  };

  /* ---------- what the bot types ---------- */
  // Someone in the call has to reply "ok" before it takes notes, it never answers for its owner, and nobody else gets the
  // notes. tools/check-home.mjs holds these words.
  var BOT_SAYS = {
    hello: 'Hi, I’m Sam’s AI notetaker from Ownflow. Sam can’t join. If you agree, I’ll transcribe this call into notes for Sam. Reply ‘ok’ to start, or type ‘Ownflow, leave’.',
    on: 'Notes are on. Type ‘Ownflow, leave’ and I’ll leave and delete what I noted.',
    fixed: 'I can’t answer for Sam. I’ve added your question to Sam’s notes.',
    ask: 'Ownflow, can we fund both roles?'
  };

  /* ---------- hero: the mark between what goes in and what comes out, playing all three modes ---------- */
  (function () {
    var root = $('[data-scene="hero"]'), host = $('.stage-c', root), tiles = $$('.h-m', root);
    var inK = $('#h-in'), say = $('#h-say'), key = $('#h-key'), keyIc = $('.mk use', key), keyT = $('#h-key-t');
    var where = $('#h-where'), land = $('#h-land'), to = $('#h-to'), pinned = false;
    var M = [
      { inK: 'You say', ic: '#i-mic', ready: 'Ready', where: 'Lands in Mail', to: ['Mail', 'Slack', 'Notes', 'Any text field'] },
      { inK: 'The call, on your Mac', ic: '#i-laptop', ready: 'No bot in the call', where: 'Notes your AI can read', to: ['Claude Desktop', 'ChatGPT', 'Cursor'] },
      { inK: 'In the meeting chat', ic: '#i-bot', ready: 'In the call for Sam', where: 'Sam’s bot, in the chat', to: ['Google Meet', 'Teams'] }
    ];
    var TAKE = MAIL_TAKE[0], HW = 250;
    var CALL = [OF.LINES[0], OF.LINES[1], OF.LINES[3], OF.LINES[4]];
    var NOTE = '<b>Decided:</b> two engineers and one designer, and the designer starts first.';
    var OK = '<b>Marco</b> ok', ASK = '<b>Priya</b> ' + esc(BOT_SAYS.ask);
    // brand marks beside the names that have an official file we may use; the other names stay plain text
    var LOGO = { 'Claude Desktop': 'lg-claude', 'ChatGPT': 'lg-openai-k', 'Cursor': 'lg-cursor-l' };
    function mark(x) { return LOGO[x] ? '<svg class="lg' + (x === 'ChatGPT' ? ' lg-oai' : '') + '" aria-hidden="true"><use href="#' + LOGO[x] + '"/></svg>' : ''; }
    function chips(k, lit) { to.innerHTML = M[k].to.map(function (x, i) { return '<span' + (lit === i ? ' class="on"' : '') + '>' + mark(x) + esc(x) + '</span>'; }).join(''); }
    function state(t, down) { keyT.textContent = t; key.classList.toggle('down', !!down); }
    // the card bottom-aligns its text, so the newest words stay in view: one span keeps the words on shared lines
    function said(x) { say.innerHTML = '<span>' + x + '</span>'; }
    function wait() { land.innerHTML = '<span class="fc-wait"></span>'; }
    function put(el, h) { el.innerHTML = '<span class="new">' + h + '</span>'; }
    function mode(k) {
      root.setAttribute('data-mode', k);
      tiles.forEach(function (m, i) { m.setAttribute('aria-pressed', String(i === k)); });
      inK.textContent = M[k].inK; keyIc.setAttribute('href', M[k].ic); where.textContent = M[k].where;
      said('&nbsp;'); land.innerHTML = '&nbsp;'; chips(k); state(M[k].ready); S.glyph('idle');
    }
    // the finished state of each mode, for Reduce Motion and for a press on a mode
    var FIN = [
      function () { mode(0); said(OF.saidHTML(TAKE.w, true)); land.textContent = clean(TAKE); chips(0, 0); },
      function () { mode(1); said('<b>Sam</b> ' + esc(CALL[3].t)); land.innerHTML = NOTE; state('Claude read the notes'); chips(1, 0); },
      function () { mode(2); said(ASK); land.textContent = BOT_SAYS.fixed; state('Notes for Sam only'); chips(2, 0); }
    ];
    var RUN = [
      function (r) {
        mode(0); wait(); var n = 0;
        function word() { n++; said(OF.saidHTML(TAKE.w.slice(0, n), false)); return n < TAKE.w.length ? r.w(HW).then(word) : r.w(250); }
        return r.w(400).then(function () { state('Holding one key', true); S.glyph('listen'); return r.w(200); }).then(word)
          .then(function () { said(OF.saidHTML(TAKE.w, true)); state('Let go'); S.glyph('work'); return r.w(1000); })
          .then(function () { put(land, esc(clean(TAKE))); state('Ready'); S.glyph('idle'); chips(0, 0); return r.w(2800); });
      },
      function (r) {
        mode(1); wait(); state('Recording, no bot'); S.glyph('listen');
        var i = 0;
        function next() { var c = CALL[i]; said('<b>' + esc(c.who === 'Me' ? 'Sam' : c.who) + '</b> ' + esc(c.t)); i++; return i < CALL.length ? r.w(1300).then(next) : r.w(1100); }
        return r.w(300).then(next)
          .then(function () { state('Writing the notes'); S.glyph('work'); return r.w(1100); })
          .then(function () { put(land, NOTE); state('Notes ready'); S.glyph('idle'); return r.w(1200); })
          .then(function () { state('Claude read the notes'); chips(1, 0); return r.w(2600); });
      },
      function (r) {
        // the mark stays idle until someone says ok: before that the bot takes no notes
        mode(2); state('Sam’s bot joined');
        return r.w(300).then(function () { put(land, esc(BOT_SAYS.hello)); state('Waiting for an ok'); return r.w(3600); })
          .then(function () { said(OK); return r.w(900); })
          .then(function () { put(land, esc(BOT_SAYS.on)); state('Taking notes'); S.glyph('listen'); return r.w(2200); })
          .then(function () { said(ASK); wait(); return r.w(1200); })
          .then(function () { put(land, esc(BOT_SAYS.fixed)); return r.w(2400); })
          .then(function () { state('Writing Sam’s notes'); S.glyph('work'); return r.w(1000); })
          .then(function () { state('Notes for Sam only'); S.glyph('idle'); chips(2, 0); return r.w(2600); });
      }
    ];
    // A press on a mode shows it and keeps it on screen until the hero leaves the view, so the modes also stop the motion.
    tiles.forEach(function (b, k) {
      b.addEventListener('click', function () {
        S.take(); S.clear(); pinned = true;
        if (reduced()) { FIN[k](); return; }
        RUN[k](S.runner()).catch(function () {});
      });
    });
    var S = new Scene('hero', {
      glyphs: function () { return [$('.gly', host), host]; },
      busy: function () { return pinned; },
      settle: function () { pinned = false; },
      reset: function () { mode(0); },
      final: function () { FIN[0](); },
      script: function (r) { return RUN[0](r).then(function () { return RUN[1](r); }).then(function () { return RUN[2](r); }); }
    });
    FIN[0]();
  })();

  /* ---------- dictation: one key, three apps ---------- */
  var DICT;
  (function () {
    // The key sits under the Mac.
    // The loop still switches between Mail, the team chat and the AI chat by itself.
    var root = $('[data-scene="dict"]'), apps = $$('.app', root), appName = $('#d-app');
    var pill = $('.vpill', root), tm = $('.tm', pill), vs = $('.vs', pill), fin = $('.fin', pill), kc = $('.kc', root);
    var screen = $('.screen', root);
    var APPS = [
      { name: 'Mail', takes: [MAIL_TAKE[0], MAIL_TAKE[2]] },
      { name: 'Team chat', takes: [MAIL_TAKE[1]] },
      { name: 'AI chat', takes: [AI_TAKE] }
    ];
    var texts = apps.map(function (a) { return $('.v-text', a); }), bases = texts.map(function (t) { return t.textContent; });
    var ai = 0, ti = [0, 0, 0], st = 'idle', n = 0, secs = 0, wordT = 0, tickT = 0, busyT = 0, pendT = 0, isDown = false, downAt = 0, take = null;
    function stopTimers() { clearInterval(wordT); clearInterval(tickT); clearTimeout(busyT); wordT = tickT = busyT = 0; }
    // The AI chat: the take lands in the composer, Send puts it on the right as your turn, and the answer comes in as plain text.
    var aiLog = $('.ai-log', root), aiSend = $('.ai-send', root), aiInit = aiLog.innerHTML, aiT = 0;
    var AI_ANS = { lead: 'Here’s a 90-minute plan for 20 new admins:', list: ['Welcome and goals, 10 min', 'A tour of the product, 20 min', 'Hands-on: set up a real team, 25 min', 'Hands-on: run a first report, 25 min', 'Questions, 10 min'] };
    function aiWords(t, k0) { return t.split(' ').map(function (x, k) { return '<span class="wd" style="animation-delay:' + ((k0 + k) * 28) + 'ms">' + esc(x) + '</span>'; }).join(' '); }
    function sendAI() {
      var t = texts[2].textContent.trim(); if (!t) return;
      clearTimeout(aiT);
      var u = document.createElement('div'); u.className = 'ai-u'; u.textContent = t; aiLog.appendChild(u);
      texts[2].textContent = ''; aiSend.disabled = true;
      var a = document.createElement('div'); a.className = 'ai-a';
      a.innerHTML = '<p class="ai-by"><i class="ai-av" aria-hidden="true"></i>Assistant</p><p class="ai-think"><span class="shim">Thinking</span></p>';
      aiLog.appendChild(a);
      S.announce('Sent to the assistant.');
      function answer() {
        aiT = 0; var n = AI_ANS.lead.split(' ').length;
        a.innerHTML = '<p class="ai-by"><i class="ai-av" aria-hidden="true"></i>Assistant</p><p>' + aiWords(AI_ANS.lead, 0) + '</p><ol>' + AI_ANS.list.map(function (x) { var h = '<li>' + aiWords(x, n) + '</li>'; n += x.split(' ').length; return h; }).join('') + '</ol>';
        S.announce('The assistant answered with a five-part plan.');
      }
      if (reduced()) answer(); else aiT = setTimeout(answer, 1400);
    }
    function setApp(i) {
      if (st !== 'idle') cancel();
      ai = i;
      apps.forEach(function (a, k) { a.classList.toggle('on', k === i); });
      appName.textContent = APPS[i].name;
    }
    function current() { var a = APPS[ai]; return a.takes[ti[ai] % a.takes.length]; }
    function start(mode) {
      stopTimers(); clearTimeout(pendT); pendT = 0;
      st = mode; n = 0; secs = 0; take = current();
      pill.classList.add('on'); vs.textContent = mode === 'free' ? 'Hands-free' : 'Listening'; fin.hidden = mode !== 'free';
      tm.textContent = '0:00'; screen.classList.add('rec'); S.glyph('listen');
      // n counts the words said so far, so letting go early lands only those
      if (reduced()) n = take.w.length;
      else wordT = setInterval(function () { if (n < take.w.length) n++; }, WORD);
      tickT = setInterval(function () { secs++; tm.textContent = OF.mmss(secs); }, 1000);
      S.announce(mode === 'free' ? 'Listening hands-free. Press the key once more to finish.' : 'Listening. Let go to finish.');
    }
    function land() {
      if (st !== 'rec' && st !== 'free') return;
      stopTimers(); st = 'busy'; screen.classList.remove('rec');
      vs.textContent = 'Cleaning up'; fin.hidden = true; S.glyph('work');
      function done() {
        var t = clean(take, n), el = texts[ai];
        if (t) {
          var prev = el.textContent;
          el.innerHTML = esc(prev) + (prev ? ' ' : '') + '<span class="landed">' + esc(t) + '</span>';
          ti[ai]++;
          if (ai === 2) aiSend.disabled = false;
          S.announce('Landed in ' + APPS[ai].name + ': ' + t);
        } else S.announce('Nothing was heard, so nothing landed.');
        pill.classList.remove('on'); st = 'idle'; S.glyph('idle');
      }
      if (reduced()) done(); else busyT = setTimeout(done, 700);
    }
    function cancel() {
      stopTimers(); st = 'idle'; screen.classList.remove('rec'); pill.classList.remove('on'); S.glyph('idle');
    }
    function hint() { S.announce('Hold the key while you talk, or press it twice for hands-free.'); }
    function press() {
      if (isDown) return;
      isDown = true; downAt = now(); kc.classList.add('down');
      if (st === 'free') { land(); return; }
      if (st === 'busy') return;
      if (pendT) { clearTimeout(pendT); pendT = 0; start('free'); return; }
      start('rec');
    }
    function release() {
      if (!isDown) return;
      isDown = false; kc.classList.remove('down'); S.touch();
      if (st === 'rec') {
        if (now() - downAt < 300) { cancel(); pendT = setTimeout(function () { pendT = 0; hint(); }, 400); }
        else land();
      }
    }
    // the drawn key, by pointer or by Space and Enter
    kc.addEventListener('pointerdown', function (e) { if (e.button !== 0) return; e.preventDefault(); try { kc.setPointerCapture(e.pointerId); } catch (x) {} S.take(); press(); });
    kc.addEventListener('pointerup', release);
    kc.addEventListener('pointercancel', release);
    kc.addEventListener('lostpointercapture', release);
    kc.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); S.take(); press(); } });
    kc.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(); } });
    kc.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    kc.addEventListener('blur', release);
    // right Shift on the visitor's keyboard stands in for fn while this demo is in view
    document.addEventListener('keydown', function (e) {
      if (!S.inView || OF.typing(e.target)) return;
      // Space and Enter on the drawn key are its own: without this the take they start would count as "another key"
      if (e.target === kc && (e.key === ' ' || e.key === 'Enter')) return;
      if (e.code === 'ShiftRight' && !e.repeat) { S.take(); press(); return; }
      if (isDown && e.code !== 'ShiftRight') { isDown = false; kc.classList.remove('down'); cancel(); }
      if (e.key === 'Escape' && st !== 'idle') { cancel(); S.announce('Cancelled. Nothing landed.'); }
    });
    document.addEventListener('keyup', function (e) { if (e.code === 'ShiftRight') release(); });
    window.addEventListener('blur', release);
    fin.addEventListener('click', function () { S.take(); land(); });
    aiSend.addEventListener('click', function () { S.take(); sendAI(); });
    function keyTap(r, ms) { kc.classList.add('down'); return r.w(ms || 110).then(function () { kc.classList.remove('down'); }); }
    function holdTake(r) {
      kc.classList.add('down'); start('rec');
      return r.w(current().w.length * WORD + 450).then(function () { kc.classList.remove('down'); land(); return r.w(900); });
    }
    var S = new Scene('dict', {
      autoText: 'Playing by itself. Hold right Shift, or this key, to take over.',
      glyphs: function (root) { return $$('.mbar .gly, .vpill .gly', root); },
      onGlyph: function (s) { $('.mb-ow', root).classList.toggle('on', s !== 'idle'); },
      busy: function () { return isDown || st === 'rec' || st === 'free' || st === 'busy'; },
      halt: function () { stopTimers(); clearTimeout(pendT); pendT = 0; clearTimeout(aiT); aiT = 0; },
      settle: function () { isDown = false; kc.classList.remove('down'); clearTimeout(pendT); pendT = 0; cancel(); },
      reset: function () { this.settle(); texts.forEach(function (t, k) { t.textContent = bases[k]; }); ti = [0, 0, 0]; setApp(0); clearTimeout(aiT); aiT = 0; aiLog.innerHTML = aiInit; aiSend.disabled = true; },
      final: function () {
        this.reset();
        texts[0].textContent = bases[0] + ' ' + clean(MAIL_TAKE[0]); ti[0] = 1;
      },
      script: function (r) {
        return r.w(1000).then(function () { return holdTake(r); })
          .then(function () { return r.w(2000); })
          .then(function () { setApp(1); return r.w(1100); })
          .then(function () { return holdTake(r); })
          .then(function () { return r.w(2000); })
          .then(function () { setApp(2); return r.w(1100); })
          .then(function () { return keyTap(r); })
          .then(function () { return r.w(150); })
          .then(function () { kc.classList.add('down'); start('free'); return r.w(110); })
          .then(function () { kc.classList.remove('down'); return r.w(AI_TAKE.w.length * WORD + 700); })
          .then(function () { return keyTap(r, 120); })
          .then(function () { land(); return r.w(1500); })
          .then(function () { aiSend.classList.add('pressing'); return r.w(170); })
          .then(function () { aiSend.classList.remove('pressing'); sendAI(); return r.w(1400 + 4200); });
      }
    });
    DICT = S;
  })();

  /* ---------- Rewrite: the selection shimmers while it works, then the new version comes in word by word ---------- */
  (function () {
    var root = $('[data-scene="rw"]'), frame = $('.rw-win', root), body = $('.rw-body', root), sel = $('.rw-sel', root), chip = $('.rw-chip', root), panel = $('.rwp', root);
    var modesEl = $('.modes', root), modes = $$('.modes button', root), prev = $('.rwp-prev', root), load = $('.rwp-load', root), stage = $('.rwp-stage .shim', root);
    var count = $('.rwp-top .n', root), ok = $('.ok', panel), no = $('.no', panel), back = $('.rw-back', root);
    var ty = $('.rw-ty', root), tyChip = $('.ty-chip', root), tyG = $$('.ty-chip .gly', root), tyT = 0, tyFixed = false;
    var TY = [['Also,'], ['I'], ['didn’t'], ['recieve', 'receive'], ['the'], ['updated'], ['deck.'], ['Could'], ['you'], ['send'], ['it'], ['befor', 'before'], ['the'], ['meeting'], ['and'], ['tell'], ['me'], ['if'], ['their', 'there'], ['are'], ['any'], ['changes?']];
    function tyShow(n, fixed) {
      ty.innerHTML = TY.slice(0, n).map(function (w) {
        if (!w[1]) return esc(w[0]);
        return fixed ? '<span class="ty-fix">' + esc(w[1]) + '</span>' : '<span class="ty-err">' + esc(w[0]) + '</span>';
      }).join(' ') + (n < TY.length ? '<i class="caret" aria-hidden="true"></i>' : '');
    }
    function tyChipAt() {
      var b = body.getBoundingClientRect(), r = ty.getBoundingClientRect();
      tyChip.hidden = false; tyChip.style.left = Math.max(14, r.left - b.left) + 'px'; tyChip.style.top = (r.bottom - b.top + 6) + 'px';
    }
    function tyReset() { clearTimeout(tyT); tyT = 0; tyFixed = false; gstate(tyG, 'idle'); tyShow(TY.length, false); tyChipAt(); }
    function tyWork() { if (tyFixed) return; tyFixed = true; gstate(tyG, 'work'); }
    function tyDone() { clearTimeout(tyT); tyT = 0; tyFixed = true; gstate(tyG, 'idle'); tyChip.hidden = true; tyShow(TY.length, true); S.announce('Fixed: receive, before, there.'); }
    tyChip.addEventListener('click', function () { S.take(); if (tyFixed) return; tyWork(); tyT = setTimeout(tyDone, 600); });
    var selected = false, mode = null, chooseT = 0, stageT = 0, order = ['shorter', 'formal', 'friendly', 'fix'], loop = 0;
    var DOING = { fix: 'Fixing the punctuation', shorter: 'Making it shorter', formal: 'Making it formal', friendly: 'Making it friendlier' };
    var WAIT = 2100;
    var ORIG = {};
    OF.LONG.toLowerCase().replace(/[^a-z0-9’' ]/g, ' ').split(/\s+/).forEach(function (w) { if (w) ORIG[w] = 1; });
    function setSentence(t, fresh) { sel.textContent = t; sel.classList.toggle('landed', !!fresh); }
    function lastRect() { var rs = sel.getClientRects(); return rs[rs.length - 1]; }
    function placeChip() {
      var b = body.getBoundingClientRect(), r = lastRect(); if (!r) return;
      chip.hidden = false;
      var w = chip.offsetWidth, x = Math.min(r.right - b.left + 8, b.width - w - 14);
      var y = r.right - b.left + 8 + w > b.width - 14 ? r.bottom - b.top + 6 : r.top - b.top - 6;
      chip.style.left = Math.max(14, x) + 'px'; chip.style.top = y + 'px';
    }
    // Always under the sentence, so it never hides the words it rewrites. The panel is a popover over the window's lower
    // edge; roomUnder() keeps that much space below the window, so it stays inside its own band.
    function panelTop() { var r = lastRect(); return r ? Math.round(r.bottom - body.getBoundingClientRect().top + 10) : 120; }
    function roomUnder(px) { frame.style.marginBottom = Math.max(0, Math.ceil(px)) + 'px'; }
    function placePanel() {
      var top = panelTop(), over = top + panel.offsetHeight - body.offsetHeight;
      panel.style.top = top + 'px';
      if (over > (parseFloat(frame.style.marginBottom) || 0)) roomUnder(over);
    }
    function select(on) {
      selected = on; sel.setAttribute('aria-pressed', String(on)); sel.classList.remove('landed', 'think');
      sel.classList.toggle('sel', on);
      if (on) { placeChip(); S.announce('Sentence selected. Press Rewrite next to it.'); }
      else { chip.hidden = true; close(); }
    }
    function pill(m) {
      var i = m ? modes.map(function (b) { return b.getAttribute('data-mode'); }).indexOf(m) : -1;
      modesEl.classList.toggle('has', i >= 0); if (i >= 0) modesEl.style.setProperty('--i', i);
      modes.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === m)); });
    }
    function open() {
      if (!selected) select(true);
      chip.hidden = true; panel.hidden = false; mode = null; placePanel(); pill(null);
      prev.hidden = false; load.hidden = true; prev.textContent = 'Pick how to rewrite it.'; prev.classList.add('wait'); ok.disabled = true; count.textContent = '';
    }
    function stopWait() { clearTimeout(chooseT); clearInterval(stageT); chooseT = stageT = 0; }
    function shown() {
      stopWait(); sel.classList.remove('think'); panel.classList.remove('rw-busy');
      load.hidden = true; prev.hidden = false; prev.classList.remove('wait');
      var t = OF.MODES[mode];
      if (reduced()) prev.textContent = t;
      else prev.innerHTML = t.split(' ').map(function (w, k) {
        var key = w.toLowerCase().replace(/[^a-z0-9’']/g, ''), chg = key && !ORIG[key];
        return '<span class="wd' + (chg ? ' chg' : '') + '" style="animation-delay:' + Math.round(k * 24) + 'ms">' + esc(w) + '</span>';
      }).join(' ');
      count.textContent = OF.words(OF.LONG) + ' words to ' + OF.words(t);
      ok.disabled = false; S.glyph('idle'); placePanel();
      S.announce(OF.MODE_NAMES[mode] + ': ' + t);
    }
    function choose(m) {
      if (panel.hidden) open();
      mode = m; stopWait(); pill(m);
      ok.disabled = true; count.textContent = ''; S.glyph('work');
      if (reduced()) { shown(); return; }
      prev.hidden = true; load.hidden = false; panel.classList.add('rw-busy'); sel.classList.add('think');
      var steps = ['Reading your sentence', DOING[m], 'Checking the words'], s = 0;
      stage.textContent = steps[0];
      stageT = setInterval(function () { s++; if (s < steps.length) stage.textContent = steps[s]; }, WAIT / 3);
      chooseT = setTimeout(shown, WAIT);
    }
    function close() { stopWait(); sel.classList.remove('think'); panel.classList.remove('rw-busy'); panel.hidden = true; mode = null; S.glyph('idle'); }
    function replace() {
      if (!mode || ok.disabled) return;
      var name = OF.MODE_NAMES[mode], t = OF.MODES[mode];
      close(); select(false); setSentence(t, true);
      S.announce('Replaced with the ' + name + ' version.');
      if (S.manual) sel.focus({ preventScroll: true });
    }
    function cancel() { var had = !panel.hidden; close(); if (had) { S.announce('Closed. The sentence is as it was.'); if (S.manual) sel.focus({ preventScroll: true }); } }
    function restore() { close(); select(false); setSentence(OF.LONG, false); }
    sel.addEventListener('click', function () { S.take(); select(!selected); });
    sel.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); S.take(); select(!selected); } });
    chip.addEventListener('click', function () { S.take(); open(); modes[0].focus({ preventScroll: true }); });
    modes.forEach(function (b) { b.addEventListener('click', function () { S.take(); choose(b.getAttribute('data-mode')); }); });
    ok.addEventListener('click', function () { S.take(); replace(); });
    no.addEventListener('click', function () { S.take(); cancel(); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); S.take(); cancel(); } });
    back.addEventListener('click', function () { S.take(); restore(); S.announce('The long sentence is back.'); });
    // Measured at load and after a resize with every sentence the window can hold and every state of the panel, so neither
    // the window nor the band changes size while the demo plays.
    function reserve() {
      var was = { open: !panel.hidden, prev: prev.innerHTML, ph: prev.hidden, lh: load.hidden, sel: sel.textContent, ty: ty.innerHTML };
      var texts = [OF.LONG].concat(Object.keys(OF.MODES).map(function (m) { return OF.MODES[m]; }));
      body.style.minHeight = ''; panel.hidden = false; tyShow(TY.length, false);
      var tall = 0;
      texts.forEach(function (t) {
        sel.textContent = t;
        // the "Fix 3 mistakes" chip under the typed paragraph stays inside the window too
        var chipEnd = ty.getBoundingClientRect().bottom - body.getBoundingClientRect().top + 6 + 30 + 8;
        tall = Math.max(tall, body.offsetHeight, Math.ceil(chipEnd));
      });
      body.style.minHeight = tall + 'px';
      var over = 0;
      texts.forEach(function (t) {
        sel.textContent = t;
        var top = panelTop();
        panel.style.top = top + 'px';
        prev.hidden = true; load.hidden = false; over = Math.max(over, top + panel.offsetHeight - tall);
        prev.hidden = false; load.hidden = true;
        texts.slice(1).forEach(function (p) { prev.textContent = p; over = Math.max(over, top + panel.offsetHeight - tall); });
      });
      sel.textContent = was.sel; prev.innerHTML = was.prev; prev.hidden = was.ph; load.hidden = was.lh; panel.hidden = !was.open; ty.innerHTML = was.ty;
      roomUnder(over);
      if (was.open) placePanel();
    }
    window.addEventListener('resize', function () { reserve(); if (!chip.hidden) placeChip(); if (!panel.hidden) placePanel(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(reserve);
    var S = new Scene('rw', {
      glyphs: function (root) { return $$('.rwp-top .gly', root); },
      halt: function () { stopWait(); if (tyT) { clearTimeout(tyT); tyT = 0; tyDone(); } },
      // a mode is picked and its new version hasn't come yet: show it now
      settle: function () { if (mode && !load.hidden) shown(); if (tyT) tyDone(); },
      reset: function () { restore(); tyReset(); },
      final: function () { restore(); tyDone(); select(true); open(); choose('shorter'); },
      script: function (r) {
        var m = order[loop++ % order.length], btn = modes.filter(function (b) { return b.getAttribute('data-mode') === m; })[0];
        var typed = r.w(300).then(function () { tyFixed = false; tyChip.hidden = true; gstate(tyG, 'idle'); tyShow(0, false); return r.w(400); });
        TY.forEach(function (x, k) { typed = typed.then(function () { tyShow(k + 1, false); return r.w(x[1] ? 260 : 120); }); });
        return typed.then(function () { tyChipAt(); return r.w(900); })
          .then(function () { return r.at(tyChip); }).then(function () { return r.press(tyChip); })
          .then(function () { tyWork(); return r.w(650); })
          .then(function () { tyDone(); return r.w(1600); })
          .then(function () { return r.at(sel, { first: true }); })
          .then(function () { select(true); return r.w(1100); })
          .then(function () { return r.at(chip); }).then(function () { return r.press(chip); })
          .then(function () { open(); return r.w(600); })
          .then(function () { return r.at(btn); }).then(function () { return r.press(btn); })
          .then(function () { choose(m); return r.w(WAIT + 1800); })
          .then(function () { return r.at(ok); }).then(function () { return r.press(ok); })
          .then(function () { replace(); r.hide(); return r.w(3200); });
      }
    });
    setSentence(OF.LONG, false); tyShow(TY.length, false); reserve();
  })();

  /* ---------- meetings: from your Mac, then with Ownflow's bot ---------- */
  (function () {
    var root = $('[data-scene="meet"]'), cards = $$('.mt-card', root), tabs = $$('.mt-tabs button', root);
    var c0 = cards[0], bar = $('.livebar', c0), w = $('.w', bar), tm = $('.tm', bar), recB = $('.m-rec', bar), stopB = $('.m-stop', bar);
    var lines = $('.lines', c0), busyEl = $('.busy', c0), notes = $('.notes', c0), ho = $('.handoff', c0), hoAg = $$('.ho-ag span', c0), hoLog = $('.ho-log', c0);
    var c1 = cards[1], botT = $('.ct.bot', c1), ccPin = $('.cc-pin', c1), ccLog = $('.cc-log', c1), people = $$('.ct', c1), botG = $$('.ct.bot .gly', c1);
    var glyH = (function () { var g = botG[0].cloneNode(true); g.setAttribute('data-state', 'idle'); return g.outerHTML; })();
    var phase = 'before', heard = 0, secs = 0, lineT = 0, tickT = 0, busyT = 0, LINE3 = 1100;
    var BOT = [
      { bot: 1, t: BOT_SAYS.hello },
      { who: 'Marco', t: 'ok' },
      { bot: 1, t: BOT_SAYS.on },
      { who: 'Priya', t: BOT_SAYS.ask },
      { bot: 1, t: BOT_SAYS.fixed }
    ];
    function stopTimers() { clearInterval(lineT); clearInterval(tickT); clearTimeout(busyT); lineT = tickT = busyT = 0; }
    function show(i) { cards.forEach(function (c, j) { c.classList.toggle('on', j === i); }); tabs.forEach(function (b, j) { b.setAttribute('aria-pressed', String(j === i)); }); if (i === 0) fitNotes(); else fitChat(); }
    function addLine() {
      if (heard >= OF.LINES.length) { clearInterval(lineT); lineT = 0; return; }
      var l = OF.LINES[heard++], li = document.createElement('li');
      li.innerHTML = '<b>' + esc(l.who === 'Me' ? 'Sam' : l.who) + '</b><span>' + esc(l.t) + '</span>';
      lines.appendChild(li);
      fitLines();
    }
    // The floating window drops the oldest lines, so the newest one is never under the fade at its bottom edge.
    function fitLines() {
      var doc = lines.parentNode;
      while (lines.children.length > 2 && lines.getBoundingClientRect().bottom > doc.getBoundingClientRect().bottom - 28) lines.removeChild(lines.firstChild);
    }
    // Once the notes are written the window has no fade, and it hides the last of them until the whole hand-off to your AI,
    // with the access-log line that comes after it, fits. It starts from every note each time, so a resize can bring some
    // back. offsetTop ignores the entry animation's shift.
    function fitNotes() {
      var doc = notes.parentNode, logHidden = hoLog.hidden, items;
      if (phase !== 'done' || !doc.clientHeight) return;
      hoLog.hidden = false;
      $$('h4,ul,li', notes).forEach(function (e) { e.hidden = false; });
      items = $$('li', notes);
      while (ho.offsetTop + ho.offsetHeight - doc.offsetTop > doc.clientHeight - 10 && items.length) {
        var li = items.pop(), ul = li.parentNode;
        li.hidden = true;
        if ($$('li', ul).every(function (x) { return x.hidden; })) ul.hidden = ul.previousElementSibling.hidden = true;
      }
      hoLog.hidden = logHidden;
    }
    // On a phone one card shows at a time. Both headers take the taller one's height, so the band keeps its size on a switch.
    function evenHeads() {
      var heads = cards.map(function (c) { return $('.mt-hd', c); }), max = 0;
      heads.forEach(function (h) { h.style.minHeight = ''; });
      if (!matchMedia('(max-width:900px)').matches) return;
      heads.forEach(function (h) { var c = h.parentNode; c.style.display = 'flex'; max = Math.max(max, h.offsetHeight); c.style.display = ''; });
      heads.forEach(function (h) { h.style.minHeight = max + 'px'; });
    }
    function run() {
      clearInterval(lineT); clearInterval(tickT);
      if (reduced()) { while (heard < OF.LINES.length) addLine(); } else lineT = setInterval(addLine, LINE3);
      tickT = setInterval(function () { secs++; tm.textContent = OF.mmss(secs); }, 1000);
    }
    function record() {
      if (phase === 'rec' || phase === 'busy') return;
      stopTimers(); phase = 'rec'; heard = 0; secs = 0;
      lines.innerHTML = ''; lines.hidden = false; lines.classList.remove('last2'); notes.hidden = true; ho.hidden = true; hoLog.hidden = true; busyEl.hidden = true;
      hoAg.forEach(function (a) { a.classList.remove('on'); });
      w.textContent = 'Recording'; tm.textContent = '0:00'; recB.hidden = true; stopB.hidden = false; c0.classList.add('rec'); show(0); S.glyph('listen');
      if (!reduced()) addLine();
      run();
      S.announce('Recording from your Mac. The transcript fills in as people speak.');
    }
    function notesHTML() {
      var r = OF.notes(heard);
      function sec(t, l) { return l.length ? '<h4>' + t + '</h4><ul>' + l.map(function (x, k) { return '<li style="animation-delay:' + (k * 90) + 'ms">' + esc(x) + '</li>'; }).join('') + '</ul>' : ''; }
      return sec('Decisions', r.decisions) + sec('Next steps', r.next) + sec('Open questions', r.open) || '<p class="ow-meta">Nothing was said while it recorded, so there are no notes.</p>';
    }
    function stop(now) {
      if (phase !== 'rec') return;
      stopTimers(); phase = 'busy'; c0.classList.remove('rec'); w.textContent = 'Stopped'; stopB.hidden = true;
      lines.classList.add('last2'); busyEl.hidden = false; S.glyph('work');
      function done() {
        busyT = 0; phase = 'done'; busyEl.hidden = true; lines.hidden = true;
        notes.innerHTML = notesHTML(); notes.hidden = false; ho.hidden = false; fitNotes();
        w.textContent = 'Notes ready'; recB.hidden = false; S.glyph('idle');
        S.announce('The notes are written, and the AI apps you connected can read them.');
      }
      if (reduced() || now) done(); else busyT = setTimeout(done, 1300);
    }
    function read() { hoAg[0].classList.add('on'); hoLog.hidden = false; }
    function chat(m) {
      var li = document.createElement('li'); if (m.bot) li.className = 'bot';
      li.innerHTML = '<b>' + (m.bot ? glyH + 'Ownflow, Sam’s bot' : esc(m.who)) + '<small>4:02 PM</small></b><p>' + esc(m.t) + '</p>';
      (m === BOT[0] ? ccPin : ccLog).appendChild(li);
      fitChat();
    }
    // No message in the chat is ever cut. The sizes in the CSS hold all five. Where a wider font takes more room, older
    // replies give way, whole, and never the "ok" (the first reply) or the newest. offsetTop ignores the entry animation.
    function fitChat() {
      var li = $$('li', ccLog), i;
      li.forEach(function (x) { x.hidden = false; });
      if (!ccLog.clientHeight) return;
      for (i = 1; i < li.length - 1 && li[0].offsetTop < ccLog.offsetTop; i++) li[i].hidden = true;
    }
    function botReset() { botT.classList.remove('in'); ccPin.innerHTML = ccLog.innerHTML = ''; people.forEach(function (t) { t.classList.remove('talk'); }); gstate(botG, 'idle'); }
    function botFinal() { botReset(); botT.classList.add('in'); BOT.forEach(chat); }
    function before() {
      stopTimers(); phase = 'before'; heard = 0; secs = 0;
      lines.innerHTML = ''; lines.hidden = false; notes.hidden = true; ho.hidden = true; hoLog.hidden = true; busyEl.hidden = true;
      hoAg.forEach(function (a) { a.classList.remove('on'); });
      w.textContent = 'Ready'; tm.textContent = '0:00'; recB.hidden = false; stopB.hidden = true; c0.classList.remove('rec');
    }
    recB.addEventListener('click', function () { S.take(); record(); });
    stopB.addEventListener('click', function () { S.take(); stop(); });
    tabs.forEach(function (b, j) { b.addEventListener('click', function () { S.take(); show(j); }); });
    var S = new Scene('meet', {
      idle: 20000,
      glyphs: function (root) { return $$('.livebar .gly, .busy .gly', root); },
      busy: function () { return phase === 'rec' || phase === 'busy'; },
      halt: function () { stopTimers(); },
      resume: function () { if (phase === 'rec') run(); },
      settle: function () { if (phase === 'busy') { clearTimeout(busyT); phase = 'rec'; stop(true); } },
      reset: function () { before(); botReset(); show(0); },
      final: function () { before(); heard = OF.LINES.length; phase = 'rec'; stop(true); read(); botFinal(); show(0); },
      script: function (r) {
        return r.w(700).then(function () { record(); return r.w(LINE3 * (OF.LINES.length - 1) + 700); })
          .then(function () { stop(); return r.w(1300 + 800); })
          .then(function () { read(); return r.w(2600); })
          .then(function () { show(1); botT.classList.add('in'); chat(BOT[0]); return r.w(4200); })
          .then(function () { chat(BOT[1]); return r.w(1100); })
          .then(function () { gstate(botG, 'listen'); chat(BOT[2]); return r.w(2400); })
          .then(function () { people[0].classList.add('talk'); chat(BOT[3]); return r.w(1500); })
          .then(function () { people[0].classList.remove('talk'); chat(BOT[4]); return r.w(3400); });
      }
    });
    before();
    function refit() { evenHeads(); fitNotes(); fitChat(); }
    evenHeads(); addEventListener('resize', refit);
    if (document.fonts) document.fonts.ready.then(refit);
  })();

  /* ---------- after the call: split into tasks, hand them out, bring back results ---------- */
  (function () {
    var root = $('[data-scene="agent"]'), list = $('.tk', root), sub = $('.tk-sub', root), runB = $('.tk-run', root), sum = $('.tk-sum', root);
    var T = [
      { ic: '#i-doc', t: 'Make the hiring plan deck', by: 'Ownflow', work: 'Building the slides', res: 'Hiring plan deck, 6 slides', ms: 2400 },
      { ic: '#lg-linear-k', t: 'Create tickets in Linear', by: 'Linear', work: 'Creating issues', res: 'ENG-142, ENG-143, ENG-144 created', ms: 1700 },
      { ic: '#lg-claude', t: 'Write the designer job post', by: 'Your agent, Claude Code', work: 'Your agent is writing', res: 'Draft in docs/hiring/designer.md', ms: 3000 },
      { ic: '#g-mail', t: 'Recap for Priya and Marco', by: 'Mail', work: 'Writing the recap', res: 'Draft waiting for you to send', ms: 1400 }
    ];
    var CK = '<svg aria-hidden="true"><use href="#g-check"/></svg>';
    var tm = [], phase = 'idle';
    function later(f, ms) { tm.push(setTimeout(f, reduced() ? 0 : ms)); }
    function stop() { tm.forEach(clearTimeout); tm = []; }
    function row(k) {
      var x = T[k], li = document.createElement('li'); li.setAttribute('data-s', 'q');
      li.innerHTML = '<span class="tk-ic" aria-hidden="true"><svg><use href="' + x.ic + '"/></svg></span><span class="tk-t">' + esc(x.t) + '</span><span class="tk-st">Queued</span><span class="tk-by">' + esc(x.by) + '</span><span class="tk-bar"><i></i></span>';
      list.appendChild(li); return li;
    }
    function setRun(li, k) {
      var x = T[k]; li.setAttribute('data-s', 'run');
      $('.tk-st', li).innerHTML = '<span class="shim">Working</span>'; $('.tk-by', li).textContent = x.by + ' · ' + x.work;
      var bar = $('.tk-bar i', li); bar.style.setProperty('--d', (x.ms / 1000) + 's'); void bar.offsetWidth; bar.style.width = '100%';
    }
    function setDone(li, k) { li.setAttribute('data-s', 'done'); $('.tk-st', li).innerHTML = CK + 'Done'; $('.tk-by', li).textContent = T[k].res; }
    function allDone() {
      phase = 'done'; S.glyph('idle'); sub.textContent = '4 tasks done'; runB.hidden = true;
      sum.innerHTML = '<b>All 4 done.</b> The recap waits for you to send it.'; sum.hidden = false;
      S.announce('All four tasks are done.');
    }
    function empty() { stop(); phase = 'idle'; list.innerHTML = ''; runB.hidden = true; sum.hidden = true; sub.textContent = 'The call just ended'; S.glyph('idle'); }
    function split() {
      empty(); phase = 'split'; S.glyph('work'); sub.innerHTML = '<span class="shim">Splitting the call into tasks</span>';
      T.forEach(function (x, k) { later(function () { row(k); if (k === T.length - 1) { phase = 'ready'; S.glyph('idle'); sub.textContent = '4 tasks from what you decided'; runB.hidden = false; } }, 700 + k * 450); });
    }
    function run() {
      if (phase !== 'ready') return;
      phase = 'run'; runB.hidden = true; S.glyph('work'); sub.innerHTML = '<span class="shim">Working on 4 tasks</span>';
      var rows = $$('li', list), left = rows.length;
      rows.forEach(function (li, k) {
        later(function () { setRun(li, k); }, k * 350);
        later(function () { setDone(li, k); left--; if (!left) allDone(); }, k * 350 + T[k].ms);
      });
      S.announce('Running four tasks.');
    }
    function finished() { empty(); T.forEach(function (x, k) { setDone(row(k), k); }); allDone(); }
    runB.addEventListener('click', function () { S.take(); run(); });
    var S = new Scene('agent', {
      hold: '.win',
      glyphs: function (root) { return $$('.home-h .gly', root); },
      halt: function () { stop(); },
      settle: function () { if (phase === 'split' || phase === 'run') finished(); },
      reset: function () { empty(); },
      final: function () { finished(); },
      script: function (r) {
        return r.w(800).then(function () { split(); return r.w(700 + T.length * 450 + 700); })
          .then(function () { return r.at(runB); }).then(function () { return r.press(runB); })
          .then(function () { run(); r.hide(); return r.w(3 * 350 + 3000 + 600); })
          .then(function () { return r.w(3600); });
      }
    });
  })();

  /* ---------- the iPhone keyboard: words in the field as you speak ---------- */
  (function () {
    var root = $('[data-scene="phone"]'), val = $('.ph-val', root), send = $('.ph-send', root), kb = $('.kb', root), kp = $('.kp', root);
    var island = $('.island', root), key = $('.kt-key', root), stage = $('.kp-stage', root);
    var fin = $('.kp-fin', root), can = $('.kp-can', root), s1 = $('.s1', stage), s2 = $('.s2', stage);
    var thread = $('.thread', root), tms = $$('.island .tm, .kp-tm', root);
    var st = 'ready', base = OF.ANNA_TYPED, i = 0, secs = 0, wordT = 0, tickT = 0, busyT = 0;
    function stopTimers() { clearInterval(wordT); clearInterval(tickT); clearTimeout(busyT); wordT = tickT = busyT = 0; }
    // the words arrive and the time runs; also used to carry on after a Pause
    function ticking() {
      clearInterval(wordT); clearInterval(tickT);
      wordT = setInterval(function () { if (i < OF.ANNA_SAID.length) { i++; addWord(); } }, 380);
      tickT = setInterval(function () { secs++; tms.forEach(function (t) { t.textContent = OF.mmss(secs); }); }, 1000);
    }
    // The panel while Ownflow transcribes: "Transcribing", the time and Keys leave, the stage lines take
    // the bars' place, and Finish loses its fill. A take of a few words skips cleanup, so it shows only the first line.
    // While Ownflow transcribes, the X and the time step back, the stage lines take the live mark's place, and the check
    // loses its fill. A take of a few words skips cleanup, so it shows only the first line.
    function panelPhase(p) {
      var busy = p !== 'rec';
      kp.classList.toggle('rec', !busy); kp.classList.toggle('kp-busy', busy);
      stage.hidden = !busy; fin.setAttribute('aria-disabled', String(busy));
      s1.classList.toggle('done', p === 'clean'); s2.hidden = p !== 'clean';
    }
    function field(streamed, fresh) {
      var h = esc(base);
      if (streamed != null) h += (base ? ' ' : '') + '<span class="stream">' + streamed + '</span>';
      if (fresh) h += (base ? ' ' : '') + '<span class="fresh">' + esc(fresh) + '</span>';
      val.classList.toggle('empty', !h.trim());
      val.innerHTML = h + '<i class="caret" aria-hidden="true"></i>';
    }
    // one new word at a time, so the words already in the field never re-render (no flicker)
    function addWord() {
      var st = $('.stream', val); if (!st) { field(words()); return; }
      st.insertAdjacentHTML('beforeend', (i > 1 ? ' ' : '') + '<span class="w">' + esc(OF.ANNA_SAID[i - 1]) + '</span>');
      val.classList.remove('empty');
    }
    function words() { return OF.ANNA_SAID.slice(0, i).map(function (x) { return '<span class="w">' + esc(x) + '</span>'; }).join(' '); }
    function keyFace() {}
    function start() {
      if (st === 'rec' || st === 'keys' || st === 'busy') return;
      stopTimers();
      if (st === 'done') base = val.textContent.trim();
      if (st === 'sent') base = '';
      st = 'rec'; i = 0; secs = 0;
      kp.hidden = false; panelPhase('rec'); keyFace(false);
      island.classList.add('live'); tms.forEach(function (t) { t.textContent = '0:00'; }); S.glyph('listen'); send.disabled = true;
      if (reduced()) { i = OF.ANNA_SAID.length; field(words()); tickT = setInterval(function () { secs++; tms.forEach(function (t) { t.textContent = OF.mmss(secs); }); }, 1000); }
      else { field(''); ticking(); }
      S.announce('Recording. Your words go into the message as you speak.');
    }
    function finalText() {
      if (i >= OF.ANNA_SAID.length) return OF.ANNA_FINAL;
      var w = OF.ANNA_SAID.slice(0, i).filter(function (x) { return x !== 'um'; }).join(' ');
      return w ? w + '.' : '';
    }
    function finish(now) {
      if (st !== 'rec' && st !== 'keys') return;
      stopTimers(); st = 'busy';
      kp.hidden = false; panelPhase('transcribe'); keyFace(false); S.glyph('work');
      function done() {
        busyT = 0;
        var t = finalText();
        if (!base && t) t = t.charAt(0).toUpperCase() + t.slice(1);
        if (t) field(null, t); else field(null);
        st = 'done'; kp.hidden = true; panelPhase('rec'); island.classList.remove('live'); S.glyph('idle'); send.disabled = !val.textContent.trim();
        S.announce(t ? 'Finished. The message reads: ' + val.textContent.trim() : 'Nothing was heard.');
      }
      // cleanup runs only for a take of more than three words
      function clean() { if (i > 3) { panelPhase('clean'); busyT = setTimeout(done, 900); } else done(); }
      if (reduced() || now) done(); else busyT = setTimeout(clean, 800);
    }
    function cancel() {
      if (st !== 'rec' && st !== 'keys') return;
      stopTimers(); st = 'ready'; kp.hidden = true; keyFace(false); island.classList.remove('live'); S.glyph('idle');
      field(null); send.disabled = !base;
      S.announce('Cancelled. The words came out of the message.');
    }
    function sendMsg() {
      var t = val.textContent.trim(); if (!t || send.disabled) return;
      var p = document.createElement('p'); p.className = 'bb out'; p.textContent = t; thread.appendChild(p);
      base = ''; field(null); send.disabled = true; st = 'sent';
      S.announce('Sent.');
    }
    key.addEventListener('click', function () { S.take(); if (st === 'keys') finish(); else start(); });
    fin.addEventListener('click', function () { S.take(); finish(); });
    can.addEventListener('click', function () { S.take(); cancel(); });
    send.addEventListener('click', function () { S.take(); sendMsg(); });
    var S = new Scene('phone', {
      glyphs: function (root) { return $$('.island .gly, .kp-g .gly', root); },
      busy: function () { return st === 'busy'; },
      halt: function () { stopTimers(); },
      resume: function () { if (st === 'rec' || st === 'keys') ticking(); },
      settle: function () { if (st === 'busy') { clearTimeout(busyT); busyT = 0; st = 'rec'; finish(true); } },
      reset: function () {
        stopTimers(); st = 'ready'; base = OF.ANNA_TYPED; i = 0;
        $$('.bb.out:not(.old)', thread).forEach(function (b) { b.remove(); });
        kp.hidden = true; panelPhase('rec'); keyFace(false); island.classList.remove('live'); field(null); send.disabled = false;
      },
      final: function () { this.reset(); st = 'done'; field(null, OF.ANNA_FINAL); send.disabled = false; },
      script: function (r) {
        return r.w(1200).then(function () { return r.at(key); }).then(function () { return r.press(key); })
          .then(function () { start(); r.hide(); return r.w(OF.ANNA_SAID.length * 380 + 800); })
          .then(function () { return r.at(fin); }).then(function () { return r.press(fin); })
          .then(function () { finish(); r.hide(); return r.w(800 + 900 + 1300); })
          .then(function () { return r.at(send); }).then(function () { return r.press(send); })
          .then(function () { sendMsg(); r.hide(); return r.w(2800); });
      }
    });
    field(null);
  })();

  /* ---------- the team account page ---------- */
  (function () {
    var root = $('[data-scene="dash"]'), hrs = $('.d-hrs', root), hm = $('.d-hm', root), mt = $('.d-mt', root), nd = $('.d-nd', root), nt = $('.d-nt', root);
    var pm = $('.d-pm', root), ph = $('.d-ph', root), notesBox = $('.d-notes', root), sgBox = $('.d-sg', root), notesInit = notesBox.innerHTML, glyphRow = $('.nrow .gly', root).outerHTML;
    var SG = [
      { t: 'Marco promised the contractor rates by Friday. Remind him on Thursday morning?', fr: 'From “Hiring plan”, today', a: 'Remind Marco', ok: 'Marco gets a reminder on Thursday at 9:00.' },
      { t: 'Three meetings this week ended without the notes shared. Share notes with everyone who attended, from now on?', fr: 'From this week’s meetings', a: 'Share by default', ok: 'Notes now go to everyone who attended.' },
      { t: '“Ship the new onboarding on the 15th” was decided in Design review, and nobody owns it. Give it to Priya?', fr: 'From “Design review”, today at 10:30', a: 'Give it to Priya', ok: 'Priya has it in her next steps.' }
    ];
    function sgHTML(s, k) {
      return '<div class="sg" data-k="' + k + '"><span>' + esc(s.t) + '</span><span class="fr">' + esc(s.fr) + '</span><span class="acts"><button type="button" class="fill" data-a="yes" data-cta-id="home-team_demo_accept_' + k + '">' + esc(s.a) + '</button><button type="button" data-a="no" data-cta-id="home-team_demo_dismiss_' + k + '">Dismiss</button></span></div>';
    }
    // "18 h 40" is drawn as 18, a small h, then 40, so the value reads as one number
    function setNums(h, m, n, t, pmW, phT) { hrs.innerHTML = esc(h).replace(' h ', '<small class="u">h</small>'); hm.style.width = m; mt.textContent = n; nt.textContent = t; pm.style.width = pmW; ph.textContent = phT; }
    function resetAll() {
      notesBox.innerHTML = notesInit; sgBox.innerHTML = sgHTML(SG[1], 1) + sgHTML(SG[2], 2);
      setNums('18 h 40', '46.7%', '37', '31', '52%', '5 h 10'); nd.textContent = '24';
    }
    function arrive(instant) {
      var row = document.createElement('div'); row.className = 'nrow fresh';
      row.innerHTML = glyphRow.replace(/data-state="\w+"/, 'data-state="' + (instant ? 'idle' : 'work') + '"') + '<span><b>Hiring plan</b>, Sam, Priya and Marco</span><span>' + (instant ? 'Just now' : 'Writing') + '</span>';
      notesBox.insertBefore(row, notesBox.firstChild);
      return row;
    }
    function settleRow(row) { if (!row) return; $('.gly', row).setAttribute('data-state', 'idle'); row.lastChild.textContent = 'Just now'; setNums('19 h 28', '48.7%', '38', '34', '60%', '5 h 58'); }
    function suggest() { sgBox.insertAdjacentHTML('afterbegin', sgHTML(SG[0], 0)); }
    function accept(el) { var k = +el.getAttribute('data-k'); $('.acts', el).outerHTML = '<span class="ok"><svg aria-hidden="true"><use href="#g-check"/></svg>' + esc(SG[k].ok) + '</span>'; S.announce(SG[k].ok); }
    sgBox.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-a]'); if (!b) return; S.take();
      var el = b.closest('.sg');
      if (b.getAttribute('data-a') === 'yes') accept(el); else { el.remove(); S.announce('Dismissed.'); }
    });
    var row = null;
    var S = new Scene('dash', {
      hold: '.win',
      glyphs: function (root) { return $$('.dbox h4 .gly', root); },
      settle: function () { if (row && $('.gly', row).getAttribute('data-state') !== 'idle') settleRow(row); S.glyph('idle'); },
      reset: function () { resetAll(); row = null; },
      final: function () { resetAll(); row = arrive(true); settleRow(row); suggest(); },
      // the first suggestion accepted: reserve() weighs it against the start and the finished state
      peak: function () { this.final(); accept($('.sg[data-k="0"]', sgBox)); },
      script: function (r) {
        var b;
        return r.w(1500).then(function () { row = arrive(false); S.glyph('work'); return r.w(1600); })
          .then(function () { settleRow(row); return r.w(900); })
          .then(function () { suggest(); return r.w(1300); })
          .then(function () { S.glyph('idle'); b = $('.sg[data-k="0"] [data-a="yes"]', sgBox); return r.at(b); })
          .then(function () { return r.press(b); })
          .then(function () { accept(b.closest('.sg')); r.hide(); return r.w(4200); });
      }
    });
    resetAll();
  })();

  /* ---------- visibility: play what is in view, stop what isn't, and let the nav mark follow ---------- */
  if ('IntersectionObserver' in window) {
    var th = []; for (var k = 0; k <= 20; k++) th.push(k / 20);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var s = scenes.filter(function (x) { return x.root === e.target; })[0]; if (!s) return;
        var vh = window.innerHeight, h = e.intersectionRect.height;
        s.vis = e.isIntersecting ? h : 0;
        var on = e.isIntersecting && h >= Math.min(vh * 0.45, e.boundingClientRect.height * 0.55);
        if (on && !s.inView) { s.inView = true; if (!s.paused && !s.manual) s.play(); }
        else if (!on && s.inView) { s.inView = false; s.leave(); }
      });
      mirror();
    }, { threshold: th });
    scenes.forEach(function (s) { io.observe(s.root); });
    // one-off moments: the dot that travels in "What leaves your Mac", and the footer mark blinking once
    var once = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        once.unobserve(e.target);
        if (e.target.classList.contains('pv')) e.target.classList.add('go');
        else if (!reduced()) { var g = $$('.gly', e.target); gstate(g, 'listen'); setTimeout(function () { gstate(g, 'work'); }, 1400); setTimeout(function () { gstate(g, 'idle'); }, 2600); }
      });
    }, { threshold: 0.5 });
    once.observe($('#big'));
  } else scenes.forEach(function (s) { s.inView = true; s.play(); });
  if (reduced()) scenes.forEach(function (s) { s.o.final(); s.glyph('idle'); s.say(TEXT.still); });
  else {
    // Reserve the finished height before anything plays, again once the web font is in, and after a resize for
    // the windows that aren't playing (a playing one measures itself when its loop starts again).
    var idleReserve = function () { scenes.forEach(function (s) { if (s.o.hold && !(s.inView && !s.paused) && !s.manual) { s.reserve(); s.o.reset(); } }); };
    scenes.forEach(function (s) { if (s.o.hold && !s.inView) { s.reserve(); s.o.reset(); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(idleReserve);
    var rzT = 0; window.addEventListener('resize', function () { clearTimeout(rzT); rzT = setTimeout(idleReserve, 250); });
  }

  /* ---------- the top bar: once the page scrolls, it gets smaller and turns ink ---------- */
  (function () {
    var nav = $('.nav'), on = null;
    function sync() { var s = window.scrollY > 24; if (s !== on) { on = s; nav.classList.toggle('scrolled', s); } }
    window.addEventListener('scroll', sync, { passive: true }); sync();
  })();

  /* ---------- "Send yourself the link", for a phone, where the Mac app can't be installed ---------- */
  // The system share sheet sends it wherever the person chooses. Where there is no share sheet, or it refuses, the
  // address is copied instead. Nothing is asked for, stored or sent to Ownflow.
  (function () {
    var box = $('.send-link');
    if (!box || !window.matchMedia) return;
    var link = 'https://ownflow.ai/download.html', said = $('[aria-live]', box);
    var narrowTouch = window.matchMedia('(pointer: coarse) and (max-width: 1100px)');
    function sync() { box.hidden = !narrowTouch.matches; }
    if (narrowTouch.addEventListener) narrowTouch.addEventListener('change', sync);
    sync();
    function byHand() { OF.say(said, 'Couldn’t copy. The address is ownflow.ai/download.html'); }
    function copy() {
      if (!navigator.clipboard || !navigator.clipboard.writeText) return byHand();
      navigator.clipboard.writeText(link).then(function () { OF.say(said, 'Link copied'); }, byHand);
    }
    $('button', box).addEventListener('click', function () {
      said.textContent = '';
      if (!navigator.share) return copy();
      // AbortError is the person closing the share sheet: leave their clipboard alone
      function refused(e) { if (!e || e.name !== 'AbortError') copy(); }
      try { Promise.resolve(navigator.share({ url: link })).catch(refused); } catch (e) { refused(e); }
    });
  })();
})();
