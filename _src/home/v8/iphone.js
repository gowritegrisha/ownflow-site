/* The approved keyboard serves the five writing examples and the wide Messages scene. */
window.ownflowPreview.createPhone = function createPhone(examples) {
  'use strict';
  const {reduced,beat}=window.ownflowPreview;
  let root=examples.later;
  const $=s=>root.querySelector(s);
  const handset=$('.device'), keyboard=$('.kb'), bar=$('.kb .bar'), area=$('.key-area');
  const sent=$('.sent'), send=$('.send'), message=$('[data-type]'), original=message.textContent;
  let device=handset, field=message, status=$('#pnow span'), composer=$('.message-input');
  let sample=original, phrase=sample.split(' '), current, compact=false, auto=false, correction=false;
  let scene, manualStop=false, waiting=false, prefix='', suffix='';
  const liveField=window.ownflowPreview.liveLine(examples.field);
  const liveMessage=window.ownflowPreview.liveLine(message);
  let page='en', cap=true, caps=false, shiftTime=0, width=0, size='m', category=0;
  let mode='', panel='', preceding='', undo=null, live=true, armed=false, discardTimer, takeStart=0;
  let recorded=0, voicePart='', typed='', take=false, showing='Shorter', before=false;
  const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const ic = (d, w = 22, sw = 1.9) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  ret: '<path d="M15.500 5h2.500a2.500 2.500 0 0 1 2.500 2.500V11.500a2.500 2.500 0 0 1-2.500 2.500H4M8.500 9.500 4 14l4.500 4.500"/>',
  up: '<path d="M12 20V4.500M5.500 11 12 4.500l6.500 6.500"/>',
  right: '<path d="M4 12h15.500M13 5.500l6.500 6.500-6.500 6.500"/>',
  caps: '<path d="M12 3 3.500 11.500H8V16h8v-4.500h4.500zM8 19h8v2.500H8z" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.500V12l3.500 2"/>',
  paw: '<g fill="currentColor" stroke="none"><ellipse cx="6" cy="11" rx="2" ry="2.600"/><ellipse cx="10" cy="6.500" rx="2" ry="2.700"/><ellipse cx="14.500" cy="6.500" rx="2" ry="2.700"/><ellipse cx="18.500" cy="11" rx="2" ry="2.600"/><path d="M12.200 11c2.600 0 5.300 4 5.300 6.300 0 3-3 2-5.300 2s-5.200 1-5.200-2c0-2.300 2.600-6.300 5.200-6.300z"/></g>',
  food: '<path d="M7 3v6.500M4.500 3v4.500a2.500 2.500 0 0 0 5 0V3M7 10v11M17 21V3c-2.500 1-3.500 4-3.500 7.500 0 1.500 1 2.500 3.500 2.500"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="m12 8 4 3-1.500 4.500h-5L8 11z" fill="currentColor"/><path d="M12 3v5M20.500 9.500 16 11M17.500 19l-3-3.500M6.500 19l3-3.500M3.500 9.500 8 11"/>',
  car: '<path d="M3.500 17v-4l2-6h13l2 6v4zM3.500 13h17M6 17v2.500M18 17v2.500"/>',
  bulb: '<path d="M9 17.500c0-3-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5-3 8zM9.500 21h5"/>',
  tune: '<path d="M9 17.500V5l10-2v12.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>',
  flag: '<path d="M5 21V4c4-2.500 8 2.500 14 0v9.500c-6 2.500-10-2.500-14 0"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m4.5 12.5 5 5L19.5 7"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></g>',
  find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  pen: '<path d="M4 20h16M6 16l1-4L16.500 2.500l3 3L10 15z"/>',
  kb: '<rect x="2.500" y="4" width="19" height="12.500" rx="2.500"/><path d="M6.500 8h.1M10 8h.1M13.700 8h.1M17.300 8h.1M7 12.500h10M9.500 20.500l2.500-1.700 2.500 1.700"/>',
  globe: '<circle cx="12" cy="12" r="9.500"/><path d="M2.500 12h19M12 2.500c3 2.700 4 6 4 9.500s-1 6.800-4 9.500c-3-2.700-4-6-4-9.500s1-6.800 4-9.500"/>',
  mic: '<rect x="8.700" y="2.500" width="6.600" height="12" rx="3.300"/><path d="M5 11.500a7 7 0 0 0 14 0M12 18.500v3M8.500 21.500h7"/>',
  del: '<path d="M8.500 5H21v14H8.500L2.500 12zM12 9.500l5 5M17 9.500l-5 5"/>',
  shift: '<path d="M12 4 3.500 12.500H8V19h8v-6.500h4.500z"/>',
  shiftf: '<path d="M12 4 3.500 12.500H8V19h8v-6.500h4.500z" fill="currentColor"/>',
  smile: '<circle cx="12" cy="12" r="9.3"/><path d="M8 14c1 1.700 2.300 2.500 4 2.500s3-.8 4-2.500M9 9.200v.6M15 9.200v.6"/>',
};
const ecl = (st, w = 22) => `<svg class="ec" viewBox="0 0 64 64" width="${w}" height="${w}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M32 5a27 27 0 1 0 0 54a27 27 0 1 0 0 -54zM37.500 14.500a15 15 0 1 0 0 30a15 15 0 1 0 0 -30z"/>${st === "work" ? '<circle cx="37.500" cy="29.500" r="10.500" fill="none" stroke="currentColor" stroke-width="5" opacity=".45"/>' : st ? `<circle class="h h-${st}" cx="37.500" cy="29.500" r="13"/>` : ""}</svg>`;
const GRID = { s: { side: 6.5, key: 45.25, row: 11, top: 1, h: 215, low: 1 }, m: { side: 6.5, key: 43, row: 11, top: 1, h: 206, low: 1 }, l: { side: 6.5, key: 45, row: 11, top: 1, h: 221, low: 1 }, land: { side: 4, key: 32, row: 8, top: 3, h: 157, low: 0.8 } };
/* the emoji key's face as on the iOS key: an outline in light, a filled disc in dark */
const FACE = (() => { const eyes = "M5.62 7.32a1.05 1.32 0 1 0 2.1 0a1.05 1.32 0 1 0-2.1 0zM11.12 7.32a1.05 1.32 0 1 0 2.1 0a1.05 1.32 0 1 0-2.1 0z", mouth = "M3.33 10.17Q9.5 11.5 15.67 10.17C15.4 13.6 12.8 16 9.5 16C6.2 16 3.6 13.6 3.33 10.17zM4.33 11.25Q9.5 12.45 14.67 11.25L14.4 12.3Q9.5 13.5 4.6 12.3z", disc = "M0 9.5a9.5 9.5 0 1 0 19 0a9.5 9.5 0 1 0-19 0z"; const s = (d, c) => `<svg class="${c}" width="19" height="19" viewBox="0 0 19 19" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${d}"/></svg>`; return s(disc + "M1.67 9.5a7.83 7.83 0 1 0 15.66 0a7.83 7.83 0 1 0-15.66 0z" + eyes + mouth, "fl") + s(disc + eyes + mouth, "fd"); })();
const ROWS = {
  en: ["qwertyuiop", "asdfghjkl", "zxcvbnm"], ru: ["йцукенгшщзх", "фывапролджэ", "ячсмитьбю"], num: ["1234567890", "-/:;()$&@\"", ".,?!'"], sym: ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"],
};
    const categories = [["Recently used", I.clock, "😂 👍 ❤️ 🙏 🎉 😊 🔥 👀 ✅ 🙌 😅 🤝 ☕️ 🚪 💡 🎬 🥳 😍 👏 💪 🌙"], ["Smileys & people", I.smile, "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤔 🤗 🤫 😐 😌 😴 😎 🥳 😢 😭 😡 👋 👌 ✌️ 🤞 👍 👎 👏 🙌 🤝 🙏"], ["Animals & nature", I.paw, "🐶 🐱 🐻 🐼 🦊 🐸 🐝 🦋 🌱 🌳 🌸 🌞 🌙 ⭐️ 🌧 ❄️"], ["Food & drink", I.food, "🍎 🍋 🍓 🥑 🥐 🧀 🍕 🍜 🍣 🍰 ☕️ 🍵 🍷 🥂"], ["Activity", I.ball, "⚽️ 🏀 🎾 🏐 🎱 🏓 🎯 🎮 🎸 🎹 🎬 🎨"], ["Travel & places", I.car, "🚗 🚕 🚌 🚲 🚆 ✈️ ⛵️ 🏠 🏢 🌉 🗺 🏖"], ["Objects", I.bulb, "💡 📎 📌 📅 🎧 🎤 📷 💻 📱 🔑 🚪 🎁"], ["Symbols", I.tune, "❤️ 🧡 💛 💚 💙 💜 ✅ ❌ ❗️ ❓ ➕ 🔔"], ["Flags", I.flag, "🏁 🚩 🇪🇸 🇫🇷 🇩🇪 🇮🇹 🇵🇹 🇬🇧 🇯🇵 🇨🇦"]];

  const button=(action,label,body,cls='rd')=>`<button data-try type="button" class="${cls}" data-mobile="${action}" aria-label="${label}">${body}</button>`;
  const dictate=button('dict','Dictate',ecl('idle',21)+'Dictate','go main dict phone-dictate');
  const pencil=button('rewrite','Rewrite',ic(I.pen,19)+'<span>Rewrite</span>','rd rw phone-rewrite');
  const more=button('more','More',ic(I.more));
  const close=button('close','Cancel',ic(I.x));
  const back=button('close','Back to the keys',ic(I.kb,25,1.7));
  const liveSwitch=()=>`<button data-try type="button" class="lvs" data-mobile="live" role="switch" aria-label="Live words" aria-checked="${live}">Live<i></i></button>`;
  const check=button('finish','Finish and insert',ic(I.check,22,2.4),'go ck');
  $('.glb button').innerHTML=ic(I.globe,27,1.5);
  const systemMic=$('.glb span');
  systemMic.innerHTML=ic(I.mic,27,1.5);
  const alternateMic=document.createElement('button'); alternateMic.dataset.try='';
  alternateMic.type='button';
  alternateMic.dataset.mobile='system';
  alternateMic.setAttribute('aria-label','Start the dictation example');
  alternateMic.innerHTML=ic(I.mic,27,1.5);
  function positionMic() {
    if (compact) systemMic.replaceWith(alternateMic);
    else alternateMic.replaceWith(systemMic);
  }

  function controls(left,middle,right) {
    const focus=bar.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    const key=focus?document.activeElement.dataset.mobile:'';
    bar.innerHTML=`<div class="l">${left}</div><div class="m">${middle}</div><div class="r">${right}</div>`;
    if (focus) (bar.querySelector('[data-mobile="'+key+'"]')||bar.querySelector('button'))?.focus({preventScroll:true});
  }
  function idle() {
    if (compact && ['clean','marking'].includes(mode)) {
      const fix=mode==='clean'?
        button('fix','Fix',ic(I.check,17,2.4)+'Fix','rd phone-fix'):
        '<span class="phone-fix correcting">'+ic(I.check,17,2.4)+'Fix</span>';
      controls(more,pencil+fix,dictate);
      return;
    }
    controls(more,pencil+(undo!==null?button('undo','Undo','Undo','rd undo'):''),dictate);
  }
  function refreshBar() {
    const paused=mode==='paused';
    alternateMic.setAttribute('aria-label',take?'Finish the dictation example':'Start the dictation example');
    const discard=button('discard',armed?'Discard now':'Discard',ic(I.x),armed?'rd arm':'rd');
    if (mode==='writing') {
      controls('',ecl('work')+'<span class="writing-text">Writing</span>','<span class="finishing">'+ic(I.check,22,2.4)+'</span>');
    } else if (take) {
      const meter=paused?'<span>Paused</span>':'<span class="lv" aria-hidden="true">'+'<i></i>'.repeat(8)+'</span>';
      const label=armed?'<span class="info">Tap × again to discard</span>':ecl(paused?'paused':'live')+meter+liveSwitch();
      controls(discard,label,button('pause',paused?'Resume':'Pause',ic(paused?I.play:I.pause),'rd pz')+check);
    } else idle();
  }

  /* Same width formula as the original grid. The screen may be 390, 393 or 402
     points wide, and the large keys start at 420. */
  function keys() {
    const g=GRID[size], W=width-2*g.side, digits=page==='num'||page==='sym', R=ROWS[page];
    const u=(W-54)/10, p=n=>n*(u+6)-6, side=u*1.35, w3=digits?p(1.4):u, globe=size==='s', sm=side<36?18:23;
    const k=(c,w)=>`<button data-try type="button" class="key" tabindex="-1" data-c="${esc(c)}" style="width:${w}px">${esc(c)}</button>`;
    const f=(a,h,w,l)=>`<button data-try type="button" class="key f" data-a="${a}" style="width:${w}px" aria-label="${l}">${h}</button>`;
    const row=(n,w)=>[...R[n]].map(c=>k(c,w)).join('');
    area.innerHTML=`<div class="keys" role="group" aria-label="Message keys" style="--key:${g.key}px;--gap:${g.row}px;padding:${g.top}px ${g.side}px 0;height:${g.h}px">
      <div class="kr">${row(0,u)}</div><div class="kr">${row(1,u)}</div>
      <div class="kr" style="justify-content:space-between">${digits?f('alt',page==='num'?'#+=':'123',side,'More symbols'):f('shift','',side,'Shift')}<span class="kr">${row(2,w3)}</span>${f('del',ic(I.del,sm+1,1.6),side,'Delete')}</div>
      <div class="kr">${f('num',digits?'ABC':'123',p(1.25),digits?'Letters':'Numbers')}${globe?f('globe',ic(I.globe,22,1.5),p(1.25),'Next keyboard'):''}${f('emo',FACE,p(1.25),'Emoji')}<button data-try type="button" class="key sp" data-c=" " aria-label="Space"></button>${f('ret',ic(I.ret,23,1.8),p(globe?1.75:2.5),'Return')}</div></div>`;
    paint();
  }
  function paint() {
    const shift=$('[data-a=shift]');
    if (!shift) return;
    const iconWidth=shift.offsetWidth<36?18:23;
    shift.innerHTML=ic(caps?I.caps:cap?I.shiftf:I.shift,iconWidth,1.6);
    shift.setAttribute('aria-label',caps?'Caps lock':cap?'Shift, on':'Shift');
    area.querySelectorAll('.key[data-c]:not(.sp)').forEach(key=>{
      const c=key.dataset.c;
      key.textContent=cap||caps?c.toUpperCase():c;
      key.classList.toggle('low',!cap && !caps && c!==c.toUpperCase());
    });
  }
  function sizePhone() {
    if (compact !== matchMedia('(max-width:600px)').matches) return;
    const wide=!compact;
    device.style.zoom=wide?String(Math.min(1,Math.max(.69,(innerHeight-88)/888),$('.spread').clientWidth/(innerWidth<=840?416:855))):'';
    const points=keyboard.clientWidth;
    if (width===points) return;
    width=points;
    size=width<=375?'s':width>=420?'l':'m';
    device.style.setProperty('--tyh',GRID[size].h+'px');
    device.toggleAttribute('data-small',size==='s');
    if (panel==='emoji') emoji(category);
    else if (!panel) keys();
  }
  function update(text) {
    const line=compact?liveField:liveMessage;
    if (take) line.show(text);
    else {
      if (field.classList.contains('spoken-window')) line.clear();
      if (compact) {
        if (field.innerText!==text && !['clean','marking','fixed'].includes(mode)) examples.render(field,text,current);
      } else if (field.textContent!==text) field.textContent=text;
    }
    const empty=!text.trim();
    const next=!text || /\n$/.test(text) || /[.!?…]["'”’»)\]]*\s+$/.test(text);
    if (cap!==next) { cap=next; paint(); }
    if (compact) {
      const box=field.parentElement;
      if (box.scrollHeight>box.clientHeight) box.scrollTop=box.scrollHeight;
      return;
    }
    send.disabled=!!panel || take || empty;
    if (send.classList.contains('empty')!==empty) {
      send.classList.toggle('empty',empty);
      send.innerHTML=ic(empty?I.mic:I.up,22,empty?1.6:2.4);
    }
    const box=field.parentElement;
    if (box.scrollHeight>box.clientHeight) box.scrollTop=box.scrollHeight;
  }
  function value() {
    const parts=[preceding, live || !take ? voicePart : '',typed].filter(Boolean);
    return parts.join(' ');
  }
  function display(next) {
    mode=next;
    take=['listening','paused','writing'].includes(next);
    beat(root,next);
    refreshBar();
    update(value());
  }
  function clearPanel() {
    panel='';
    composer.classList.remove('selected');
    page='en';
    keys();
    refreshBar();
    update(field.textContent);
  }
  function setText(text,next='draft') {
    preceding=text; typed=voicePart='';
    display(next);
  }
  function ready() {
    clearTimeout(discardTimer);
    armed=false;
    take=false;
    if (compact) {
      liveField.clear();
      undo=[preceding,typed].filter(Boolean).join(' ');
      prefix=preceding?preceding+' ':'';
      suffix=typed?' '+typed:'';
      typed=voicePart='';
      insertSample('clean');
    } else {
      const filled=[preceding,sample,typed].filter(Boolean).join(' ');
      undo=[preceding,typed].filter(Boolean).join(' ');
      setText(filled);
      status.textContent='Inserted in the sample message. '+filled;
    }
  }
  function insertSample(next) {
    const text=examples.deliver(current,field,next==='clean'?'done':next);
    // Keep an existing draft outside the span Fix is allowed to change.
    preceding=prefix+text+suffix;
    if (prefix) field.prepend(prefix);
    if (suffix) field.append(suffix);
    if (panel) clearPanel();
    display(next);
  }
  function correct(next) {
    if (mode!==next) insertSample(next);
  }
  function begin(reason) {
    waiting=false;
    correction=compact && reason==='fix';
    if (correction) return 680;
    const manual=reason==='dict';
    auto=compact && ['entry','initial','picture'].includes(reason);
    manualStop=compact && manual;
    if (compact) {
      current=examples.select(examples.has(reason)?reason:auto?'chat':examples.current()||'chat');
      sample=current.text;
      phrase=current.spoken.split(' ');
      examples.voice(0);
    }
    const existing=compact?(['draft','typed'].includes(mode)?preceding:''):
      field.textContent!==sample?field.textContent:'';
    const last=manual?existing:'';
    takeStart=manual?0:450;
    recorded=0;
    clearTimeout(discardTimer);
    device.removeAttribute('data-sent');
    sent.hidden=true;
    armed=before=caps=false;
    if (!manual) live=true;
    undo=null;
    status.textContent='Sample message';
    panel='';
    composer.classList.remove('selected');
    page='en';
    keys();
    setText(last,'tap');
    return takeStart+(auto?4380:2480);
  }
  function draw(t) {
    if (correction) {
      correct(t<680?'marking':'fixed');
      return;
    }
    if (reduced()) {
      if (manualStop) {
        display('listening');
        voicePart=current.spoken;
        examples.voice(1);
        update(value());
      } else ready();
      return;
    }
    const at=t-takeStart;
    const next=at<0?'tap':at<1730?'listening':at<2110?'writing':'draft';
    if (next==='draft') {
      if (auto && at>=3100) correct(at<3800?'marking':'fixed');
      else if (mode!=='draft' && mode!=='clean') ready();
      return;
    }
    if (mode!==next) display(next);
    if (next!=='listening') return;
    recorded=compact?Math.ceil(Math.min(1,at/1430)*phrase.length):
      Math.max(0,Math.min(phrase.length,Math.floor((at-110)/181)));
    voicePart=phrase.slice(0,recorded).join(' ');
    if (compact) examples.voice(at/1430);
    update(value());
    bar.querySelectorAll('.lv i').forEach((el,i)=>{
      el.style.height=(4+17*Math.abs(Math.sin(at*.001*(4.2+i*.82)+i*1.7))*(.64+.36*Math.cos(i*1.49)))+'px';
    });
    if (manualStop && at>=1510 && !scene.paused) {
      waiting=true;
      scene.engage();
    }
  }
  addEventListener('resize',sizePhone);

  function emoji(i=0) {
    category=i;
    panel='emoji';
    const h=GRID[size].h, rows=Math.max(2,Math.floor((h-60)/40)), cell=Math.floor((h-60)/rows);
    const [label,,icons]=categories[i];
    area.innerHTML=`<div class="emop" style="height:${h}px">
       <div class="emoh">${label}</div>
       <div class="emo" role="group" aria-label="${label}" style="grid-template-rows:repeat(${rows},${cell}px);grid-auto-columns:${cell+4}px">
       ${icons.split(' ').map(value=>button('emoji',value,value,'')).join('')}</div>
       <div class="emof"><button data-try type="button" data-mobile="letters">ABC</button>
       <div class="ecat" role="group" aria-label="Emoji groups">${categories.map((c,j)=>`<button data-try type="button" data-category="${j}" aria-label="${c[0]}" aria-pressed="${i===j}">${ic(c[1],19,1.7)}</button>`).join('')}</div>
       ${button('delete','Delete',ic(I.del,23,1.6),'')}</div></div>`;
  }
  function touchKey(value,action) {
    if (!take) {
      scene.engage();
      if (mode==='tap') mode='draft';
      if (undo!==null && (value || action==='ret' || action==='del')) {
        undo=null;
        if (compact) mode='typed';
        idle();
      }
    }
    if (action==='num'||action==='alt') {
      page=action==='num'?(page==='en'?'num':'en'):(page==='num'?'sym':'num');
      keys(); return;
    }
    if (action==='shift') {
      const now=performance.now();
      if (caps) caps=cap=false;
      else if (shiftTime && now-shiftTime<350) caps=true;
      else cap=!cap;
      shiftTime=now; paint(); return;
    }
    if (action==='emo'||action==='globe') { emoji(); return; }
    if (action==='ret') value='\n';
    const old=take?typed:compact?preceding:field.textContent;
    let next=old;
    if (action==='del') {
      const letters=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter().segment(old)].map(c=>c.segment):[...old];
      next=letters.slice(0,-1).join('');
    } else if (value) {
      if (value===' ' && /[\p{L}\p{N}] $/u.test(old)) next=old.slice(0,-1)+'. ';
      else next+=cap||caps?value.toUpperCase():value;
      if (value===' ' && page!=='en') {page='en'; keys();}
    }
    if (take) { typed=next; update(valueForField()); }
    else {
      preceding=next;
      mode=next?'typed':'empty';
      update(next);
      beat(root,mode);
    }
  }
  const valueForField=()=>value();

  function morePanel() {
    scene.engage();
    panel='more';
    controls(back,'Snippets',dictate);
    area.innerHTML=`<div class="pan"><div class="gp">${['I’m outside.','See you in a minute.','Thanks, see you soon!'].map(text=>button('snippet',text,esc(text)+ic(I.next,17),'')).join('')}</div></div>`;
    update(field.textContent);
  }
  const styles=['Improve','Shorter','Formal','Friendly'];
  function version(text) {
    if (compact && (text===sample || text===sample.replace(current.right,current.wrong))) {
      const versions={
        chat:['Use the second photo and crop out the van.','Second photo, no van.','Please use the second photo and crop out the van.','Let’s use the second photo! Can you crop out the van?'],
        email:['Hi Mira, could we start ten minutes later? Thanks!','Mira, can we start ten minutes later?','Dear Mira, would a ten-minute delay suit you? Thank you.','Hey Mira, can we start ten minutes later? Thanks so much!'],
        list:['Camera, two lenses and a tripod','Camera, 2 lenses, tripod','Please bring a camera, two lenses and a tripod.','Let’s pack the camera, both lenses and the tripod!'],
        note:['The studio opens at 10. Use the back entrance for deliveries.','Studio opens at 10. Deliveries at the back.','The studio opens at 10. Please make deliveries at the rear entrance.','We open at 10! Please bring deliveries round the back.'],
        prompt:['Suggest three two-word names for a bike shop.','Three bike shop names, two words each.','Please propose three two-word names for a bicycle shop.','Can you think of three fun names for a bike shop? Two words each!']
      };
      return versions[examples.current()][styles.indexOf(showing)];
    }
    if (text===sample || !text) return {
      Improve:'I’m wearing a green coat. I’m by the fountain.',
      Shorter:'By the fountain, green coat.',
      Formal:'You’ll find me by the fountain. I’m wearing a green coat.',
      Friendly:'Look for the green coat by the fountain. See you in a sec!'
    }[showing];
    const clean=text.trim().replace(/\s+/g,' ').replace(/^./u,c=>c.toUpperCase()).replace(/(?<![?!.])$/,'.');
    return {
      Improve:clean, Shorter:clean.split(/(?<=[?!.])\s/)[0].replace(/^(?:I’m |I am )/i,''),
      Formal:clean.replace(/\bI[’']m\b/g,'I am').replace(/\bcan[’']t\b/gi,'cannot'),
      Friendly:clean.replace(/\.$/,'!')
    }[showing];
  }
  function review(style) {
    scene.engage();
    showing=style;
    panel='review';
    composer.classList.add('selected');
    if (!field.textContent.trim()) {
      if (compact) preceding=sample;
      update(sample);
    }
    const revisionText=version(compact?preceding||sample:field.textContent);
    controls(close,
      '<span class="info">Message<small>'+(before?'Before':style)+'</small></span>'+
      button('before',before?'New':'Before',before?'New':'Before','rd before'),
      button('replace','Replace','Replace','go use'));
    area.innerHTML=`<div class="pan"><p class="rwt"></p>
        <div class="chips" role="group" aria-label="Style">${styles.map(name=>`<button data-try type="button" aria-pressed="${name===style}" data-change="${name}">${name}</button>`).join('')}</div></div>`;
    $('.rwt').textContent=before?(compact?preceding||sample:field.textContent):revisionText;
    send.disabled=true;
  }
  function insert(text) {
    undo=compact?preceding:field.textContent;
    clearPanel();
    setText(text);
    status.textContent='Inserted in this example. Undo is available.';
  }
  function mobile(action,b) {
    switch (action) {
      case 'system':
        if (take) mobile('finish',b);
        else scene.play('dict');
        break;
      case 'dict': scene.play('dict'); break;
      case 'fix': scene.play('fix'); break;
      case 'finish':
        auto=manualStop=false;
        if (mode!=='writing') {
          clearTimeout(discardTimer);
          armed=false;
          if (reduced() || waiting) {waiting=false;ready();}
          else scene.seek(takeStart+1730);
        }
        break;
      case 'pause': {
        auto=false;
        if (armed) {clearTimeout(discardTimer);armed=false;}
        const paused=(reduced()||waiting)?mode!=='paused':scene.toggle();
        display(paused?'paused':'listening');
        break;
      }
      case 'live': auto=false; live=!live; refreshBar(); update(value()); break;
      case 'discard':
        auto=false;
        if (armed) {
          scene.engage();
          clearTimeout(discardTimer);
          armed=false;
          undo=null;
          setText([preceding,typed].filter(Boolean).join(' '),'empty');
          status.textContent='Sample discarded.';
        } else {
          armed=true;
          if (!scene.paused) scene.toggle();
          display('paused');
          discardTimer=setTimeout(()=>{armed=false; if (take) refreshBar();},3000);
        }
        break;
      case 'undo': {
        scene.engage();
        const text=undo;
        undo=null;
        if (panel) clearPanel();
        setText(text||'',text?'typed':'empty');
        status.textContent='Undone.';
        break;
      }
      case 'rewrite': before=false; review('Shorter'); break;
      case 'before': before=!before; review(showing); break;
      case 'replace': insert(version(compact?preceding||sample:field.textContent)); break;
      case 'more': morePanel(); break;
      case 'snippet': insert(((compact?preceding:field.textContent)+' '+b.getAttribute('aria-label')).trim()); break;
      case 'letters': case 'close': clearPanel(); break;
      case 'globe':
        if (panel) clearPanel();
        else { if (!take) scene.engage(); emoji(); }
        break;
      case 'emoji': touchKey(b.textContent); break;
      case 'delete': touchKey(null,'del'); break;
    }
  }
  keyboard.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if (!b) return;
    if (compact && mode==='marking') {
      scene.engage();
      correct('fixed');
    }
    if (compact && mode==='clean' && b.dataset.mobile!=='fix') scene.engage();
    if (b.dataset.mobile) mobile(b.dataset.mobile,b);
    else if (b.dataset.change) { before=false; review(b.dataset.change); }
    else if (b.dataset.category) emoji(+b.dataset.category);
    else if (b.matches('.key')) touchKey(b.dataset.c,b.dataset.a);
  });
  area.addEventListener('pointerdown',e=>{ if (e.target.closest('.key') && !e.target.closest('.key.f')) e.preventDefault(); });
  send.addEventListener('click',()=>{
    if (send.disabled || !field.textContent.trim()) return;
    scene.engage();
    sent.textContent=field.textContent;
    sent.hidden=false;
    device.setAttribute('data-sent','');
    undo=null;
    setText('','sent');
    status.textContent='Sent in this example only.';
    $('.dict')?.focus({preventScroll:true});
  });
  return {
    attach(section,clock) {
      root=section;
      scene=clock;
      compact=root===examples.first;
      positionMic();
      device=compact?$('[data-keyboard-slot]'):handset;
      (compact?device:$('.device-screen')).append(keyboard);
      field=compact?examples.field:message;
      status=compact?examples.announcement:$('#pnow span');
      composer=compact?$('.typing-area'):$('.message-input');
      sample=original;
      phrase=sample.split(' ');
      width=0;
      panel='';
      sizePhone();
    },
    set scene(clock) { scene=clock; },
    reset:begin, draw,
    leave() { clearTimeout(discardTimer); }
  };
};
