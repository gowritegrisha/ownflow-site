/* Adapted from the approved gold Wave and light drawing. All inputs are scripted. */
(() => {
  'use strict';
  const {reduced} = window.ownflowPreview;
  const ic=(d,f)=>`<svg width="14" height="14" viewBox="0 0 24 24" ${f?'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${d}</svg>`;
  const P=ic('<rect x="5" y="4" width="5" height="16" rx="1.6"/><rect x="14" y="4" width="5" height="16" rx="1.6"/>',1),G=ic('<path d="M7 4.5v15l13-7.5z"/>',1),C=ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),S=ic('<rect x="6" y="6" width="12" height="12" rx="2.5"/>',1);
  const MIC=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5"/><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22"/></svg>`;
  const REC=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="12" r="3.6" fill="var(--rec)" stroke="none"/><path d="M12.4 9.6v4.8M17 5v14M21.6 8.6v6.8"/></svg>`;
  const moon=(c,z=20)=>`<svg viewBox="0 0 64 64" width="${z}" height="${z}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M32 5a27 27 0 1 0 0 54a27 27 0 1 0 0-54zM37.5 14.5a15 15 0 1 0 0 30a15 15 0 1 0 0-30z"/>${c?`<circle cx="37.5" cy="29.5" r="12.5" fill="var(--bar)"/>`:""}</svg>`;
  const bars = '<span class="gold-bars" aria-hidden="true">' + '<i></i>'.repeat(9) + '</span>';
  const SAND = [244,182,86], GOLD = [244,172,66], GREEN = [62,196,126], GREY = [190,188,180];
  const sizes = {rest:40, menu:106, hold:81, talk:146, paused:135, write:81, done:83, fixing:83, fixed:83,
    soon:211, call:181, cpaused:135, confirm:226, cwrite:81, cdone:165};
  const names = {rest:'at rest', menu:'controls', hold:'listening while keys are held', talk:'listening',
    paused:'paused', write:'writing', done:'text inserted', fixing:'correcting the last dictation', fixed:'word corrected', soon:'meeting detected', call:'recording a call',
    cpaused:'recording paused', confirm:'finish recording?', cwrite:'writing notes', cdone:'notes ready'};
  const btn = (action, label, content, cls='') =>
    `<button data-try type="button" class="${cls}" data-action="${action}" aria-label="${label}">${content}</button>`;

  function content(state) {
    const paused = state.endsWith('paused');
    const meeting = state.startsWith('c');
    const pause = paused ? btn('go','Resume',G) : btn('pause','Pause',P);
    const finish = meeting ? btn('fin','Finish and write notes',S,'pill-end') : btn('fin','Finish and insert',C,'pill-end');
    const clock = '<span class="pill-time" aria-hidden="true"></span>';
    const action = (id,name) => btn(id,name,name,'pill-end pill-text');
    const mark = `<span class="pill-mark">${moon('idle')}</span>`;
    switch (state) {
      case 'rest': return btn('menu','Open Ownflow pill',moon('idle'),'pill-mark');
      case 'menu': return mark+btn('dict','Dictate',MIC,'pill-icon')+btn('rec','Record a meeting',REC,'pill-icon');
      case 'talk': return bars+pause+finish;
      case 'call': return bars+clock+pause+finish;
      case 'paused': case 'cpaused': return '<span>Paused</span>'+pause+finish;
      case 'write': case 'cwrite': case 'hold': return bars;
      case 'done': return `<span class="pill-check">${C}</span>`+btn('fix','Fix','Fix','pill-text');
      case 'fixing': return `<span class="pill-check">${C}</span><span class="pill-press">Fix</span>`;
      case 'fixed': return btn('menu','Fixed. Open Ownflow pill',`<span class="pill-check">${C}</span>Fixed`,'pill-receipt');
      case 'soon': return mark+'<span>Taking notes?</span>'+action('rec','Record');
      case 'confirm': return bars+clock+pause+action('fin','Finish?');
      case 'cdone': return '<span>Notes ready</span>'+action('open','Open');
    }
  }

  /* Two strokes around the same rounded rectangle. The voice carries the light
     further around its edge. In a call the brighter side follows the speaker. */
  function lamp(canvases) {
    let angle=.7, power=.8, reach=-.2, color=SAND;
    return (w,state,level,t,other,instant) => {
      const writing=state.endsWith('write'), voice=state==='talk' || state==='hold';
      const [rgb,span,strength,direction] = voice ?
        [GOLD,-.35+1.5*level,.35+.65*level,.7] :
        state==='call' || state==='confirm' ? [other?SAND:GOLD,-.3+1.2*level,.3+.7*level,other?Math.PI-.5:.5] :
        writing ? [SAND,-.15,.8,instant?.7:t*4.4] :
        state.endsWith('done') || state==='fixed' ? [GREEN,-.1,.75,.7] :
        state.endsWith('paused') ? [GREY,-.6,.22,.7] : [SAND,-.2,.8,.7];
      const da = direction-angle;
      angle += Math.atan2(Math.sin(da),Math.cos(da))*(instant?1:writing?.6:.16);
      reach += (span-reach)*(instant?1:.35);
      power += (strength-power)*(instant?1:.35);
      color = color.map((v,i)=>v+(rgb[i]-v)*(instant?1:.22));
      const h=40, p=30, d=2, width=w+p*2, height=h+p*2;
      const lx=Math.cos(angle), ly=Math.sin(angle), cx=width/2, cy=height/2;
      for (const canvas of canvases) {
        const glow=canvas.className==='glow';
        if (canvas.width!==width*d) {
          canvas.width=width*d; canvas.height=height*d;
          canvas.style.width=width+'px'; canvas.style.height=height+'px';
        }
        const g=canvas.getContext('2d');
        g.setTransform(d,0,0,d,0,0); g.clearRect(0,0,width,height);
        const grad=g.createLinearGradient(cx-lx*w/2,cy-ly*h/2,cx+lx*w/2,cy+ly*h/2);
        for (let i=0;i<=16;i++) {
          const q=i/16*2-1,k=Math.max(0,Math.min(1,(q+reach)/.95));
          const a=k*k*(3-2*k), m=glow?0:.38;
          const values=color.map(z=>Math.round(z+(255-z)*m)).join();
          grad.addColorStop(i/16,`rgba(${values},${(a*(glow?Math.min(1,power+.15):1)).toFixed(3)})`);
        }
        g.strokeStyle=grad; g.lineWidth=glow?6+12*power:2;
        g.beginPath();
        const offset=glow?0:1;
        g.roundRect(p+offset,p+offset,w-offset*2,h-offset*2,20-offset);
        g.stroke();
      }
    };
  }

  function createPill(host, act) {
    host.innerHTML = '<div class="mac-pill" role="group"><canvas class="glow" aria-hidden="true"></canvas>'+
      '<span class="pill-body"></span><canvas class="rim" aria-hidden="true"></canvas>'+
      '<div class="pill-contents"></div><span class="pill-caption" aria-hidden="true" hidden></span></div>';
    const pill = host.querySelector('.mac-pill');
    const inside = pill.querySelector('.pill-contents');
    const caption = pill.querySelector('.pill-caption');
    const light = lamp(pill.querySelectorAll('canvas'));
    const alert = document.createElement('span');
    alert.className='sr';
    alert.setAttribute('role','status');
    host.append(alert);
    let state='', level=0, frame=0, start=0, width=40, from=40, goal=40, second=0, other=false;
    let hint='', auto='', tellUntil=0, sentenceTimer, foldTimer;
    let buttonBars=[], clock, pressedAt=0, touch=false;
    function label() {
      const action=hint||auto;
      const target = inside.querySelector('[data-action="'+action+'"]');
      const message = (target?.classList.contains('pill-text') || action==='menu') ? '' : target?.getAttribute('aria-label');
      const tell=performance.now()<tellUntil && ['call','cpaused','confirm'].includes(state);
      const text=message || (tell?'Tell them you’re recording.':'');
      caption.hidden=!text;
      if (!text) return;
      caption.textContent=text;
      if (message && action==='dict') {
        const key=document.createElement('kbd');
        key.textContent='⌥⌘';
        caption.append(key);
      }
      const rect=pill.getBoundingClientRect();
      let x=rect.left+rect.width/2;
      if (message) {
        const box=target.getBoundingClientRect();
        x=box.left+box.width/2;
      }
      const edge=caption.offsetWidth/2+8;
      caption.style.left=(Math.max(edge,Math.min(innerWidth-edge,x))-rect.left)+'px';
    }
    function paint(now) {
      frame=0;
      const still=reduced(), t=still?1:now/1000;
      const part=still?1:Math.min(1,Math.max(0,(now-start)/(state.endsWith('write')?200:330)));
      const moving=part<1;
      const v=still?.6:Math.max(.05,Math.abs(Math.sin(t*2.1))*(.35+.65*Math.abs(Math.sin(t*7.3))));
      const current=Math.round(from+(goal-from)*(1-(1-part)**4));
      if (width!==current || !pill.style.getPropertyValue('--pill-width')) {
        width=current;
        pill.style.setProperty('--pill-width',current+'px');
        if (!caption.hidden) label();
      }
      if (!moving) pill.removeAttribute('data-changing');
      level+=(v-level)*(v>level?.5:.16);
      const writing=state.endsWith('write');
      buttonBars.forEach((b,i)=>{
        const m=writing?.12+.5*Math.pow(Math.max(0,Math.cos(t*5-i*.62)),4):
          (.1+.9*level)*(.28+.72*Math.abs(Math.sin(t*(3.1+i%3*.9)+i*2.4)))*(1-.05*Math.abs(i-4));
        b.style.height=4+20*m+'px';
      });
      light(width,state,level,t,other,still || !moving && !buttonBars.length);
      if (!still && (moving || buttonBars.length) && !document.hidden) frame=requestAnimationFrame(paint);
    }
    function set(next, seconds=0, speaker=false) {
      second=Math.floor(seconds);
      other=speaker;
      const w=sizes[next]+((next==='call'||next==='confirm') && second>=600?8:0);
      if (state!==next || w!==goal) {
        const before=state;
        const focus=inside.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
        state=next;
        hint=auto='';
        start=performance.now();
        from=width;
        goal=w;
        pill.dataset.ph=next;
        pill.setAttribute('aria-label','Ownflow pill, '+names[next]);
        pill.toggleAttribute('data-changing',!!before && !reduced() && from!==w);
        inside.innerHTML=content(next);
        buttonBars=[...inside.querySelectorAll('.gold-bars i')];
        clock=inside.querySelector('.pill-time');
        if (next==='call' && before!=='cpaused' && before!=='confirm') {
          tellUntil=start+8000;
          alert.textContent='Tell them you’re recording.';
          clearTimeout(sentenceTimer);
          sentenceTimer=setTimeout(label,8010);
        }
        if (next==='cdone' || next==='done') alert.textContent=names[next];
        if (next==='rest'||next==='soon') alert.textContent='';
        if (focus) inside.querySelector('button')?.focus({preventScroll:true});
        label();
        cancelAnimationFrame(frame);
        paint(start);
      }
      if (clock) {
        const stamp=Math.floor(second/60)+':'+String(second%60).padStart(2,'0');
        if (stamp!==clock.textContent) {
          clock.textContent=stamp;
          clock.classList.toggle('long',stamp.length>4);
        }
      }
    }
    function point(e) {
      const item=e.target.closest('[data-action]');
      const next=item?.dataset.action || '';
      if (next!==hint) { hint=next; label(); }
    }
    function open() {
      clearTimeout(foldTimer);
      if (state==='rest') act('menu');
    }
    function fold() {
      clearTimeout(foldTimer);
      foldTimer=setTimeout(()=>{
        if (state==='menu' && !inside.querySelector(':focus-visible') && (!pill.matches(':hover') || touch)) act('rest');
      },240);
    }
    pill.addEventListener('pointerenter',e=>{
      touch=e.pointerType==='touch';
      if (!touch && e.buttons===0) open();
    });
    pill.addEventListener('pointermove',e=>{
      if (e.pointerType!=='touch') {
        if (state==='rest') open();
        point(e);
      }
    });
    pill.addEventListener('focusin',e=>{ if (e.target.matches(':focus-visible')) point(e); });
    pill.addEventListener('pointerleave',()=>{ hint=''; label(); if (!touch) fold(); });
    pill.addEventListener('focusout',()=>{ hint=''; label(); if (!touch) fold(); });
    pill.addEventListener('pointerdown',()=>{pressedAt=performance.now();});
    pill.addEventListener('click',e=>{
      const button=e.target.closest('[data-action]');
      if (!button) return;
      if (e.detail && state==='menu' && pressedAt-start<600) {
        hint=button.dataset.action;
        label();
        return;
      }
      act(button.dataset.action);
    });
    pill.addEventListener('keydown',e=>{
      if (e.key==='Escape' && state==='menu') {
        act('rest');
        inside.querySelector('button')?.focus({preventScroll:true});
      }
    });
    document.addEventListener('pointerdown',e=>{
      if (state==='menu' && !pill.contains(e.target)) act('rest');
    });
    document.addEventListener('visibilitychange',()=>{
      if (!document.hidden && !frame && buttonBars.length) paint(performance.now());
    });
    addEventListener('resize',()=>{ if (!caption.hidden) label(); });
    return {
      set,
      hint(value) { if (auto!==value) { auto=value; label(); } },
      leave() {
        clearTimeout(foldTimer); clearTimeout(sentenceTimer);
        cancelAnimationFrame(frame);
        frame=0;
        state='';
      },
      get state() { return state; }
    };
  }
  window.ownflowPreview.createPill = createPill;
})();
