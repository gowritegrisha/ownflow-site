// Asserting checks for the built home page over CDP, in one headless Chrome. Serve the repo root, then run under the
// Chrome lock:
//   python3 -m http.server 8090 --bind 127.0.0.1
//   node _src/home/tools/check-home.mjs http://127.0.0.1:8090/ <screenshot dir> [1440:m,390:m,1440:r,390:r]
// m = motion on, r = Reduce Motion. Prints PASS or FAIL per check and writes screenshots to <screenshot dir>, which must be
// outside the repo. CHROME_PATH picks another Chrome.
// Checks what a browser can see: every band fits one screen at 1440 x 900 and 390 x 844, no sideways scroll, autoplay,
// Reduce Motion, nothing running out of view, no console errors, no dead links, no request to another host, the keyboard,
// "Send yourself the link", the demos, the privacy wording, the bot's scripted words, brand marks and the type scale.
// The analytics choice is stored as "denied" before each load, because the banner covers the bottom of the screen.
// Phone widths emulate touch, so they are measured with what a phone shows.
// Visible copy is read with innerText: textContent includes hidden text.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const [url, outDir, cfgArg] = process.argv.slice(2);
if (!url || !outDir) { console.error('usage: node check-home.mjs <page url> <screenshot dir> [1440:m,390:m,1440:r,390:r]'); process.exit(2); }
const tmp = process.env.SHOT_TMP || tmpdir();
// 'none' skips the band configurations and runs the widths, keyboard, share and host checks only
const cfgs = cfgArg === 'none' ? [] : (cfgArg || '1440:m,390:m,1440:r,390:r').split(',');
mkdirSync(outDir, { recursive: true });
const origin = new URL(url).origin;
const port = 9333 + Math.floor(Math.random() * 400);
const prof = mkdtempSync(join(tmp, 'chr-'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--hide-scrollbars',
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions', 'about:blank'
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await sleep(250); } }
const tabs = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = tabs.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pending = new Map(); let logs = []; const requests = [];
ws.addEventListener('message', (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
  if (d.method === 'Network.requestWillBeSent') requests.push(d.params.request.url);
  if (d.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) logs.push(d.params.type + ' ' + d.params.args.map((a) => a.value ?? a.description).join(' '));
  if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') logs.push('LOG ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Network.enable');
// the same record analytics.js writes for "Don't allow"
await send('Page.addScriptToEvaluateOnNewDocument', { source: "try{localStorage.setItem('ownflow_analytics_consent',JSON.stringify({choice:'denied',version:2,saved_at:new Date().toISOString()}))}catch(e){}" });
await send('Emulation.setFocusEmulationEnabled', { enabled: true });

const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error('eval: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text) + ' in ' + expression.slice(0, 120));
  return r.result.result.value;
};
const kd = (code, key, extra = {}) => send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: 16, ...extra });
const ku = (code, key, extra = {}) => send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: 16, ...extra });
const shiftDown = () => kd('ShiftRight', 'Shift', { location: 2, modifiers: 8 });
const shiftUp = () => ku('ShiftRight', 'Shift', { location: 2, modifiers: 0 });
const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
const click = async (sel) => {
  // a demo taller than the window can have its Pause below the fold: bring the target into view first
  const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'nearest',behavior:'instant'});const b=e.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  if (!r) throw new Error('no element ' + sel);
  await mouse('mousePressed', r.x, r.y); await sleep(60); await mouse('mouseReleased', r.x, r.y);
};
const center = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({block:'center',behavior:'instant'})`);
const text = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)})||{}).textContent`);
// what a sighted visitor can read: innerText leaves out what CSS hides
const seen = (sel) => ev(`(document.querySelector(${JSON.stringify(sel)})||{}).innerText`);
const shot = async (name) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); writeFileSync(join(outDir, name + '.jpg'), Buffer.from(s.result.data, 'base64')); };

const sc = (n) => `[data-scene="${n}"]`;
const PLAYING = ['hero', 'dict', 'rw', 'meet', 'agent', 'phone', 'dash'];
// The type scale: the sizes text may use, outside the iPhone drawing, the footer lockup and avatar initials
const SCALE = { 1440: [72, 48, 28, 20, 18, 15, 13, 12], 390: [38, 30, 22, 17, 16, 15, 14, 13, 12] };
const STILL = 'Shown finished, because your device asks for less motion. Everything in it still works.';
const PLAN = {
  hello: "Hi, I'm Sam's AI notetaker from Ownflow. Sam can't join. If you agree, I'll transcribe this call into notes for Sam. Reply 'ok' to start, or type 'Ownflow, leave'.",
  on: "Notes are on. Type 'Ownflow, leave' and I'll leave and delete what I noted.",
  fixed: "I can't answer for Sam. I've added your question to Sam's notes.",
  ask: 'Ownflow, can we fund both roles?'
};
const BOT_NAME = "Ownflow, Sam's bot";
const CHAT = [[BOT_NAME, PLAN.hello], ['Marco', 'ok'], [BOT_NAME, PLAN.on], ['Priya', PLAN.ask], [BOT_NAME, PLAN.fixed]];
// any wording of "keeps no audio" or "records no audio"; dictation's and the Mac's own claims don't read like this
const NO_AUDIO = /\b(keeps?|kept|records?|recorded|stores?|stored|saves?|saved|retains?) no (audio|recording)|\bno (audio|recording)s? (is |are |gets? )?(kept|recorded|stored|saved|retained)|(never|doesn['’]t|does not|don['’]t|won['’]t|will not) (keeps?|records?|stores?|saves?|retains?)( any| the| your| its)? (audio|recording)|\baudio (is |gets )?(never|not) (kept|recorded|stored|saved)|\bwithout (keeping|recording|storing|saving)( any| the)? audio/i;
// straight quotes, for comparing with the scripted words
const q = (s) => String(s).replace(/[‘’]/g, "'");
// run in the page: the chat as it stands, with the bot's mark and what of it is whole in the panel
const CHAT_NOW = `(()=>{const r=document.querySelector('[data-scene="meet"]'),shown=r.querySelector('.mt-call').checkVisibility(),box=e=>e.getBoundingClientRect(),side=box(r.querySelector('.gm-side')),cc=r.querySelector('.cc'),pin=r.querySelector('.cc-pin li'),log=r.querySelector('.cc-log'),newest=log.lastElementChild||pin;const within=(e,o)=>{const a=box(e),b=box(o);return a.height>0&&a.top>=b.top-0.5&&a.bottom<=b.bottom+0.5&&a.left>=b.left-0.5&&a.right<=b.right+0.5};return {chat:[...r.querySelectorAll('.cc li')].map(l=>{const b=l.querySelector('b').cloneNode(true);b.querySelector('small').remove();return [b.textContent.trim(),l.querySelector('p').textContent]}),mark:r.querySelector('.ct.bot .gly').getAttribute('data-state'),pinWhole:shown&&!!pin&&within(pin,cc)&&box(cc).bottom<=side.bottom+0.5&&pin.querySelector('p').scrollWidth<=pin.querySelector('p').clientWidth+1&&getComputedStyle(cc).maskImage==='none',lastWhole:shown&&!!newest&&within(newest,newest===pin?cc:log),noticeSize:pin?getComputedStyle(pin.querySelector('p')).fontSize:''}})()`;
// run in the page: which chat messages a visitor can read whole. A message counts only if it, its name, its time and its
// words lie inside both its list and the chat panel, with no fade over its list, and for the replies the log is clear of
// the pinned notice.
const CHAT_SEEN = `(()=>{const r=document.querySelector('[data-scene="meet"]'),box=e=>e.getBoundingClientRect(),side=r.querySelector('.gm-side'),cc=r.querySelector('.cc'),pin=r.querySelector('.cc-pin'),log=r.querySelector('.cc-log');const within=(e,o)=>{const a=box(e),b=box(o);return a.height>0&&a.top>=b.top-0.5&&a.bottom<=b.bottom+0.5&&a.left>=b.left-0.5&&a.right<=b.right+0.5};const bare=e=>getComputedStyle(e).maskImage==='none',clear=l=>bare(cc)&&box(cc).bottom<=box(side).bottom+0.5&&(l.parentNode!==log||bare(log)&&box(log).top>=box(pin).bottom-0.5);const name=l=>{const b=l.querySelector('b').cloneNode(true);b.querySelector('small').remove();return b.textContent.trim()};const all=[...cc.querySelectorAll('li')].map(l=>{const parts=[l,l.querySelector('b'),l.querySelector('small'),l.querySelector('p')];return {who:name(l),said:l.querySelector('p').textContent,visible:l.checkVisibility(),whole:l.checkVisibility()&&clear(l)&&parts.every(e=>within(e,l.parentNode===log?log:cc)&&within(e,side)&&e.scrollWidth<=e.clientWidth+1)}});return {total:all.length,whole:all.filter(m=>m.whole).length,cut:all.filter(m=>m.visible&&!m.whole).map(m=>m.who+': '+m.said.slice(0,24)),ok:all.some(m=>m.who==='Marco'&&m.said==='ok'&&m.whole),newest:!!all.length&&all[all.length-1].whole}})()`;
// every message is there to read, whole, and Marco's ok with his name is one of them
const allWhole = (x) => x.total === 5 && x.whole === 5 && x.cut.length === 0 && x.ok;
const R = [];
let tag = '';
const check = (name, ok, detail) => { R.push({ name: tag + name, ok }); console.log((ok ? 'PASS ' : 'FAIL ') + tag + name + (detail !== undefined ? '  [' + detail + ']' : '')); };
const load = async (W, RM, wait = 2500, touch = W < 600) => {
  await send('Emulation.setTouchEmulationEnabled', touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: W < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: W < 600 });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: RM ? 'reduce' : 'no-preference' }, { name: 'prefers-color-scheme', value: 'light' }] });
  logs = [];
  await send('Page.navigate', { url });
  await sleep(wait);
};
const into = async (n) => { await ev(`document.querySelector('${sc(n)}').scrollIntoView({block:'center',behavior:'instant'})`); await sleep(650); };
const snap = (n) => ev(`(window.__s=window.__s||{})['${n}']=document.querySelector('${sc(n)}').innerHTML,1`);
const same = (n) => ev(`window.__s['${n}']===document.querySelector('${sc(n)}').innerHTML`);
const liveEmpty = () => ev(`[...document.querySelectorAll('[aria-live]')].every(e=>!e.textContent.trim())`);
// press the first line of an inline element that wraps (the centre of its box can fall between its lines)
const clickFirst = async (sel) => {
  const r = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'nearest',behavior:'instant'});const b=e.getClientRects()[0];return {x:b.x+Math.min(40,b.width/2),y:b.y+b.height/2}})()`);
  await mouse('mousePressed', r.x, r.y); await sleep(60); await mouse('mouseReleased', r.x, r.y);
};

// Sideways scroll, once, at ten widths while the demos play.
{
  tag = 'widths ';
  console.log('\n=== widths 320 to 1440, motion on');
  const bad = [], wrapped = [];
  for (const W of [320, 360, 390, 414, 600, 768, 1024, 1100, 1280, 1440]) {
    await load(W, false, 1500);
    for (const y of [0, 0.25, 0.5, 0.75, 1]) {
      await ev(`window.scrollTo(0, ${y} * (document.documentElement.scrollHeight - innerHeight))`); await sleep(350);
      const sw = await ev('document.documentElement.scrollWidth');
      if (sw > W) bad.push(W + '@' + y + ':' + sw);
    }
    if (await ev(`[...document.querySelectorAll('.mt-tabs button')].some(b=>b.checkVisibility()&&b.getBoundingClientRect().height>40)`)) wrapped.push(W);
  }
  check('no sideways scroll from 320 to 1440 px', bad.length === 0, bad.join(' ') || 'none');
  check('the meeting tabs keep their labels on one line', wrapped.length === 0, wrapped.join(' ') || 'all');
}

for (const cfg of cfgs) {
  const [w, m] = cfg.split(':'); const W = +w, RM = m === 'r';
  tag = `${W}${RM ? ' reduced' : ''} `;
  console.log(`\n=== ${W} px, ${RM ? 'Reduce Motion' : 'motion on'}`);
  await load(W, RM);

  // every band fits one screen
  const tall = await ev(`[...document.querySelectorAll('main>section,footer')].map(s=>[(s.id||s.className.split(' ')[0]),Math.round(s.getBoundingClientRect().height)]).filter(x=>x[1]>innerHeight).map(x=>x.join(':')).join(' ')`);
  check('every band fits one screen', !tall, tall || 'all fit');
  check('no sideways scroll', (await ev('document.documentElement.scrollWidth')) <= W);
  // no Pause row and no legend in the hero
  check('hero has no Pause row and no state legend', await ev(`!document.querySelector('${sc('hero')} .pp')&&!document.querySelector('.legend')&&!/menu bar shows these three states/.test(document.body.textContent)`));
  // the hero names dictation and both meeting modes
  const hero = await text('#top');
  check('the hero names dictation, notes without a bot and notes with a bot', /Dictation/.test(hero) && /Notes, no bot/.test(hero) && /Notes with a bot/.test(hero));
  // both modes named in the meetings band
  const body = await ev(`(()=>{const b=document.body.cloneNode(true);b.querySelectorAll('script,style').forEach(e=>e.remove());return b.textContent})()`);
  const meet = await seen('#meetings');
  check('meetings band shows both modes: no bot in the call, and with Ownflow\'s bot', /No bot/i.test(meet) && /With (Ownflow['’]s|a) bot/.test(meet));
  // no Soon, Coming, coming next or In the beta labels anywhere, and no open-beta pill
  const seenAll = await seen('main');
  check('no Soon, Coming, coming next, In the beta or Open beta label on the page', !/\bSoon\b|\bComing\b|coming next|In the beta|Open beta/i.test(seenAll) && await ev(`document.querySelectorAll('.tag,.soon,.eyebrow').length===0`));
  // Next steps: only the app's mark in the window title, as the app does
  check('Next steps: no mark outside the window title', await ev(`[...document.querySelectorAll('#agent .gly')].every(g=>g.closest('.home-h'))`));
  // Your AI: no chips and no question card, and Composio is named nowhere
  const ag = await seen('#agents');
  check('Your AI is a heading and one line, no chips or demo, and no Composio anywhere', /Claude/.test(ag) && /ChatGPT/.test(ag) && /Cursor/.test(ag) && await ev(`!document.querySelector('#agents [data-scene],#agents button,#agents .node')`) && !/Composio/i.test(await ev('document.documentElement.outerHTML')));
  // the four promises: the bot's says nothing about audio staying on the Mac; the AI's names the access log on your Mac and
  // nothing Ownflow keeps
  const pv = await ev(`[...document.querySelectorAll('#privacy .pv li')].map(l=>l.innerText)`);
  const pvBot = pv.find((t) => /bot/i.test(t)) || '', pvAi = pv.find((t) => /Your AI/.test(t)) || '';
  check('privacy reads as four promises', pv.length === 4, pv.map((t) => t.split('\n')[0]).join(' | '));
  check('privacy: the bot promise does not say the call\'s audio stays on the Mac', !!pvBot && !/stays? on your Mac/i.test(pvBot), pvBot);
  check('privacy: your AI reads only with your say-so, and the access log is not something Ownflow keeps', /access log/.test(pvAi) && !/Ownflow keeps|we keep/i.test(pvAi), pvAi);
  // the bot hears the call and leaves when asked; the promise about recordings says what dictation keeps; cleanup stores no
  // text
  const pvVoice = pv.find((t) => /voice/i.test(t)) || '', pvRec = pv.find((t) => /tape/i.test(t)) || '';
  check('privacy wording: the bot hears the call and leaves when asked, the text isn\'t stored, and dictation\'s last five takes on the Mac are named', /\nIt hears the call to write your notes and leaves when asked\.$/.test(pvBot) && !/records? no audio/i.test(await ev('document.documentElement.outerHTML')) && /the text isn['’]t stored/.test(pvVoice) && !/nothing is stored/i.test(pv.join(' ')) && /last five takes on your Mac/.test(pvRec) && !/No recordings lying around/i.test(pvRec), pvRec);
  // the promise about call audio is about meetings recorded on the Mac, and says so in its title and its text, so it can't be read as covering the bot's calls. No other promise speaks of call audio.
  const [recTitle, recBody] = [q(pvRec.split('\n')[0]), q(pvRec.split('\n').pop())];
  check('privacy: the promise about call audio is scoped to the Mac, in its title and its text', recTitle === 'No tape of the calls on your Mac.' && recBody.startsWith("When Ownflow takes notes on your Mac, the call's audio is deleted once it's transcribed: you keep the notes, not the tape.") && !/\bbot\b/i.test(pvRec) && pv.filter((t) => /\btape\b|transcribed|audio is deleted/i.test(t)).length === 1, pvRec);
  const claim = (await ev('document.documentElement.outerHTML')).match(NO_AUDIO);
  check('no bot text claims it keeps or records no audio', !claim, claim ? claim[0] : 'none');
  const labels = await ev(`[document.querySelector('#top .stage').getAttribute('aria-label'),document.querySelector('#meetings .mt-call').getAttribute('aria-label')]`);
  check('the aria labels say the bot waits for an ok, takes notes for its owner only and never answers for them', /waits for someone to reply ok/.test(labels[0]) && /notes for you only/.test(labels[0]) && /never answers for you/.test(labels[0]) && /waits for someone to reply ok/.test(labels[1]) && /notes for Sam only/.test(labels[1]) && /doesn't answer for Sam/.test(labels[1]) && !/recap|answers in the/i.test(labels.join(' ')), labels.join(' || '));
  check('team: no URL bar, and the page names what the reader gains', await ev(`!document.querySelector('#team .url')&&document.querySelectorAll('#team .bn li').length===3`));
  // brand marks: each brand's own file as a symbol; the other names are plain text, with no tile
  check('brand marks: Claude, ChatGPT, Cursor and Linear symbols, beside their names in the notes window', await ev(`['lg-claude','lg-openai-k','lg-cursor-l','lg-linear-k'].every(i=>document.getElementById(i))&&document.querySelectorAll('.ho-ag .lg').length===3`));
  const tiles = [];
  for (const k of [0, 1, 2]) {
    await ev(`document.querySelector('${sc('hero')} .h-m[data-m="${k}"]').click()`); await sleep(200);
    tiles.push(await ev(`document.querySelectorAll('[data-logo],.lg-slot').length`));
  }
  check('brand marks: no logo tile anywhere, and no Slack, Google, Zoom or Teams mark', tiles.every((n) => n === 0) && await ev(`!document.querySelector('[id^="lg-slack"],[id^="lg-google"],[id^="lg-zoom"],[id^="lg-teams"]')`), tiles.join(' '));
  // a fresh page for the checks that follow, keeping what the console said so far
  const early = logs.slice(); await load(W, RM); logs.unshift(...early);
  // on a phone the dictation demo once collapsed to a 1 px line; the iPhone frame has its rim and side buttons
  check('the dictation demo takes the width it is given', await ev(`(()=>{const d=document.querySelector('#dictation .dict-two>.demo');return !d||d.getBoundingClientRect().width>200})()`));
  check('the iPhone frame has a rim and side buttons', await ev(`(()=>{const p=document.querySelector('.phone'),c=getComputedStyle(p);return /1\.5px/.test(c.boxShadow)&&getComputedStyle(p,'::before').content!=='none'&&getComputedStyle(p,'::after').content!=='none'})()`));
  // a tile's value and its "of 40 h" each stay on one line
  check('team tiles: no value or "of 40 h" breaks across lines', await ev(`[...document.querySelectorAll('#team .tile b')].filter(b=>b.checkVisibility()).every(b=>[...b.children].every(c=>{const r=[...c.getClientRects()];return r.length>0&&r.every(x=>Math.abs(x.top-r[0].top)<2)}))`));
  // the struck fillers keep 4.5:1
  const ratios = await ev(`(()=>{const L=c=>{const m=c.match(/[\\d.]+/g).map(Number);const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2])};const bg=e=>{while(e){const b=getComputedStyle(e).backgroundColor;if(b&&!/^rgba\\(.*, 0\\)$/.test(b)&&b!=='transparent')return b;e=e.parentElement}return 'rgb(255, 255, 255)'};const r=h=>{const s=document.createElement('s');s.textContent='um';h.appendChild(s);const a=L(getComputedStyle(s).color),b=L(bg(h));s.remove();return Math.round((Math.max(a,b)+.05)/(Math.min(a,b)+.05)*100)/100};return [r(document.querySelector('#h-say'))]})()`);
  check('struck "um" and "uh" read at 4.5:1 or more in the hero\'s "You say" card', ratios.every((x) => x >= 4.5), ratios.join(' '));
  // the demo says right Shift, the hero says one key, and fn is promised nowhere
  const kn = await seen('#kc-help');
  check('key copy: right Shift in the demo, one key in the hero, no fn on the page', /right Shift/.test(kn) && /one key/i.test(await seen('#top')) && !/\bfn\b|Globe key/i.test(await seen('main')));
  // claims that must stay out
  check('no invite-only, 4x, wpm, TestFlight or 5,000 claim', !/invite-only|\b4x\b|\bwpm\b|TestFlight|5,?000/i.test(body));
  check('no teal left on the page', await ev(`![...document.querySelectorAll('*')].some(e=>{const c=getComputedStyle(e);return /rgb\\(23, 108, 102\\)/.test(c.backgroundColor+c.color)})`));
  // what a still page shows
  check('the hero is the stage (the mark between what goes in and what comes out) with the three modes under it', await ev(`(()=>{const v=s=>{const e=document.querySelector(s);return !!e&&e.checkVisibility()&&e.getBoundingClientRect().width>40};return v('#top .stage-c .gly')&&v('#top .fc-say')&&v('#top .fc-key')&&v('#top .fc-land')&&[...document.querySelectorAll('#top .h-m')].map(b=>b.textContent.trim()).join('|')==='Dictation|Notes, no bot|Notes with a bot'})()`) && !/Open beta|\bSoon\b/i.test(hero));
  check('each hero mode name sits on one line, inside the screen', await ev(`[...document.querySelectorAll('#top .h-m')].every(b=>{const g=document.createRange();g.selectNodeContents(b.lastChild);const l=g.getClientRects(),r=b.getBoundingClientRect();return l.length===1&&r.left>=0&&r.right<=innerWidth})`));
  check('the dictation heading is "Hold one key to talk."', (await text('#dict-h')) === 'Hold one key to talk.');
  check('the key sits under the Mac, centred, and the tabs, help line and "You say" strip are gone', await ev(`(()=>{const k=document.querySelector('#dictation .kc').getBoundingClientRect(),s=document.querySelector('#dictation .screen').getBoundingClientRect();return k.top>=s.bottom&&Math.abs((k.left+k.right)/2-(s.left+s.right)/2)<3&&!document.querySelector('#dictation .tabs,#dictation .said,#dictation .kc-help')})()`));
  check('the Rewrite heading is "An agent that rewrites your text."', (await text('#rw-h')) === 'An agent that rewrites your text.');
  const rwSize = await ev(`(()=>{const w=document.querySelector('#rewrite .rw-win').getBoundingClientRect(),c=document.querySelector('#rewrite .demo').getBoundingClientRect();return [Math.round(w.width),Math.round(c.width),Math.round(w.height)]})()`);
  // the earlier window was the whole column (524 px at 1440) and 502 px tall (431 on a phone)
  check('the Mail draft is about 1.5 times smaller both ways at desktop widths (a phone keeps the column and gets shorter)', W < 701 ? rwSize[0] === rwSize[1] && rwSize[2] < 431 : Math.abs(rwSize[0] / rwSize[1] - 2 / 3) < 0.01 && Math.abs(rwSize[2] * 1.5 - 502) <= 12, rwSize.join(' x '));
  check('without a bot, Ownflow floats over the call in Chrome as a window in a window', await ev(`(()=>{const c=document.querySelector('#meetings .mt-chrome'),p=document.querySelector('#meetings .mt-win.pip');if(!c||!p)return false;const a=c.getBoundingClientRect(),b=p.getBoundingClientRect();return !!c.querySelector('.gm-url')&&c.querySelectorAll('.gm .ct b').length===3&&b.left<a.right&&b.top<a.bottom&&b.right>a.right&&b.bottom>a.bottom&&b.left>a.left&&b.top>a.top&&+getComputedStyle(p).zIndex>0})()`));
  check('invite the bot to a call, choosing it for that call, with the Zoom small print, and Sam is not in its call', await ev(`(()=>{const [h,f]=[...document.querySelector('#mt1-h').parentElement.querySelectorAll('p')].map(p=>p.textContent);return h==="Invite it to a call you're in or can't make. It joins only when you choose it for that call. It says whose bot it is, takes your notes, and leaves when anyone asks."&&f==='On Zoom it joins only with you.'&&![...document.querySelectorAll('.mt-call .ct b')].some(b=>/^Sam\b/.test(b.textContent))})()`));
  const ph = await ev(`Math.round(document.querySelector('#iphone .phone').getBoundingClientRect().height)`);
  check('the iPhone is 1.5 times smaller (876 x .76 / 1.5 at 1440, 740 x .62 / 1.5 on a phone)', Math.abs(ph - (W < 701 ? 740 * 0.62 : 876 * 0.76) / 1.5) <= 2, ph + ' px');
  const off = await ev(`(()=>{const ok=${JSON.stringify(SCALE[W] || [])},bad=new Map(),wt=new Set();document.querySelectorAll('main *,.nav *,footer *').forEach(e=>{if(!e.checkVisibility()||e.closest('.phone,.big,.gm-av,.sr,svg'))return;const t=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());if(!t)return;const c=getComputedStyle(e),f=Math.round(parseFloat(c.fontSize)*100)/100;wt.add(c.fontWeight);if(!ok.includes(f)){const k=f+'px';bad.set(k,(bad.get(k)||[]).concat(e.className||e.tagName))}});return {bad:[...bad].map(([k,v])=>k+' '+[...new Set(v)].slice(0,4).join(',')),wt:[...wt].sort()}})()`);
  check('every text on the page is on the type scale, in weights 400 to 700', !SCALE[W] || (off.bad.length === 0 && off.wt.every((x) => ['400', '500', '600', '700'].includes(x))), off.bad.join(' ; ') || off.wt.join(' '));
  check('the team heading carries a "Team plan only" chip', (await text('#tm-h .plan-chip')) === 'Team plan only');
  check('the team band has no subtitle', await ev(`!document.querySelector('#team .hd .sub')`));
  const bn = await ev(`(()=>{const l=[...document.querySelectorAll('#team .bn li')].map(e=>e.getBoundingClientRect());return [new Set(l.map(r=>Math.round(r.top))).size,Math.round(parseFloat(getComputedStyle(document.querySelector('#team .bn li')).fontSize)),Math.round(l[0].height)]})()`);
  check('the team gains are smaller chips, on one line at desktop widths', bn[1] <= 13 && bn[2] <= 28 && (W < 701 || bn[0] === 1), bn.join(' '));
  const tl = await ev(`(()=>{const t=[...document.querySelectorAll('#team .tile')].filter(e=>e.checkVisibility());return t.map(x=>{const p=x.querySelector('p').getBoundingClientRect(),b=x.querySelector('b'),r=b.getBoundingClientRect();return [Math.round(r.top-p.bottom),Math.round(p.height),[...b.children].every(c=>c.getClientRects().length===1)?1:0,getComputedStyle(b).alignItems,getComputedStyle(b).fontVariantNumeric]})})()`);
  check('team tiles: each value on one line and one baseline, the same gap under every label, proportional figures', tl.every((x) => x[2] === 1 && x[3] === 'baseline' && x[4] === 'proportional-nums' && x[0] === tl[0][0] && x[1] === tl[0][1]), JSON.stringify(tl));
  check('no red band anywhere; red stays in the mark', await ev(`!document.querySelector('.red')&&![...document.querySelectorAll('body *')].some(e=>getComputedStyle(e).backgroundColor==='rgb(255, 69, 58)')`));
  check('every # link has a target', await ev(`[...document.querySelectorAll('a[href^="#"]')].every(a=>a.getAttribute('href')==='#'||document.getElementById(a.getAttribute('href').slice(1)))`));

  if (!RM) {
    // before the bot joins, its faint tile shows no text (it would read at 1.5:1)
    check('the bot tile shows no text before the bot joins', await ev(`(()=>{const t=document.querySelector('${sc('meet')} .ct.bot');return !t.classList.contains('in')&&[...t.children].every(c=>getComputedStyle(c).visibility==='hidden')})()`));
    // every demo plays by itself, and autoplay never speaks
    const still = [];
    for (const n of PLAYING) { await into(n); await snap(n); await sleep(3200); if (await same(n)) still.push(n); }
    check('every demo plays by itself within 4 s of scrolling in', still.length === 0, still.join(' ') || 'all moved');
    check('autoplay writes nothing to a live region', await liveEmpty(), await ev(`[...document.querySelectorAll('[aria-live]')].filter(e=>e.textContent.trim()).map(e=>(e.closest('[data-scene]')||{}).dataset?.scene+': '+e.textContent.trim().slice(0,60)).join(' | ')`));
    // nothing runs out of view
    await ev(`window.scrollTo(0, document.documentElement.scrollHeight)`); await sleep(900);
    for (const n of ['dict', 'meet', 'phone', 'rw']) await snap(n);
    await sleep(2500);
    const moved = []; for (const n of ['dict', 'meet', 'phone', 'rw']) if (!(await same(n))) moved.push(n);
    check('nothing runs in the dictation, meeting, iPhone or Rewrite demos out of view', moved.length === 0, moved.join(' ') || 'still');
    // Hero: a press on a tile holds that mode
    await into('hero');
    await click(`${sc('hero')} .h-m[data-m="2"]`);
    const run = await ev(`new Promise(res=>{const o=[],t0=Date.now(),g=s=>document.querySelector(s);const t=setInterval(()=>{const l=g('#h-land'),x={state:g('#h-key-t').textContent,say:g('#h-say').textContent.trim(),land:l.textContent.trim(),mark:g('#top .stage-c .gly').getAttribute('data-state'),whole:l.scrollHeight<=l.clientHeight,card:Math.round(g('#top .fc-land').getBoundingClientRect().height)};if(JSON.stringify(x)!==JSON.stringify(o[o.length-1]))o.push(x);if(x.state==='Notes for Sam only'||Date.now()-t0>30000){clearInterval(t);res(o)}},50)})`);
    await sleep(2000);
    check('a press on "Notes with a bot" keeps the bot mode on screen', await ev(`document.querySelector('${sc('hero')} .h-m[data-m="2"]').getAttribute('aria-pressed')==='true'&&/bot/.test(document.querySelector('#h-where').textContent)&&document.querySelector('#h-key-t').textContent==='Notes for Sam only'`), await text('#h-key-t'));
    const uniq = (a) => a.filter((x, i) => x && x !== a[i - 1]);
    const lands = uniq(run.map((x) => q(x.land))), says = uniq(run.map((x) => x.say)), states = uniq(run.map((x) => q(x.state)));
    check('hero bot mode: it types the scripted notice, then after an ok "Notes are on", then the fixed line to Priya\'s question', lands.join('|') === [PLAN.hello, PLAN.on, PLAN.fixed].join('|') && says.join('|') === ['Marco ok', 'Priya ' + PLAN.ask].join('|'), JSON.stringify({ lands, says }));
    check('hero bot mode: the states say it waits for an ok and the notes are for Sam only, with no answering and no recap', states.join('|') === "Sam's bot joined|Waiting for an ok|Taking notes|Writing Sam's notes|Notes for Sam only", states.join(' | '));
    const preOk = run.slice(0, run.findIndex((x) => x.say === 'Marco ok'));
    check('hero bot mode: before the ok the mark does not listen and only the notice shows', preOk.length > 0 && preOk.every((x) => x.mark === 'idle' && (!x.land || q(x.land) === PLAN.hello)) && run.some((x) => x.mark === 'listen'), JSON.stringify(preOk.map((x) => x.mark)));
    check('hero bot mode: every line is whole in its card, and the card keeps one height', run.every((x) => x.whole && x.card === run[0].card), JSON.stringify([...new Set(run.map((x) => x.card + '/' + x.whole))]));
    // nothing changes size while a demo plays. Next steps, the hero and the meetings
    // are sampled through a whole loop (the hero with its key card), the others for 5 s each (Rewrite with its window).
    const jumps = [];
    for (const [n, ms, part] of [['agent', 17000], ['hero', 40000, '.fc-key'], ['dict', 5000], ['rw', 5000, '.win'], ['meet', 29000], ['phone', 5000], ['dash', 5000]]) {
      await into(n);
      const hs = await ev(`new Promise(res=>{const w=document.querySelector('${sc(n)}'),els=[w.closest('section'),w].concat(${part ? `[w.querySelector('${part}')]` : '[]'}),o=[];const t=setInterval(()=>{o.push(els.map(e=>Math.round(e.getBoundingClientRect().height)).join('/'))},150);setTimeout(()=>{clearInterval(t);res([...new Set(o)])},${ms})})`);
      if (hs.length > 1) jumps.push(n + ' ' + hs.join(','));
    }
    check('no band or demo changes size while it plays (Next steps, the hero and the meetings through a whole loop)', jumps.length === 0, jumps.join(' | ') || 'all steady');
    // The bot's chat as the demo plays: what is in it when each line arrives, whether the mark listens, and whether the
    // pinned notice and the newest line are whole in the panel
    await ev('window.scrollTo(0,0)'); await sleep(500);
    await into('meet');
    const play = await ev(`new Promise(res=>{const r=document.querySelector('${sc('meet')}'),o=[],t0=Date.now();let last=-1,sawEmpty=false;const t=setInterval(()=>{const li=[...r.querySelectorAll('.cc li')],n=li.length;if(!n)sawEmpty=true;if(sawEmpty&&n&&n!==last){last=n;setTimeout(()=>{o.push(Object.assign(${CHAT_NOW},{seen:${CHAT_SEEN}}))},350)}if((sawEmpty&&n===5)||Date.now()-t0>70000){clearInterval(t);setTimeout(()=>res(o),500)}},100)})`);
    check('meetings: the bot types the notice, Marco says ok, then "Notes are on", Priya asks and gets the fixed line, in that order', play.length === 5 && play.every((s, i) => s.chat.length === i + 1) && JSON.stringify(play[4].chat.map(([a, b]) => [q(a), q(b)])) === JSON.stringify(CHAT), JSON.stringify(play.length ? play[play.length - 1].chat : play));
    check('meetings: the bot\'s mark does not listen before the ok, and does after it', play.length === 5 && play[0].mark === 'idle' && play[1].mark === 'idle' && play.slice(2).every((s) => s.mark === 'listen'), play.map((s) => s.mark).join(' '));
    check('meetings: as each line arrives the pinned notice and the newest line are whole in the chat panel', play.length === 5 && play.every((s) => s.pinWhole && s.lastWhole), JSON.stringify(play.map((s) => [s.pinWhole, s.lastWhole])));
    // nothing leaves under the pinned notice. Marco's ok and his name stay to the end.
    check('meetings: as each line arrives every chat message so far is whole, none cut under the pinned notice', play.length === 5 && play.every((s, i) => s.seen.total === i + 1 && s.seen.whole === i + 1 && s.seen.cut.length === 0), JSON.stringify(play.map((s) => [s.seen.whole, s.seen.total, ...s.seen.cut])));
    check('meetings: from the ok to the end of the loop Marco\'s name and "ok" are visible', play.length === 5 && play.slice(1).every((s) => s.seen.ok) && allWhole(play[4].seen), JSON.stringify(play.map((s) => s.seen.ok)));
    // The AI chat: with the tabs gone only the dictation loop reaches it. Wait for it, then for the hands-free take in the
    // composer, the turn Send makes and the answer.
    await ev('window.scrollTo(0,0)'); await sleep(500);
    await into('dict');
    const ai = await ev(`new Promise(res=>{const r=document.querySelector('${sc('dict')}'),seen={front:false,free:false,landed:false},t0=Date.now();const t=setInterval(()=>{const on=r.querySelector('.app.on').dataset.app==='ai';if(on){seen.front=true;if(r.querySelector('.vpill .vs').textContent==='Hands-free')seen.free=true;if(!r.querySelector('.ai-send').disabled&&r.querySelector('[data-app="ai"] .v-text').textContent.trim())seen.landed=true}const turns=r.querySelectorAll('.ai-u').length,items=r.querySelectorAll('.ai-a ol li').length;if((on&&turns===2&&items===5)||Date.now()-t0>60000){clearInterval(t);res(Object.assign(seen,{turns,items}))}},50)})`);
    check('AI chat: hands-free take lands in the composer, Send makes a turn and an answer comes', ai.front && ai.free && ai.landed && ai.turns === 2 && ai.items === 5, JSON.stringify(ai));
    // once the page scrolls, the top bar is smaller and ink, and nothing under it moves
    await ev('window.scrollTo(0,0)'); await sleep(500);
    const nav0 = await ev(`(()=>{const n=document.querySelector('.nav-in');return [getComputedStyle(n).backgroundColor,Math.round(n.getBoundingClientRect().height),Math.round(document.querySelector('#main').getBoundingClientRect().top+scrollY)]})()`);
    await ev('window.scrollTo(0,700)'); await sleep(700);
    const nav1 = await ev(`(()=>{const n=document.querySelector('.nav-in');return [getComputedStyle(n).backgroundColor,Math.round(n.getBoundingClientRect().height),Math.round(document.querySelector('#main').getBoundingClientRect().top+scrollY)]})()`);
    check('on scroll the top bar gets smaller and turns ink, and the page under it stays put', nav0[0] === 'rgb(251, 251, 249)' && nav1[0] === 'rgb(23, 24, 28)' && nav1[1] < nav0[1] && nav0[2] === nav1[2], JSON.stringify([nav0, nav1]));
  } else {
    const moved = [];
    for (const n of PLAYING) { await into(n); await snap(n); await sleep(1500); if (!(await same(n))) moved.push(n); }
    check('with Reduce Motion nothing moves by itself', moved.length === 0, moved.join(' ') || 'still');
    check('with Reduce Motion there are no Pause buttons', await ev(`[...document.querySelectorAll('.pp')].every(b=>getComputedStyle(b).display==='none')`));
    check('with Reduce Motion the hero shows the landed sentence', /Thursday at ten/.test(await text('#h-land')));
    const done = await ev(CHAT_NOW);
    check('with Reduce Motion the meeting shows its notes and the bot its whole chat, in the scripted words', await ev(`!document.querySelector('${sc('meet')} .notes').hidden`) && JSON.stringify(done.chat.map(([a, b]) => [q(a), q(b)])) === JSON.stringify(CHAT), JSON.stringify(done.chat));
    await into('meet');
    if (W < 900) { await click(`${sc('meet')} .mt-tabs button[data-k="1"]`); await sleep(300); }
    const still = await ev(CHAT_NOW);
    check('with Reduce Motion the pinned notice and the newest line are whole in the chat panel', still.pinWhole && still.lastWhole, JSON.stringify([still.pinWhole, still.lastWhole, still.noticeSize]));
    const end = await ev(CHAT_SEEN);
    check('with Reduce Motion the finished chat shows Marco\'s name and "ok"', end.ok, JSON.stringify(end));
    check('with Reduce Motion all five chat messages are whole in the finished chat, none cut', allWhole(end), JSON.stringify(end));
    // the same at the widths around this one: 320 to 414 beside 390, and 700 to 1280 beside 1440
    const botTab = async () => { await ev(`(()=>{const b=document.querySelector('${sc('meet')} .mt-tabs button[data-k="1"]');if(b.checkVisibility())b.click();return 1})()`); await sleep(300); };
    const resize = async (w) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: w < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: w < 600 }); await sleep(500); await into('meet'); await botTab(); };
    const short = [];
    for (const w2 of W < 600 ? [320, 360, 375, 414] : [700, 768, 901, 1024, 1100, 1280]) {
      await resize(w2);
      const x = await ev(CHAT_SEEN);
      if (!allWhole(x)) short.push(w2 + ' ' + JSON.stringify(x));
      if (w2 === 320) await shot('home-320r-chat');
    }
    await resize(W);
    check(`finished chat: Marco's ok and all five messages are whole at ${W < 600 ? '320, 360, 375 and 414' : '700, 768, 901, 1024, 1100 and 1280'} px too`, short.length === 0, short.join(' | ') || 'all');
    // a font wider than the one the sizes were drawn for: older messages may go, whole, but none is cut and the ok stays
    const bigger = async (css) => { await ev(`(()=>{let s=document.getElementById('t-big');if(!s){s=document.createElement('style');s.id='t-big';document.head.appendChild(s)}s.textContent=${JSON.stringify(css)};dispatchEvent(new Event('resize'));return 1})()`); await sleep(300); };
    await bigger('.mt-call .gm .cc li p{font-size:14px!important}');
    const big = await ev(CHAT_SEEN);
    await bigger('');
    const again = await ev(CHAT_SEEN);
    check('finished chat: with larger text whole messages give way, the ok and the newest line stay and nothing is cut', big.ok && big.newest && big.cut.length === 0 && big.whole < 5 && allWhole(again), JSON.stringify({ big, again }));
    await into('hero');
    await ev(`document.querySelector('${sc('hero')} .h-m[data-m="2"]').click()`); await sleep(300);
    const fin = await ev(`[document.querySelector('#h-key-t').textContent,document.querySelector('#h-land').textContent]`);
    check('with Reduce Motion the hero\'s bot mode ends on the fixed line, with the notes for Sam only', q(fin[0]) === 'Notes for Sam only' && q(fin[1]) === PLAN.fixed, fin.join(' | '));
    // the call's work becomes four tasks for tools and agents, shown done
    check('Next steps: four tasks (a deck, Linear tickets, a job post by your agent), all done, with the Linear and Claude marks', await ev(`(()=>{const t=[...document.querySelectorAll('#agent .tk li')];return t.length===4&&/Linear/.test(t[1].textContent)&&t[1].querySelector('use').getAttribute('href')==='#lg-linear-k'&&t[2].querySelector('use').getAttribute('href')==='#lg-claude'&&t.every(x=>/Done/.test(x.textContent))})()`));
  }

  // Dictation: right Shift held lands text in the app in front, and so does holding the drawn key under the Mac
  await into('dict');
  const front = `${sc('dict')} .app.on .v-text`;
  const m0 = await text(front);
  await shiftDown(); await sleep(RM ? 400 : 2600); await shiftUp(); await sleep(RM ? 400 : 1300);
  const m1 = await text(front);
  check('right Shift held in the dictation demo lands text in the app in front', m1.length > m0.length, `${m0.length} -> ${m1.length}`);
  const k = await ev(`(()=>{const b=document.querySelector('#dictation .kc').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  await mouse('mousePressed', k.x, k.y); await sleep(RM ? 400 : 2600); await mouse('mouseReleased', k.x, k.y); await sleep(RM ? 400 : 1300);
  const m2 = await text(front);
  check('holding the key under the Mac lands text too', m2.length > m1.length, `${m1.length} -> ${m2.length}`);
  // Rewrite waits with a shimmer and skeleton lines, then the words come in
  await into('rw');
  await ev(`document.querySelector('${sc('rw')} .rw-back').click()`); await sleep(300);
  await clickFirst(`${sc('rw')} .rw-sel`); await sleep(300);
  await click(`${sc('rw')} .rw-chip`); await sleep(300);
  await click(`${sc('rw')} .modes button[data-mode="formal"]`); await sleep(200);
  // the panel sits under the whole sentence, while it works and after. It is a
  // popover that may overlap the window's lower edge, so what bounds it is the room its demo keeps: inside the demo and its
  // band, never over what comes next.
  const under = () => ev(`(()=>{const r=document.querySelector('${sc('rw')}'),s=[...r.querySelector('.rw-sel').getClientRects()],p=r.querySelector('.rwp').getBoundingClientRect(),d=r.getBoundingClientRect(),b=r.closest('section').getBoundingClientRect();return p.height>0&&s.every(x=>p.top>=x.bottom-0.5)&&p.bottom<=d.bottom+0.5&&p.bottom<=b.bottom+0.5&&p.left>=0&&p.right<=innerWidth})()`);
  const underWait = RM ? true : await under();
  if (!RM) {
    const wait = await ev(`(()=>{const p=document.querySelector('${sc('rw')} .rwp'),t=p.querySelector('.rwp-top').getBoundingClientRect(),m=p.querySelector('.modes').getBoundingClientRect();return !p.querySelector('.rwp-load').hidden&&document.querySelector('${sc('rw')} .rw-sel').classList.contains('think')&&m.top>=t.bottom-1&&getComputedStyle(p.querySelector('.shim')).animationName==='of-shim'})()`);
    check('Rewrite: while it works, the sentence shimmers and skeleton lines wait under the modes', wait);
    await sleep(2400);
  } else await sleep(300);
  const rwd = await ev(`(()=>{const r=document.querySelector('${sc('rw')}');return 'panel '+r.querySelector('.rwp').hidden+' load '+r.querySelector('.rwp-load').hidden+' sel '+r.querySelector('.rw-sel').className+' prev '+r.querySelector('.rwp-prev').textContent.slice(0,40)+' chip '+r.querySelector('.rw-chip').hidden})()`);
  check('Rewrite: the formal version comes in and Replace is ready', await ev(`!document.querySelector('${sc('rw')} .ok').disabled&&/Thank you for your notes/.test(document.querySelector('${sc('rw')} .rwp-prev').textContent)`), rwd);
  check('Rewrite: the panel never covers the sentence, while it works or after', underWait && await under());
  // every mode, on the long sentence and again on the sentence it was just replaced with
  const covered = [];
  const winH = () => ev(`document.querySelector('${sc('rw')} .win').getBoundingClientRect().height+'/'+document.querySelector('#rewrite').getBoundingClientRect().height`);
  const h0 = await winH();
  for (const mode of ['fix', 'shorter', 'formal', 'friendly']) {
    for (const again of [false, true]) {
      if (!again) await ev(`document.querySelector('${sc('rw')} .rw-back').click()`);
      else await ev(`document.querySelector('${sc('rw')} .ok').click()`);
      await sleep(150);
      await ev(`(()=>{const r=document.querySelector('${sc('rw')}'),q=s=>r.querySelector(s);if(q('.rw-sel').getAttribute('aria-pressed')!=='true')q('.rw-sel').click();q('.rw-chip').click();q('.modes button[data-mode="${mode}"]').click()})()`);
      await sleep(RM ? 200 : 2400);
      if (!(await under()) || (await winH()) !== h0) covered.push(mode + (again ? ' again' : ''));
    }
  }
  check('Rewrite: in every mode the panel stays under its sentence and in its band, and nothing changes size', covered.length === 0, covered.join(' ') || 'all eight');
  // Meetings from your Mac: Record, lines, Stop, notes and the hand-off to your AI
  await into('meet');
  if (W < 900) { await click(`${sc('meet')} .mt-tabs button[data-k="0"]`); await sleep(200); }
  await click(`${sc('meet')} .m-rec`); await sleep(RM ? 400 : 2500);
  const ln = await ev(`document.querySelectorAll('${sc('meet')} .lines li').length`);
  await click(`${sc('meet')} .m-stop`); await sleep(RM ? 400 : 1700);
  check('meeting from your Mac: Record fills the transcript, Stop writes notes your AI can read', ln >= 2 && await ev(`!document.querySelector('${sc('meet')} .notes').hidden&&!document.querySelector('${sc('meet')} .handoff').hidden`), `${ln} lines`);
  // the floating window: a full transcript keeps whole lines, and its bottom edge fades instead of cutting one
  await click(`${sc('meet')} .m-rec`); await sleep(RM ? 400 : 7500);
  const fit = await ev(`(()=>{const doc=document.querySelector('${sc('meet')} .pip .mt-doc'),d=doc.getBoundingClientRect(),l=[...doc.querySelectorAll('.lines li')];return {n:l.length,first:Math.round(l[0].getBoundingClientRect().top-d.top),room:Math.round(d.bottom-l[l.length-1].getBoundingClientRect().bottom),last:l[l.length-1].textContent,fade:/gradient/.test(getComputedStyle(doc).maskImage)}})()`);
  check('meeting from your Mac: the newest line stays whole above the fade at the floating window\'s bottom edge', fit.n >= 2 && fit.first >= 0 && fit.room >= 28 && /decide on Monday/.test(fit.last) && fit.fade, JSON.stringify(fit));
  await click(`${sc('meet')} .m-stop`); await sleep(RM ? 400 : 1700);
  // with the notes written, the whole hand-off to your AI is inside the floating window,
  // with the access-log line that follows, and no fade lies over it
  const handoff = () => ev(`(()=>{const r=document.querySelector('${sc('meet')}'),doc=r.querySelector('.pip .mt-doc'),h=r.querySelector('.handoff'),log=r.querySelector('.ho-log'),was=log.hidden;log.hidden=false;const d=doc.getBoundingClientRect(),w=r.querySelector('.pip').getBoundingClientRect(),over=Math.round(Math.max(...[h,...h.querySelectorAll('*')].map(e=>e.getBoundingClientRect().bottom))-Math.min(d.bottom,w.bottom));log.hidden=was;return {over,mask:getComputedStyle(doc).maskImage,notes:[...doc.querySelectorAll('.notes li')].filter(l=>l.checkVisibility()).length}})()`);
  const ho = await handoff();
  check('meeting from your Mac: the hand-off to your AI is whole in the floating window, under at least one note', ho.over <= 0 && ho.mask === 'none' && ho.notes >= 1, JSON.stringify(ho));
  // the notes are fitted again after a resize, so a narrow window still has the whole hand-off
  // and a window made wide again gets its notes back
  const size = (w) => send('Emulation.setDeviceMetricsOverride', { width: w, height: w < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: w < 600 });
  await size(700); await sleep(600);
  const wide = await handoff();
  await size(280); await sleep(600);
  const narrow = await handoff();
  await size(W); await sleep(600);
  const back = await handoff();
  check('meeting from your Mac: resized, the window fits its notes again (more at 700 px, fewer at 280 px, the same on return) and the hand-off stays whole', wide.notes > ho.notes && narrow.notes < ho.notes && back.notes === ho.notes && [wide, narrow, back].every((x) => x.over <= 0), JSON.stringify({ before: ho.notes, wide, narrow, back }));
  await into('meet');
  if (W < 900) {
    const bandH = () => ev(`Math.round(document.querySelector('#meetings').getBoundingClientRect().height)`);
    const h0 = await bandH();
    await click(`${sc('meet')} .mt-tabs button[data-k="1"]`); await sleep(300);
    const h1 = await bandH();
    check('on a phone the meetings band keeps its height across the two tabs and fits one screen', h0 === h1 && h1 <= 844, `${h0} / ${h1}`);
    check('on a phone the tab shows the bot mode', await ev(`getComputedStyle(document.querySelectorAll('${sc('meet')} .mt-card')[1]).display!=='none'&&getComputedStyle(document.querySelectorAll('${sc('meet')} .mt-card')[0]).display==='none'`));
  } else check('both meeting modes are on screen side by side', await ev(`(()=>{const c=[...document.querySelectorAll('${sc('meet')} .mt-card')].map(e=>e.getBoundingClientRect());return c[0].width>300&&Math.abs(c[0].top-c[1].top)<2})()`));
  // the iPhone keyboard turns into one quiet panel, words land in the field, the check finishes
  await into('phone');
  const v0 = await text(`${sc('phone')} .ph-val`);
  await click(`${sc('phone')} .kt-key`); await sleep(RM ? 300 : 1000);
  await ev(`window.__w0=document.querySelector('${sc('phone')} .ph-val .stream .w');1`); await sleep(RM ? 0 : 1400);
  const steady = await ev(`!!window.__w0&&window.__w0.isConnected&&window.__w0===document.querySelector('${sc('phone')} .ph-val .stream .w')&&document.querySelectorAll('${sc('phone')} .ph-val .caret').length===1`);
  const panel = await ev(`(()=>{const k=document.querySelector('${sc('phone')} .kp');return !k.hidden&&!!k.querySelector('.kp-can')&&!!k.querySelector('.kp-fin')&&!!k.querySelector('.kp-g .gly')})()`);
  const vMid = await text(`${sc('phone')} .ph-val`);
  await click(`${sc('phone')} .kp-fin`); await sleep(RM ? 300 : 350);
  const busy = RM ? true : await ev(`!document.querySelector('${sc('phone')} .kp-stage').hidden`);
  await sleep(RM ? 300 : 2600);
  const v1 = await text(`${sc('phone')} .ph-val`);
  check('iPhone: words already in the field are not redrawn as new ones arrive (no flicker)', steady);
  check('iPhone: the key opens one panel (X, time, check), words land while it listens, the check finishes', panel && vMid.length > v0.length && busy && v1.length > v0.length && await ev(`document.querySelector('${sc('phone')} .kp').hidden`), `${v0.length} -> ${vMid.length} -> ${v1.length}`);
  // the hero's chips: none cut off in any mode
  await into('hero');
  const cut = [];
  for (const k of [0, 1, 2]) {
    await ev(`document.querySelector('${sc('hero')} .h-m[data-m="${k}"]').click()`); await sleep(200);
    cut.push(...await ev(`(()=>{const r=document.querySelector('#h-to').getBoundingClientRect();return [...document.querySelectorAll('#h-to span')].filter(s=>{const b=s.getBoundingClientRect();return b.right>r.right+0.5||b.bottom>r.bottom+0.5}).map(s=>s.textContent)})()`));
  }
  check('hero: every chip is whole in all three modes', cut.length === 0, cut.join(', ') || 'all whole');
  // on Zoom the bot joins only with you, so the bot that is in the call for Sam doesn't list it
  await ev(`document.querySelector('${sc('hero')} .h-m[data-m="2"]').click()`); await sleep(200);
  const botTo = await ev(`[...document.querySelectorAll('#h-to span')].map(s=>s.textContent).join('|')`);
  check('hero: the bot mode lists Google Meet and Teams, and no Zoom', botTo === 'Google Meet|Teams', botTo);
  check('no console errors', logs.length === 0, logs.join(' | ').slice(0, 300));
  await shot(`home-${W}${RM ? 'r' : 'm'}-end`);
}
// ---------------------------------------------------------------- the keyboard
const press = async (key, code, vk, extra = {}) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, ...extra });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
};
const tab = () => press('Tab', 'Tab', 9);
const enter = () => press('Enter', 'Enter', 13, { text: '\r' });
// a name for what has focus, for the report
const NAME = `(e=>(e.closest('[data-scene]')?e.closest('[data-scene]').dataset.scene+':':'')+e.tagName.toLowerCase()+' '+(e.getAttribute('aria-label')||e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,28))`;
// In the page: does this element show a focus ring that can be seen? The ring must be drawn (2 px, which the zoomed iPhone
// reports as 1.97) and contrast 3:1 or more with what is behind it, just outside the control, on the median of its sides.
const RING = `(e=>{const c=getComputedStyle(e),r=e.getClientRects()[0]||e.getBoundingClientRect(),zoom=(()=>{let z=1;for(let p=e;p;p=p.parentElement)z*=parseFloat(getComputedStyle(p).zoom)||1;return z})();` +
  `const rgba=s=>{const m=(s.match(/[\\d.]+/g)||[]).map(Number);return m.length<3?[0,0,0,0]:[m[0],m[1],m[2],m.length>3?m[3]:1]};` +
  `const lum=v=>{const f=x=>{x/=255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4)};return .2126*f(v[0])+.7152*f(v[1])+.0722*f(v[2])};` +
  `const behind=(x,y)=>{const stack=[];for(const el of document.elementsFromPoint(x,y)){if(el===e||e.contains(el))continue;const b=rgba(getComputedStyle(el).backgroundColor);if(b[3]>0){stack.push(b);if(b[3]===1)break}}` +
  `return stack.reduceRight((under,top)=>[0,1,2].map(i=>top[i]*top[3]+under[i]*(1-top[3])),[255,255,255])};` +
  `const ring=lum(rgba(c.outlineColor)),d=(parseFloat(c.outlineOffset)+parseFloat(c.outlineWidth))*zoom+2,at=[[r.left-d,r.top+r.height/2],[r.right+d,r.top+r.height/2],[r.left+r.width/2,r.top-d],[r.left+r.width/2,r.bottom+d]];` +
  `const ratios=at.filter(([x,y])=>x>=0&&y>=0&&x<innerWidth&&y<innerHeight).map(([x,y])=>{const b=lum(behind(x,y));return (Math.max(ring,b)+.05)/(Math.min(ring,b)+.05)}).sort((a,b)=>a-b);` +
  `const contrast=ratios.length?ratios[Math.floor(ratios.length/2)]:0;return {drawn:c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>=1.9,contrast:Math.round(contrast*10)/10}})`;
const ringOk = (x) => x.ring.drawn && x.ring.contrast >= 3;
const ringSays = (x) => `${x.name}${x.ring.drawn ? ` ${x.ring.contrast}:1` : ' not drawn'}`;
for (const W of [1440, 390]) {
  tag = `keyboard ${W} `;
  console.log(`\n=== keyboard at ${W} px, Reduce Motion`);
  await load(W, true);
  await ev(`document.documentElement.style.scrollBehavior='auto';window.__walk=[];1`);
  const stops = [];
  for (let i = 0; i < 160; i++) {
    await tab(); await sleep(90);
    const x = await ev(`(()=>{const e=document.activeElement;if(!e||e===document.body||window.__walk.includes(e))return null;window.__walk.push(e);const c=getComputedStyle(e),r=e.getClientRects()[0]||e.getBoundingClientRect(),cx=Math.min(innerWidth-1,Math.max(0,r.left+Math.min(r.width/2,20))),cy=Math.min(innerHeight-1,Math.max(0,r.top+r.height/2)),top=document.elementFromPoint(cx,cy);return {name:${NAME}(e),shown:e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&r.width>2&&r.height>2,inside:r.right>0&&r.left<innerWidth&&r.bottom>0&&r.top<innerHeight,uncovered:!!top&&(e===top||e.contains(top)),ring:${RING}(e),box:[r.left,r.top,r.width,r.height].map(Math.round).join(',')}})()`);
    if (!x) break;
    stops.push(x);
  }
  console.log(stops.map((x, i) => `  ${i + 1}. ${x.name} [${x.box}] ring ${x.ring.drawn ? x.ring.contrast + ':1' : 'none'}`).join('\n'));
  const names = (f) => stops.filter(f).map((x) => x.name).join(' | ');
  const order = await ev(`window.__walk.every((e,i,a)=>!i||!!(a[i-1].compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING))&&!document.querySelector('[tabindex]:not([tabindex="0"]):not([tabindex="-1"])')`);
  check('Tab moves in page order, with no positive tabindex', stops.length > 20 && order, `${stops.length} stops`);
  const missed = await ev(`[...document.querySelectorAll('a[href],button,[role=button],[tabindex="0"],input,select,textarea,summary')].filter(e=>!e.disabled&&e.getAttribute('tabindex')!=='-1'&&e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&!window.__walk.includes(e)).map(${NAME})`);
  check('Tab reaches every link and every control on screen', missed.length === 0, missed.join(' | ') || 'all');
  check('every stop is on screen when focused (hidden controls are out of the Tab order)', stops.every((x) => x.shown && x.inside), names((x) => !x.shown || !x.inside) || 'all');
  check('every stop has a focus ring that can be seen', stops.every(ringOk), stops.filter((x) => !ringOk(x)).map(ringSays).join(' | ') || 'all');
  check('no stop is covered by something else', stops.every((x) => x.uncovered), names((x) => !x.uncovered) || 'none');

  await load(W, true);
  await tab(); await sleep(150);
  const skip = await ev(`(()=>{const e=document.activeElement,r=e.getBoundingClientRect();return e.matches('a.skip')&&r.width>40&&r.height>20&&r.top>=0&&r.left>=0})()`);
  await enter(); await sleep(250); await tab(); await sleep(150);
  check('the skip link shows on the first Tab, and Enter moves on into the page', skip && await ev(`location.hash==='#main'&&document.querySelector('#main').contains(document.activeElement)`));
}
// controls that only exist once a demo is under way
for (const W of [1440, 390]) {
  tag = `revealed ${W} `;
  console.log(`\n=== controls that appear mid-demo at ${W} px, Reduce Motion`);
  await load(W, true);
  await ev(`document.documentElement.style.scrollBehavior='auto';1`);
  const seenRings = [];
  const look = async (sel) => {
    await press('Shift', 'ShiftLeft', 16);
    const x = await ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(n=>n.checkVisibility({visibilityProperty:true,opacityProperty:true}));if(!e)return null;e.scrollIntoView({block:'center',behavior:'instant'});e.focus({preventScroll:true});return {name:${NAME}(e),tabbable:e.tabIndex>=0&&!e.disabled,ring:${RING}(e)}})()`);
    seenRings.push(x || { name: sel + ' (not shown)', tabbable: false, ring: { drawn: false, contrast: 0 } });
    return x;
  };
  // Rewrite starts with its panel open here: Cancel (the sentence stays selected), press the sentence off and on again for
  // the chip, open the panel and pick a mode
  await look(`${sc('rw')} .rwp .no`); await enter(); await sleep(300);
  await look(`${sc('rw')} .rw-sel`); await enter(); await sleep(300); await enter(); await sleep(300);
  await look(`${sc('rw')} .rw-chip`); await enter(); await sleep(300);
  await look(`${sc('rw')} .modes button[data-mode="formal"]`); await enter(); await sleep(400);
  for (const m of ['fix', 'shorter', 'friendly']) await look(`${sc('rw')} .modes button[data-mode="${m}"]`);
  await look(`${sc('rw')} .rwp .ok`);
  await look(`${sc('rw')} .rwp .no`);
  // meetings: Record, then Stop
  if (W < 900) { await look(`${sc('meet')} .mt-tabs button[data-k="0"]`); await enter(); await sleep(300); }
  await look(`${sc('meet')} .m-rec`); await enter(); await sleep(400);
  await look(`${sc('meet')} .m-stop`); await enter(); await sleep(400);
  // the iPhone keyboard's recording panel
  await look(`${sc('phone')} .kt-key`); await enter(); await sleep(400);
  await look(`${sc('phone')} .kp-can`);
  await look(`${sc('phone')} .kp-fin`);
  console.log(seenRings.map((x) => `  ${ringSays(x)}`).join('\n'));
  check('every control that appears mid-demo is reachable and has a focus ring that can be seen', seenRings.every((x) => x.tabbable && ringOk(x)), seenRings.filter((x) => !x.tabbable || !ringOk(x)).map(ringSays).join(' | ') || `${seenRings.length} controls`);
}
{
  tag = 'keys ';
  console.log('\n=== right Shift and the drawn key, Reduce Motion');
  await load(1440, true);
  const texts = () => ev(`[...document.querySelectorAll('${sc('dict')} .v-text')].map(e=>e.textContent).join('|')`);
  const t0 = await texts();
  await shiftDown(); await sleep(500); await shiftUp(); await sleep(300);
  check('right Shift does nothing while the dictation demo is out of view', (await texts()) === t0);
  await into('dict');
  const t1 = await texts();
  await shiftDown(); await sleep(400); await kd('KeyA', 'A', { windowsVirtualKeyCode: 65, modifiers: 8, text: 'A' }); await ku('KeyA', 'A', { windowsVirtualKeyCode: 65, modifiers: 8 }); await sleep(100); await shiftUp(); await sleep(300);
  check('another key with right Shift cancels, so typing a capital lands nothing', (await texts()) === t1 && await ev(`!document.querySelector('${sc('dict')} .vpill').classList.contains('on')`));
  for (const [label, key, code, vk, txt] of [['Space', ' ', 'Space', 32, ' '], ['Enter', 'Enter', 'Enter', 13, '\r']]) {
    await ev(`document.querySelector('#dictation .kc').focus({preventScroll:true})`); await sleep(100);
    const before = await texts();
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, text: txt }); await sleep(500);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk }); await sleep(400);
    const after = await texts();
    check(`the drawn key works from the keyboard: holding ${label} lands text`, after.length > before.length, `${before.length} -> ${after.length}`);
  }
}

// ---------------------------------------------------------------- "Send yourself the link"
{
  tag = 'send ';
  console.log('\n=== Send yourself the link');
  const SEL = '.send-link button';
  const shown = () => ev(`!!document.querySelector('${SEL}')&&document.querySelector('${SEL}').checkVisibility()`);
  await load(1440, false, 800);
  check('hidden at 1440 px with a mouse', !(await shown()));
  await load(1440, false, 800, true);
  check('hidden at 1440 px with a touch screen too', !(await shown()));
  await load(390, false, 800, false);
  check('hidden in a narrow window with a mouse', !(await shown()));
  // what a press does, with the share sheet and the clipboard stood in for, so the Mac's own clipboard is left alone
  const stub = async (share, clip = 'ok') => {
    await load(390, false, 800);
    await ev(`(()=>{window.__shared=[];window.__copied=[];const def=(k,v)=>Object.defineProperty(navigator,k,{configurable:true,value:v});` +
      `const share=${JSON.stringify(share)};def('share',share==='missing'?undefined:d=>{window.__shared.push(d);if(share==='ok')return Promise.resolve();const e=new DOMException('x',share);if(share==='TypeError')throw e;return Promise.reject(e)});` +
      `def('clipboard',{writeText:t=>{window.__copied.push(t);return ${JSON.stringify(clip)}==='ok'?Promise.resolve():Promise.reject(new DOMException('x','NotAllowedError'))}});return 1})()`);
    await center(SEL); await sleep(900);
    const n = requests.length;
    await click(SEL); await sleep(500);
    return ev(`({shared:window.__shared,copied:window.__copied,said:document.querySelector('.send-link [aria-live]').textContent,polite:document.querySelector('.send-link [aria-live]').getAttribute('aria-live')})`).then((x) => ({ ...x, requests: requests.slice(n) }));
  };
  await load(390, false, 800);
  check('shown at 390 px with a touch screen', await shown());
  const LINK = 'https://ownflow.ai/download.html';
  let x = await stub('ok');
  check('with a share sheet, a press calls it once with only the download address', JSON.stringify(x.shared) === JSON.stringify([{ url: LINK }]) && x.copied.length === 0 && x.said === '', JSON.stringify(x));
  check('a press makes no network request', x.requests.length === 0, x.requests.join(' ') || 'none');
  x = await stub('missing');
  check('with no share sheet, a press copies the address and says "Link copied" politely', JSON.stringify(x.copied) === JSON.stringify([LINK]) && x.said === 'Link copied' && x.polite === 'polite' && x.requests.length === 0, JSON.stringify(x));
  x = await stub('NotAllowedError');
  check('where the share sheet refuses, the address is copied', JSON.stringify(x.copied) === JSON.stringify([LINK]) && x.said === 'Link copied', JSON.stringify(x));
  x = await stub('TypeError');
  check('where the share sheet throws, the address is copied', JSON.stringify(x.copied) === JSON.stringify([LINK]) && x.said === 'Link copied', JSON.stringify(x));
  x = await stub('AbortError');
  check('closing the share sheet leaves the clipboard alone', x.copied.length === 0 && x.said === '', JSON.stringify(x));
  x = await stub('missing', 'refused');
  check('if copying is refused too, the address is written out', /ownflow\.ai\/download\.html/.test(x.said) && !/Link copied/.test(x.said), x.said);
  const h = () => ev(`Math.round(document.querySelector('#join').getBoundingClientRect().height)`);
  await load(390, false, 800); await ev(`Object.defineProperty(navigator,'share',{configurable:true,value:undefined});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:()=>Promise.resolve()}});1`);
  await center(SEL); await sleep(900);
  const h0 = await h(); await click(SEL); await sleep(400); const h1 = await h();
  check('the join band keeps its size when the answer arrives, and fits one screen', h0 === h1 && h1 <= 844, `${h0} / ${h1}`);
}

// ---------------------------------------------------------------- hosts
tag = '';
const foreign = [...new Set(requests.filter((u) => !u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith(origin + '/')))];
check('every request of the whole run went to the page\'s own host', requests.length > 0 && foreign.length === 0, foreign.join(' ') || `${requests.length} requests`);

const bad = R.filter((r) => !r.ok);
console.log(`\n${R.length - bad.length}/${R.length} passed` + (bad.length ? '; failed: ' + bad.map((b) => b.name).join(' ; ') : ''));
ws.close();
const exited = new Promise((r) => chrome.once('exit', r)); chrome.kill(); await exited;
try { rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
process.exit(bad.length ? 1 : 0);
