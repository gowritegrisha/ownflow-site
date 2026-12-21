const IC = {{icons}}, SI = {{si}};
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const i = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="' + IC[n] + '"/></svg>';
const s = n => '<svg class="s' + (n === 'zoom' ? ' zm' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + SI[n] + '"/></svg>';
// ?still=1 shows every scene finished, as Reduce Motion does
const still = new URLSearchParams(location.search).get('still') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const html = document.documentElement, narrow = () => innerWidth <= 1100;
let paused = false;
html.classList.add('js'); if (still) html.classList.add('still');

/* ---------- drawing helpers ---------- */
const A = { own: 'assets/home/ownflow.webp', slack: 'assets/home/slack.webp', notion: 'assets/home/notion.webp', claude: 'assets/home/claude.webp', cursor: 'assets/home/cursor.webp', mira: 'assets/home/mira.webp', leo: 'assets/home/leo.webp', alex: 'assets/home/alex.webp' };
const img = n => '<img src="' + A[n] + '" alt="">';
const mt = '<span class="mt"><i></i><i></i><i></i><i></i><i></i></span>';
const gmail = '<svg viewBox="0 0 88 66"><use href="#ml"/></svg>', gmeet = '<svg viewBox="0 0 88 72"><use href="#gm"/></svg>';
const mailIcon = gmail;
const row = (icon, app, text, time, cls = '') => '<div class="dr ' + cls + '">' + icon + '<div><b>' + app + '</b><div>' + text + '</div></div><small>' + time + '</small></div>';
const pane = (n, bar, body) => '<div class="pane p' + n + '"><div class="bar">' + bar + '</div>' + body + '</div>';
const split = (rows, a, b, cls = '') => '<div class="spl p1 ' + cls + '" style="--sp:' + rows + '">' + a + b + '</div>';
const sub = (bar, body) => '<div class="pane"><div class="bar">' + bar + '</div>' + body + '</div>';
const stat = (a, b, c) => '<div class="stat' + (c.length > 30 ? ' lg' : '') + '"><span><i class="dot"></i>' + a + '</span><span class="hm">' + b + '</span><span class="r">' + c + '</span></div>';
const ask = t => '<div class="ask">' + t + '<i>' + i('up') + '</i></div>';
const side = (on, rec) => '<aside class="sb"><div class="lt"><i></i><i></i><i></i>Ownflow</div><p class="q">' + i('find') + 'Search</p>'
  + [['home', 'Home'], ['wave', 'Dictation'], ['chat', 'Ask'], ['plug', 'Connect']].map(([k, t]) => '<p class="' + (on === t ? 'on' : '') + '">' + i(k) + t + '</p>').join('')
  + '<h6>Today</h6>' + [['Pilot kickoff', '10:00', 1], ['Room options', '9:12'], ['Reply to Nina', '8:40']].map(([t, h, m]) => '<p class="' + (m && on === 'note' ? 'on' : '') + '">' + (m && rec ? '<span class="dot h"></span>' : i(m ? 'wave' : 'note')) + '<em>' + t + '</em><span>' + (m && rec ? 'now' : h) + '</span></p>').join('')
  + '<h6>Yesterday</h6>' + ['Workshop planning', 'Floor plan notes', 'Call with the studio'].map(t => '<p>' + i('note') + '<em>' + t + '</em></p>').join('')
  + '<h6>Last week</h6>' + ['Budget for the spring'].map(t => '<p>' + i('wave') + '<em>' + t + '</em></p>').join('')
  + '<p class="low">' + i('phone') + 'iPhone keyboard</p><p>' + i('gear') + 'Settings</p></aside>';
const tile = (who, face) => '<div data-p="' + who + '">' + img(face) + mt + '<span>' + who + '</span></div>';
const meet = () => '<div class="meet"><div class="gr">' + tile('Mira', 'mira') + tile('Leo', 'leo') + tile('You', 'alex')
  + '<div class="bot">' + img('own') + '<span>Ownflow notetaker</span></div></div><div class="ct">' + ['mic', 'cam', 'smile', 'more', 'end'].map(k => '<i>' + i(k) + '</i>').join('') + '</div></div>';
const line = (time, who, text) => '<div class="tl' + (who === 'You' ? ' y' : '') + '" data-w="' + who + '"><time>' + time + '</time><div><b>' + who + '</b>' + text + '</div></div>';
const chip = (icon, text, cls = '') => '<span class="chip ' + cls + '">' + icon + text + '</span>';
/* The shortcut the first scene shows: one value. The keycaps and the status line both read it. */
const SHORTCUT = [['⌥', 'option'], ['⌘', 'command']];
const key = SHORTCUT.map(([c, n]) => '<span class="fn"><i>' + c + '</i><em>' + n + '</em></span>').join('');
const shortcutText = SHORTCUT.map(k => k[0]).join(' ') + ' to talk';

/* ---------- one timeline per scene ----------
   A scene lists its steps once. Normally each step gets a timer. When motion is off,
   or the visitor pauses, every step runs at once, so the still frame is the end state. */
function play(root, scene, bag, done) {
  const steps = [], at = (ms, f) => steps.push([ms, f]), el = x => typeof x === 'string' ? $(x, root) : x;
  const kit = {
    at, el, root,
    show: (x, ms) => at(ms, () => $$(x, root).forEach(e => e.classList.add('on'))),
    cls: (x, c, ms, on = true) => at(ms, () => el(x) && el(x).classList.toggle(c, on)),
    put: (x, h, ms) => at(ms, () => { if (el(x)) el(x).innerHTML = h }),
    type: (x, text, ms, dur) => { const w = text.match(/\S+\s*/g); w.forEach((_, k) => at(ms + dur * k / w.length, () => { if (el(x)) el(x).textContent = w.slice(0, k + 1).join('') })) },
    view: (n, ms) => at(ms, () => { root.dataset.v = n }),
    move: (x, ms, fx = .5, fy = .5) => at(ms, () => {
      const p = $('.ptr', root), t = el(x); if (!p || !t || !t.offsetWidth) { if (p) p.style.opacity = 0; return }
      const a = root.getBoundingClientRect(), b = t.getBoundingClientRect(), z = a.width / root.offsetWidth || 1;
      p.style.opacity = 1; p.style.transform = 'translate(' + ((b.left - a.left + b.width * fx) / z - 4) + 'px,' + ((b.top - a.top + b.height * fy) / z - 3) + 'px)';
    }),
    tap: ms => { at(ms, () => $('.ptr', root) && $('.ptr', root).classList.add('dn')); at(ms + 170, () => $('.ptr', root) && $('.ptr', root).classList.remove('dn')) },
  };
  scene(kit);
  steps.sort((a, b) => a[0] - b[0]);
  if (done) { steps.forEach(x => x[1]()); const p = $('.ptr', root); if (p) p.remove() }
  else steps.forEach(([ms, f]) => bag.push(setTimeout(f, ms)));
}
const stop = bag => { bag.forEach(clearTimeout); bag.length = 0 };
const ptr = '<div class="ptr"><svg viewBox="0 0 22 26"><path d="M3 2l15.500 14.200-7.300.5 4.100 7.700-3.300 1.600-4-7.900L3 23z" fill="#111" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/></svg></div>';

/* ---------- the six scenes ---------- */
const CHOICE = [{"icon": "lap", "name": "On this Mac", "line": "A local model. The audio stays here. Free.", "facts": ["Stays on this Mac", "Nobody new", "Nothing. It’s free"]}, {"icon": "cloud", "name": "Ownflow cloud", "line": "Your Mac captures the call. A larger model transcribes it.", "facts": ["Goes to Ownflow", "Nobody new", "An account"]}, {"icon": "bot", "name": "Ownflow bot", "line": "A visible notetaker joins this Google Meet by invitation.", "facts": ["The bot records the call", "One visible guest", "An account"]}];
const CONNECTORS = ["googlemeet", "zoom", "slack", "googlecalendar", "gmail", "microsoftteams", "claude", "openai", "cursor"];
const WORDS = ['I’ll send the invitations to all five teams before lunch today.', 'Add a read-only mode to the project folder and keep the current tests green.'];
const mail = 'Hi everyone,\n\nThank you for joining the pilot. You can open the project folder now. Access is read-only until our first review on Friday at six.\n\nIf the link asks you to sign in twice, tell me and I’ll fix it.\n\nAlex';
const SCENES = [
  { id: 'dictate', tab: 'Dictate anywhere', ms: 10500, text: 'A person holds one key and talks. The words land in a Slack message, then in Cursor, and both stay in the dictation history.',
    html: () => side('Dictation')
      + pane(0, i('wave') + 'Dictation', '<div class="in"><div class="ti" style="margin-bottom:12px">Today</div><div class="dl">'
        + row(img('cursor'), 'Cursor', WORDS[1], 'now', 'new n2') + row(img('slack'), 'Slack', WORDS[0], 'now', 'new n1')
        + row('<span class="ic">' + gmail + '</span>', 'Gmail', 'Hi Nina, the floor plan is ready. I’ll bring a printed copy on Friday.', '9:32')
        + row(img('notion'), 'Notion', 'Start with five teams, collect feedback on Friday, then decide what to change.', '8:55')
        + row(img('claude'), 'Claude', 'Compare the two room options for twelve people and tell me what I’m missing.', '8:41')
        + row(img('slack'), 'Slack', 'Morning! I’m in from ten, the studio has the keys.', '8:20')
        + '</div><div class="keys">' + key + '<div><b>Hold to talk</b><small>Let go, and the words are there</small></div><small class="r">Works in any app</small></div></div>')
      + split('316px 1fr',
        sub(img('slack') + '# pilot', '<div class="sl"><div class="m"><span class="av l">L</span><div><b>Leo</b> <small>9:40</small><br>The link works on desktop and phone now.</div></div><div class="m"><span class="av" style="background:#7a5ea8">N</span><div><b>Nina</b> <small>9:41</small><br>Great. Who tells the five teams, and when?</div></div><div class="c c1"><span class="ph0 w1" data-p="Message #pilot"></span><div><span>＋ Aa ☺ @</span><i>➤</i></div></div></div><div class="pill say s1 hot" style="bottom:116px"><span class="ecl"></span>' + mt + '<span class="tx"></span></div>'),
        sub(img('cursor') + 'Cursor', '<div class="cs"><div class="u">Open the project folder to the five pilot teams.</div><div class="g">Read 4 files</div><div>Done. All five teams can open it. Should they be able to edit?</div><div class="c c2"><span class="ph0 w2" data-p="Plan, build, ask anything"></span><div>Agent<i>' + i('up') + '</i></div></div></div><div class="pill say s2 hot" style="bottom:112px"><span class="ecl"></span>' + mt + '<span class="tx"></span></div>'))
      + stat('Parakeet on this Mac', shortcutText, 'Free, no account') + ptr,
    run: k => {
      k.view(1, 0);
      const keys = (on, ms) => k.at(ms, () => $$('.fn', k.root).forEach(e => e.classList.toggle('dn', on)));
      const speak = (n, t0) => {
        k.move('.c' + n, t0, .3, .3); k.tap(t0 + 800); k.cls('.c' + n, 'foc', t0 + 860);
        keys(true, t0 + 1150); k.cls('.s' + n, 'on', t0 + 1200);
        k.type('.s' + n + ' .tx', WORDS[n - 1], t0 + 1600, 2100);
        keys(false, t0 + 3950); k.cls('.s' + n, 'on', t0 + 4000, false);
        k.put('.w' + n, '<span class="land">' + WORDS[n - 1] + '</span>', t0 + 4080); k.show('.n' + n, t0 + 4300);
      };
      speak(1, 250); k.cls('.c1', 'foc', 5700, false); speak(2, 4950);
    } },
  { id: 'transcribe', tab: 'Transcribe meetings', ms: 11000, text: 'A Google Meet with three people. Each line of the transcript appears with the time and the name of the person who said it.',
    html: () => side('note', 1)
      + pane(0, i('note') + 'Pilot kickoff', '<div class="in"><div class="ti">Pilot kickoff</div><div class="chips"><span class="chip rec"><i class="dot h"></i>Recording <span class="tmr">00:00</span></span>' + chip(i('lap'), "On this Mac") + '</div><div class="tls">'
        + line('00:02', 'Mira', 'Are we ready to open this up?')
        + line('00:05', 'You', 'Almost. I’d start small. Let’s invite five teams, and for now let them view the files without changing anything.')
        + line('00:13', 'Mira', 'Five sounds good. Can you reach out?')
        + line('00:16', 'You', 'I’ll send the invitations today.')
        + line('00:19', 'Leo', 'I’ll check the link on a phone first. If it asks people to sign in twice, I’ll tell you.')
        + line('00:26', 'Mira', 'And when do we look at the feedback?')
        + line('00:29', 'You', 'Friday at six. If anyone can change a file, we pause.')
        + '</div>' + ask('Ask about this meeting') + '</div>')
      + pane(1, gmeet + 'Google Meet<span class="r">Pilot kickoff</span>', meet())
      + stat("Transcribing on this Mac", "Nobody new joined the call", "Free, no account") + ptr,
    run: k => {
      k.view(1, 0); k.view(0, 1900);
      const t = $$('.tl', k.root), when = [500, 1700, 3300, 4300, 5300, 7000, 8100];
      t.forEach((e, n) => k.at(when[n], () => {
        e.classList.add('on'); const b = $('.tls', k.root); b.scrollTop = b.scrollHeight;
        $$('.gr>[data-p]', k.root).forEach(x => x.classList.toggle('t', x.dataset.p === e.dataset.w));
        $('.tmr', k.root).textContent = $('time', e).textContent;
      }));
      for (let n = 0; n < 4; n++) k.at(8900 + n * 450, () => { $('.tmr', k.root).textContent = '00:3' + (1 + n) });
    } },
  { id: 'local_cloud_bot', tab: "Local, cloud or bot", ms: 10000, text: "A choice before the call: a local model, the Ownflow cloud, or a visible notetaker that asks first.",
    html: () => side('note')
      + pane(0, i('note') + 'Pilot kickoff', '<div class="in"><div class="ti">Pilot kickoff</div><div class="chips">' + chip(gmeet, 'Google Meet') + chip(i('cal'), 'Today, 10:00') + chip(i('ppl'), '3 people') + '</div><div class="sheet"><div class="ti">' + "How should we take notes?" + '</div>'
        + CHOICE.map(o => '<div class="op">' + i(o.icon) + '<div><b>' + o.name + '</b>' + o.line + '</div><i></i></div>').join('') + '<span class="btn p">Use for this meeting</span></div>'
        + '<div class="facts"><p>The audio<b class="f0"></b></p><p>In the call<b class="f1"></b></p><p>You need<b class="f2"></b></p></div></div>')
      + pane(1, gmeet + 'Google Meet<span class="r" id="rt"></span>', meet())
      + stat('You choose for each meeting', '', "Local is free. Cloud and bot need an account") + ptr,
    run: k => {
      k.view(0, 0);
      const o = $$('.op', k.root), set = n => () => {
        o.forEach((e, j) => e.classList.toggle('on', j === n)); CHOICE[n].facts.forEach((f, j) => { $('.f' + j, k.root).textContent = f });
        $('#rt').textContent = { 'Stays on this Mac': 'Audio stays on this Mac', 'Goes to Ownflow': 'Audio goes to Ownflow' }[CHOICE[n].facts[0]] || 'Bot joins the call'; $('.bot', k.root).classList.toggle('on', CHOICE[n].icon === 'bot');
      };
      $('[data-p=Mira]', k.root).classList.add('t'); set(0)();
      o.forEach((e, n) => { const t = 500 + n * 2300; k.move(e, t, .82, .5); k.tap(t + 800); k.at(t + 860, set(n)) });
      const e = 500 + (o.length - 1) * 2300 + 1700;
      const m = t => '<div class="toast">' + t + '</div>';
      k.at(e, () => $('.meet', k.root).insertAdjacentHTML('beforeend', m('<b>Ownflow notetaker</b>I take notes for Alex. Reply “ok” to let me start.')));
      k.at(e + 1300, () => $('.meet', k.root).insertAdjacentHTML('beforeend', m('<b>Mira</b>ok')));
      k.view(1, e - 400); 
    } },
  { id: 'next_steps', tab: 'Next steps', ms: 11000, text: 'The meeting becomes a short summary and three next steps. One opens an email draft, another a calendar event. Nothing is sent without approval.',
    html: () => side('note')
      + pane(0, i('note') + 'Pilot kickoff', '<div class="in sum"><div class="ti">Pilot kickoff</div><div class="chips">' + chip(i('wave'), 'Summary') + '<span class="chip" style="background:none">' + i('note') + 'Transcript</span>' + '</div><h5 style="margin-top:0">What we agreed</h5><ul><li>Start with five teams and read-only access.</li><li>Leo checks the link on a phone before anyone gets it.</li><li>Pause if anyone can change a file.</li><li>Collect feedback at Friday’s review.</li></ul><h5>Next steps</h5><div class="nr a n1">' + '<span class="ic" style="width:20px;height:20px">' + gmail + '</span>' + '<em>Send five invitations</em><small>Draft ready</small></div><div class="nr a n2">' + i('cal') + '<em>Friday review with Mira and Leo</em><small>18:00</small></div><div class="nr a n3">' + i('phone') + '<em>Leo tests the link on a phone</em><small>Tomorrow</small></div><h5>My notes</h5><p style="color:#a9a9a5">Ask Nina which room has the large screen. Bring printed floor plans.</p>' + ask('Ask about this meeting') + '</div>')
      + split('1.35fr 1fr',
        sub(mailIcon + "Draft in Gmail", '<div class="gmail"><div><p>To <b>Mira, Leo and three others</b></p><p>Subject <b>Your invitation to the pilot</b></p><div class="bd"><span class="ml"></span></div><div class="ft"><i>Send</i>' + "You send it. Ownflow only drafts." + '</div></div></div>'),
        sub(s('googlecalendar') + 'Calendar', '<div class="gcal"><div class="dy">Friday</div><div class="hr"><time>16:00</time><div><span class="eb o">Print the floor plans</span></div></div><div class="hr"><time>17:00</time><div></div></div><div class="hr"><time>18:00</time><div><span class="eb a ev1">Friday review<br>Mira, Leo and you</span></div></div><div class="hr"><time>19:00</time><div></div></div></div>'), 'one')
      + stat('Nothing is sent without you', '', 'AI with your account') + ptr,
    run: k => {
      k.view(0, 0); k.show('.n1', 300); k.show('.n2', 600); k.show('.n3', 900);
      k.move('.n1', 1300, .6, .5); k.tap(2100); k.cls('.n1', 'on2', 2150); k.view(1, 2500);
      k.type('.ml', mail, 2500, 3000);
      k.move('.n2', 5700, .6, .5); k.tap(6500); k.cls('.n1', 'on2', 6550, false); k.cls('.n2', 'on2', 6550); k.show('.ev1', 6900);
      k.move('.ft i', 8100, .55, .6);
    } },
  { id: 'ask_notes', tab: 'Ask your notes', ms: 10500, text: 'Ownflow answers a question from past meetings and shows the line it came from. Claude reads the same meeting and writes a checklist.',
    html: () => side('Ask')
      + pane(0, i('chat') + 'Ask', '<div class="in"><div class="qb a q1">What did I promise this week?</div><div class="ev a q2" style="margin-top:18px">' + i('note') + 'Read 3 meetings</div><div class="a q3"><p style="margin-bottom:9px">Two things are still open:</p><p><b>Five invitations</b>, before lunch today, once Leo confirms the link.</p></div><p class="a q4" style="margin-top:8px"><b>A printed floor plan</b> for Nina on Friday.</p><div class="src a q5"><span class="chip c1">' + i('wave') + 'Pilot kickoff 00:16</span><span class="chip">' + i('note') + 'Reply to Nina</span></div><div class="qt a q6"><b>Pilot kickoff, 00:13 to 00:26</b>Mira: Five sounds good. Can you reach out?<br>You: <mark>I’ll send the invitations today.</mark><br>Leo: I’ll check the link on a phone first.</div><div class="qb a q7" style="margin-top:18px">And what did we say about Friday?</div><p class="a q8" style="margin-top:14px">You meet at six to look at the feedback. If anyone can change a file before then, the pilot pauses.</p>' + ask('Ask a follow-up') + '</div>')
      + pane(1, img('claude') + 'Claude', '<div class="cl"><div class="q a r1">Turn my promises from Pilot kickoff into a checklist</div><div class="t a r2"><span>' + img('own') + 'Read “Pilot kickoff” from Ownflow</span><small>Notes and transcript, read-only</small></div><div class="an a r3">Here is what you agreed to:</div><div class="an" style="margin-top:8px"><label class="a r4"><i></i>Wait for Leo’s phone test</label><label class="a r5"><i></i>Send five invitations before lunch</label><label class="a r6"><i></i>Bring questions to Friday’s review</label></div><div class="an a r7">The first one decides the rest. If the link asks people to sign in twice, Leo tells you, and the invitations wait.</div>' + ask('Reply to Claude') + '</div>')
      + stat("Claude can read 3 meetings", 'Read-only, every read is logged', 'AI with your account') + ptr,
    run: k => {
      k.view(0, 0); [300, 1100, 1800, 2500, 3100].forEach((t, n) => k.show('.q' + (n + 1), t));
      k.move('.c1', 3700, .6, .6); k.tap(4500); k.show('.q6', 4600); k.at(6100, () => { if (!narrow()) $('.q7', k.root).classList.add('on') }); k.at(7100, () => { if (!narrow()) $('.q8', k.root).classList.add('on') });
      k.view(1, 6300); [900, 2100, 3400, 4200, 5000, 5800, 7000].forEach((t, n) => k.show('.r' + (n + 1), narrow() ? 6400 + t / 3 : t));
    } },
  { id: 'iphone', tab: 'On your iPhone', ms: 10000, phone: 1, text: 'The Ownflow keyboard on iPhone. A tap on Dictate, one spoken sentence, and the reply is in the message field.' },
];

/* ---------- the phone ---------- */
const REPLY = 'Yes, the doors open at seven. I’ll send the invites.';
const press = (k, x, ms) => { k.cls(x, 'dn', ms); k.cls(x, 'dn', ms + 170, false) };
const keyboard = t0 => k => {
  k.put('.fl', '', 0); press(k, '.dc', t0); k.cls('.kb', 'on', t0 + 200); k.put('.dc em', 'Done', t0 + 200);
  k.type('.fl', REPLY, t0 + 800, 2700); press(k, '.dc', t0 + 4000); k.cls('.kb', 'on', t0 + 4150, false); k.put('.dc em', 'Dictate', t0 + 4150);
  k.put('.fl', '', t0 + 5700); k.show('.bu.new', t0 + 5700);
};
const library = k => {
  press(k, '.plus', 900); k.cls('.sess', 'on', 1100);
  k.type('.tw', 'Move the front desk to the left wall. The courtyard door stays open during the workshop, and the large table goes under the window.', 1900, 4200);
  for (let n = 1; n < 7; n++) k.put('.tmr', '00:0' + n, 1300 + n * 850);
  k.cls('.sess', 'on', 6900, false); k.show('.nt.new', 7200);
};

/* ---------- the tab strip ---------- */
const stageEl = $('#stage'), app = $('#app1'), hero = $('.ph', stageEl), heroHtml = hero.innerHTML, bag = [], tabsEl = $('#tabs'), list = $('[role=tablist]', tabsEl), pp = $('#pp');
let cur = 0, auto = !still, seen = still, next;
$('#panel').setAttribute('role', 'tabpanel');
list.innerHTML = SCENES.map((x, n) => '<button type="button" role="tab" id="tab' + n + '" aria-controls="panel" data-cta-id="home-app_demo_tab_' + x.id + '">' + x.tab + '</button>').join('');
const tabs = $$('[role=tab]', list);
function pick(n, done = still) {
  stop(bag); clearTimeout(next); const was = cur, x = SCENES[n], base = SCENES[x.phone ? 0 : n]; cur = n;
  tabs.forEach((b, k) => { b.setAttribute('aria-selected', k === n); b.tabIndex = k === n ? 0 : -1 });
  $('#panel').setAttribute('aria-labelledby', 'tab' + n); $('#scene_text').textContent = x.text; tabsEl.style.setProperty('--ms', x.ms + 'ms');
  if (list.scrollTo) list.scrollTo({ left: tabs[n].offsetLeft - 60, behavior: still ? 'auto' : 'smooth' });
  stageEl.classList.toggle('bk', !!SCENES[was].phone && !x.phone && !done); stageEl.classList.toggle('pp', !!x.phone);
  app.innerHTML = base.html(); hero.innerHTML = heroHtml;
  play(app, base.run, bag, done || !!x.phone);
  if (x.phone) play(hero, keyboard(1700), bag, done);
  if (auto && !done) next = setTimeout(() => pick((n + 1) % SCENES.length), x.ms);
}
function setAuto(on, hold) {
  auto = on; paused = !!hold; html.classList.toggle('paused', paused); tabsEl.classList.toggle('off', !on);
  pp.innerHTML = i(on ? 'pause' : 'play'); pp.setAttribute('aria-label', on ? 'Pause all animations' : 'Play the examples'); clearTimeout(next);
}
tabs.forEach((b, n) => {
  b.onclick = () => { setAuto(false); pick(n) };
  b.onkeydown = e => { const to = { ArrowRight: (n + 1) % 6, ArrowLeft: (n + 5) % 6, Home: 0, End: 5 }[e.key]; if (to === undefined) return; e.preventDefault(); setAuto(false); pick(to); tabs[to].focus() };
});
pp.onclick = () => { if (auto) { setAuto(false, true); pick(cur, true) } else { setAuto(true); pick(cur, false) } };
setAuto(auto); pick(cur, true);
if (still) pp.hidden = true;
else new IntersectionObserver(([e]) => { if (e.isIntersecting === seen) return; seen = e.isIntersecting; if (!auto) return; if (seen) pick(cur); else { stop(bag); clearTimeout(next) } }, { rootMargin: '-60px' }).observe(stageEl);

/* ---------- the second window: a day in Ownflow ---------- */
const day = $('#app2'), ev = (n, icon, text) => '<div class="ev a e' + n + '">' + icon + '<span>' + text + '</span></div>', need = (dot, text, time, cls = '') => '<div class="nr ' + cls + '"' + (dot === 'done' ? ' style="color:#a9a9a5"' : '') + '><span class="dot ' + ({ now: 'h', wait: 'y' }[dot] || '') + '"></span><em>' + text + '</em><small>' + time + '</small></div>';
const tool = (icon, text, note) => '<div class="nr">' + icon + '<em>' + text + '</em><small>' + note + '</small></div>';
day.innerHTML = side('Home')
  + pane(0, i('home') + 'Friday, December 18', '<div class="in lg">' + ev(1, s('googlecalendar'), 'Calendar: <b>Pilot kickoff</b> at 10:00') + ev(2, s('googlemeet'), "Google Meet started. You chose <b>On this Mac</b>")
    + '<p class="a e3">' + "24 minutes with Mira and Leo. The transcript is on your Mac, with who said what." + '</p>' + ev(4, i('spark'), 'Wrote the summary')
    + '<p class="a e4">You agreed to start with five teams and read-only access. Leo checks the link on a phone before anyone gets an invitation.</p>'
    + ev(5, s('gmail'), 'Drafted <span class="chip">Invitation to the pilot</span>') + ev(6, s('googlecalendar'), 'Prepared <span class="chip">Friday review, 18:00</span>') + ev(7, s('claude'), 'Claude read <span class="chip">Pilot kickoff</span>')
    + '<p class="a e8" style="margin-top:4px">Two things need you before lunch.</p><div class="okc a e8"><b>Invitation to the pilot</b><p>To Mira, Leo and three others</p><div><span>Review</span><span>Later</span></div></div>' + ask('Ask about your day') + '</div>')
  + pane(1, i('bell') + 'Needs you<span class="r">2</span>', '<div class="in need"><h6>Needs you</h6>' + need('now', 'Send five invitations', 'Draft in Gmail', 'on') + need('now', 'Confirm Friday at six', 'Calendar') + '<h6>Waiting</h6>' + need('wait', 'Leo tests the link on a phone', 'Today') + need('wait', 'Nina picks a room', 'Tomorrow')
    + '<h6>Done</h6>' + need('done', 'Reply to Nina about the floor plan', '8:40') + need('done', 'Choose the larger room', 'Yesterday') + need('done', 'Send Dana the interview notes', 'Friday')
    + '<h6>Connected</h6>' + tool(s('googlecalendar'), 'Calendar', 'Selected events') + tool(s('gmail'), 'Gmail', 'Drafts only') + tool(s('claude'), 'Claude', "3 meetings, read-only") + tool(s('cursor'), 'Cursor', 'Read-only') + '</div>')
  + stat("Transcribed on this Mac", '', 'Summaries and drafts use your account');

/* ---------- connector lines ---------- */
const con = $('#con'), NODES = CONNECTORS;
con.innerHTML = '<svg></svg>' + NODES.map(n => '<div data-n="' + n + '">' + (n === 'mail' ? i('mail') : s(n)) + '</div>').join('');
function wires() {
  const cx = con.offsetWidth / 2, h = con.offsetHeight;
  $('svg', con).innerHTML = $$(':scope>div', con).filter(e => e.offsetWidth).map(e => {
    const x = e.offsetLeft + 23, p = 'M' + x + ' 46C' + x + ' ' + h * .82 + ' ' + cx + ' ' + h * .5 + ' ' + cx + ' ' + h;
    return '<path d="' + p + '"/><path class="g" data-n="' + e.dataset.n + '" d="' + p + '"/>';
  }).join('');
}
wires(); addEventListener('resize', wires);
function pulse(n) {
  const g = $('path.g[data-n=' + n + ']', con), b = $('div[data-n=' + n + ']', con); if (!g || !b) return;
  g.classList.remove('run'); g.getBoundingClientRect(); g.classList.add('run'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 900);
}
const dayRun = k => {
  const w = 'gmail';
  [['googlecalendar', 1], ['googlemeet', 2], [0, 3], [0, 4], [w, 5], ['googlecalendar', 6], ['claude', 7], [0, 8]].forEach(([n, e], j) => { const t = 300 + j * 750; if (n && !still) k.at(t, () => pulse(n)); k.show('.e' + e, t + (n ? 650 : 100)) });
};
if (still) play(day, dayRun, [], true);
else {
  let ran = false, on = false, n = 0;
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !ran) { ran = Date.now(); play(day, dayRun, [], paused) } }, { threshold: .4 }).observe(con);
  setInterval(() => { if (on && !paused && !document.hidden && Date.now() - ran > 7500) pulse(NODES[n = (n + 3) % NODES.length]) }, 1300);
}

/* ---------- the iPhone section ---------- */
const hold = $('#hold'), phones = $$('.ph', hold), first = phones.map(p => p.innerHTML), sw = $$('#sw [aria-pressed]'), pz = $('#pz'), pbag = [], DEMOS = [[library, 8600], [keyboard(900), 7600]];
let running = false;
const label = () => { pz.innerHTML = i(running ? 'pause' : 'play'); pz.setAttribute('aria-label', running ? 'Pause the iPhone example' : 'Play the iPhone example') };
let shown = 0;
function phone(n, chain, done = still) {
  stop(pbag); shown = n; hold.classList.toggle('b', !!n); sw.forEach((b, k) => b.setAttribute('aria-pressed', k === n)); phones.forEach((p, k) => { p.innerHTML = first[k] });
  running = !done; label(); play(phones[n], DEMOS[n][0], pbag, done);
  if (!done) pbag.push(setTimeout(() => { if (chain && !n) phone(1); else { running = false; label() } }, DEMOS[n][1]));
}
sw.forEach((b, n) => { b.onclick = () => phone(n) });
pz.onclick = () => phone(shown, true, running);
phone(shown, false, true);
if (still) pz.hidden = true;
else { let ran = false; new IntersectionObserver(([e]) => { if (e.isIntersecting && !ran && !paused) { ran = true; phone(0, true) } }, { threshold: .45 }).observe(hold) }

/* ---------- small cards appear once ---------- */
const cards = $$('[data-in]');
if (still) cards.forEach(e => e.classList.add('in'));
else { const o = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target) } }), { threshold: .35 }); cards.forEach(e => o.observe(e)) }
$$('.menu a').forEach(a => { a.onclick = () => { $('.menu').open = false } });

/* ---------- footer: a voice drawn in pixels ---------- */
const cv = $('#wv'), x = cv.getContext('2d');
function wave(t) {
  const w = cv.width = cv.offsetWidth, h = cv.height = cv.offsetHeight, p = 7;
  for (let a = 0; a < w; a += p) {
    const u = a / w, e = Math.pow(Math.sin(u * Math.PI * 5 + .6), 2) * .7 + .3, v = Math.abs(Math.sin(a * .021 + t * .7) * Math.sin(a * .0083 - t * .4)), n = Math.round(e * v * h / p * .92);
    for (let k = 0; k < n; k++) { x.fillStyle = 'rgba(240,200,140,' + (.62 * (1 - k / n) + .05) + ')'; x.fillRect(a, h - (k + 1) * p, p - 2, p - 2) }
  }
}
wave(2);
if (!still) { let on = false, l = 0; new IntersectionObserver(([e]) => { on = e.isIntersecting }).observe(cv); (function f(t) { if (on && !paused && t - l > 70) { l = t; wave(2 + t / 1000) } requestAnimationFrame(f) })(0) }
