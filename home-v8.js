(() => {
"use strict";
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const R=document.documentElement;
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const fixed=new URLSearchParams(location.search).get('still')==='1';
const calm=()=>reduce.matches||fixed;
let paused=false,last=0;
const rib=$('#rib'),hero=$('.hero'),PH=matchMedia('(max-width:600px)'),bars=$('#bars'),seen=new Set();let turn=8,left=5;
const fit=c=>{const d=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!==w*d||c.height!==h*d){c.width=w*d;c.height=h*d}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);return[x,w,h]};
const V=(()=>{const D={"en_hero":{"len":6.55,"lv":"15975789774210002722479694378542221000000257655662144662455234015542255542000000009986301369646567764100167887685353100125742102100","w":"Hi|4|16|Mira,||39|the|23|10|plan|9|14|is||16|ready.||26|Can|50|10|we||14|move||14|the||16|review||30|to||16|Thursday?||40|And|64|16|tell||32|Leo,||48|the|13|11|numbers||26|look||24|great.||10"},"es_hero":{"len":6.91,"lv":"2989856779842000000067138976525744331232100000000599664145356345463423555313544532220000000006566699668897414453255667523543113222343211000","w":"Hola|4|26|Mira,||32|el|38|10|plan||22|está||22|listo.||46|¿Podemos|46|26|pasar||28|la||18|revisión||42|al||10|jueves?||38|Y|58|8|dile||14|a||16|Leo||20|que||20|los||16|números||26|van||28|genial.||50"},"fr_hero":{"len":6.78,"lv":"1379665575898631000002641699751155320000000000543726426565663555555664474244200000000004763022569856778712543333531122430004413343221100","w":"Salut|4|25|Mira,||46|le|33|11|plan|4|16|est||16|prêt.||26|On|50|6|peut|2|12|décaler||32|la||16|réunion||34|à||14|jeudi ?||46|Et|44|12|dis||34|à||8|Leo||20|que||20|les||14|chiffres||34|sont|4|14|excellents.||34"},"de_hero":{"len":8.29,"lv":"1598967675773321000049129986421577335321111000000013685757337744646310434532562144434444320000000000048887410044998146889656521014403445899847557543583156445332332100","w":"Hallo|4|35|Mira,||35|der|28|10|Plan|4|16|ist||16|fertig.||40|Können|63|21|wir||10|das||14|Meeting||20|auf||24|Donnerstag||52|verschieben?||50|Und|66|16|sag||48|Leo,||62|die|10|8|Zahlen||34|sehen||28|super|38|10|aus.||50"},"ru_hero":{"len":6.92,"lv":"1576991688674210000169975924642110000000000169856355445313421376234533312574211000000000157655458566556688523141147712652440234414332221000","w":"Привет,|4|29|Мира,|8|28|план|30|14|готов.||22|Можем|84|30|перенести|28|10|встречу||46|на||8|четверг?||42|И|61|11|скажи||44|Лео,||42|что|2|10|цифры|16|30|отличные.||66"}},N=['en','es','fr','de','ru'];for(const k in D){const s=D[k].w.split('|');let t=0;for(D[k].w=[];s[0];){const[c,a,b]=s.splice(0,3),u=c[0]==='~';D[k].w.push([u?c.slice(1):c,(t+=+a)/100,(t+=+b)/100,u])}}let lang='en';const subs=[];
const lvl=(k,t)=>{const a=D[k].lv,n=Math.floor(t/.05);return t<0?0:+a[n]||0};
return {D,N,lvl,get lang(){return lang},
 on:f=>subs.push(f),set(l,from){lang=l;$$('.lng').forEach(g=>{$$('[data-l]',g).forEach(o=>{const y=o.dataset.l===l;o.setAttribute('aria-selected',y);if(y){const b=$('.lb',g),t=$('b',b),f=$('.fl',b);if(f)f.dataset.f=$('.fl',o).dataset.f;t.textContent=o.textContent.trim();t.lang=l;b.setAttribute('aria-label','Language of the voice: '+t.textContent)}})});subs.forEach(f=>f(l,from))}}})();
$$('.lng').forEach(g=>{const b=$('.lb',g),m=$('.lm',g),O=$$('[data-l]',m);
const shut=k=>{if(m.hidden)return;m.hidden=true;b.setAttribute('aria-expanded',false);if(k)b.focus({preventScroll:true})},open=()=>{m.hidden=false;b.setAttribute('aria-expanded',true);(O.find(o=>o.dataset.l===V.lang)||O[0]).focus({preventScroll:true})},take=o=>{shut(true);V.set(o.dataset.l,'press')};
b.onclick=()=>m.hidden?open():shut(true);b.onkeydown=e=>{if((e.key==='ArrowDown'||e.key==='ArrowUp')&&m.hidden){e.preventDefault();open()}};
O.forEach((o,n)=>{o.onclick=()=>take(o);o.onkeydown=e=>{const to={ArrowDown:n+1,ArrowUp:n-1,Home:0,End:O.length-1}[e.key];if(to!==undefined){e.preventDefault();O[(to+O.length)%O.length].focus()}else if(e.key==='Enter'||e.key===' '){e.preventDefault();take(o)}else if(e.key==='Escape'){e.preventDefault();shut(true)}else if(e.key==='Tab')shut()}});
document.addEventListener('pointerdown',e=>{if(!g.contains(e.target))shut()});addEventListener('scroll',()=>shut(m.contains(document.activeElement)),{passive:true})});
const H = { k:'en_hero' };
const flow=$('.flow'), waveButton=$('#wave'), pill=$('.hero .pill'), meter=$$('.hero .pill .mt i');
const play=$('#hb'), see=$('#see'), fail=$('#fail');
const PAUSE='M9 6v12M15 6v12', PLAY='M8 5l11 7-11 7z';
const clamp = n => Math.min(1, Math.max(0,n));
let belt, position = 0, speech = null;
function layout(ctx, width, height) {
  const box = rib.getBoundingClientRect(), capsule = pill.getBoundingClientRect();
  const left = capsule.left - box.left, right = capsule.right - box.left;
  const mobile = PH.matches, track = V.D[H.k];
  const size = mobile ? Math.min(21,Math.max(16,(width-188)/8.2)) :
    Math.min(38,width/38,Math.max(19,(left-42)/14.55));
  const font = '600 '+size+'px Onest';
  ctx.font = font;
  const space = ctx.measureText(' ').width;
  const pitch = mobile ? 5.9 : 10.6;
  const words = [], sound = [];
  let pen = 0, index = 0;
  for (const [text,from,to] of track.w) {
    const letters = [];
    for (let j=0; j<text.length; j++) {
      const glyph = ctx.measureText(text[j]);
      const origin = ctx.measureText(text.slice(0,j+1)).width - glyph.width;
      letters.push({ch:text[j], x:origin, left:origin-glyph.actualBoundingBoxLeft,
        right:origin+glyph.actualBoundingBoxRight});
    }
    const first = letters[0].left, last = letters.at(-1).right;
    const length = last-first, start = pen, end = start+length;
    for (const g of letters) {
      g.x += start-first;
      g.left += start-first;
      g.right += start-first;
    }
    const pieces = Math.max(2, Math.round(length/pitch));
    const thickness = Math.min(mobile ? 3.3 : 5, length/(pieces*1.35));
    const sample = f => V.lvl(H.k,from+(to-from)*Math.min(.999999,clamp(f)));
    for (let j=0; j<pieces; j++) {
      const f = j/(pieces-1);
      const level = (sample(f)+sample(f+.45/pieces)+sample(f-.45/pieces))/27;
      sound.push({x:start+(length-thickness)*f, thickness, level, start, end});
    }
    words.push({text,index,from,to,start,end,letters});
    index += text.length+1;
    const next = track.w[words.length];
    const pause = next ? Math.max(0,next[1]-to) : .6;
    const gap = space*1.35 + size*Math.min(.38,pause*.63) + (next ? 0 : size*.33);
    const dots = Math.max(1,Math.floor(gap/pitch));
    for (let d=0; d<dots; d++) {
      const dot = mobile ? 2.4 : 3.8;
      sound.push({x:end+gap*(d+.5)/dots-dot/2,thickness:dot,level:0});
    }
    pen = end+gap;
  }
  const centerY = capsule.top - box.top + capsule.height/2;
  const amplitude = mobile ? Math.min(11.5, height*.105) : Math.min(height*.054,left*.085);
  const radius = Math.max(1, left);
  function baseline(x) {
    const u = Math.max(0,x-right,left-x)/radius;
    return centerY + (x<left ? -1 : 1)*amplitude*(.5-.5*Math.cos(Math.min(1,u)*4.65));
  }
  return {key:H.k,width,height,font,size,words,sound,left,right,mobile,baseline,length:pen,
    speed:mobile ? Math.max(36,Math.min(60,(left-8)/2.6)) : Math.min(109,Math.max(64,(left-16)/4.15))};
}
function opening(b) {
  const firstSentence = b.words.find(w=>/[.?!]$/.test(w.text));
  const room = b.left - Math.min(20, b.left*.075);
  const word = [firstSentence, b.words[1]].find(w=>w.end<=room) ?? b.words[0];
  return word.end - (calm() ? 0 : (word.end-word.start)*(b.mobile ? .35 : .39));
}
function measure(ctx,w,h,reset) {
  const old = belt;
  belt = layout(ctx,w,h);
  if (!old || old.key!==belt.key || reset || calm()) {
    position = opening(belt);
    rib.lang = V.lang;
    rib.setAttribute('aria-label',belt.words.map(word=>word.text).join(' '));
  } else {
    const ratio = belt.length/old.length;
    position *= ratio;

  }
}
function beltPosition(b, dt) {
  if (!speech) return position + b.speed*dt;
  const t = speech.currentTime;
  let end = 0, last = 0;
  for (const word of b.words) {
    if (t < word.from) return end + (word.start-end)*(t-last)/(word.from-last);
    if (t < word.to) return word.start + (word.end-word.start)*(t-word.from)/(word.to-word.from);
    end = word.end;
    last = word.to;
  }
  return end + (b.length-end)*clamp((t-last)/Math.max(.001,V.D[b.key].len-last));
}
function ribbon(dt=0, reset=false, refresh=false) {
  const [ctx,w,h] = fit(rib);
  if (!w || !h) return;
  if (!belt || reset || refresh || belt.width!==w || belt.height!==h) measure(ctx,w,h,reset);
  const b=belt, {left,right,baseline:Y,mobile,size,length} = b;
  position = beltPosition(b,dt);
  const cursor = position;
  const cycle = Math.floor(cursor/length);
  const accent = '#ffdb91';
  ctx.font = b.font;
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,0,left,h);
  ctx.clip();
  ctx.shadowColor = '#1c1436a6';
  ctx.shadowBlur = mobile ? 10 : 15;
  for (let c=cycle;c>=0 && left+(c+1)*length-cursor>0;c--) {
    const at = cursor-c*length;
    for (const word of b.words) {
      if (word.start>at || left+word.end<at) continue;
      const glow = clamp(1-Math.max(0,at-word.end)/(size*.91));
      ctx.fillStyle = glow===1 ? accent : glow===0 ? '#fff' :
        'rgb(255,'+Math.round(255-36*glow)+','+Math.round(255-110*glow)+')';
      for (const g of word.letters) {
        const x = left+g.x-at;
        if (at<g.left || left+g.right<at || g.ch===' ') continue;
        ctx.save();
        ctx.globalAlpha = clamp((x+size*.35)/(mobile ? 20 : 100));
        ctx.translate(x,Y(x));
        ctx.rotate(Math.atan((Y(x+2)-Y(x-2))*.25));
        ctx.fillText(g.ch,0,0);
        ctx.restore();
      }
    }
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(right,0,w-right,h);
  ctx.clip();
  const reach = w-right;
  for (let c=cycle;c*length<=cursor+reach;c++) {
    const at = cursor-c*length;
    for (const bar of b.sound) {
      const x = right+bar.x-at;
      if (x>w) break;
      if (x+bar.thickness<right) continue;
      const hot = bar.start<=at && at<=bar.end;
      const tall = bar.start==null ? bar.thickness :
        (mobile ? 4 : 6) + Math.pow(bar.level,1.08)*(mobile ? 30 : Math.min(104,h*.135));
      ctx.globalAlpha = clamp((w-x)/Math.min(150,reach*.32)+.08);
      ctx.fillStyle = hot ? accent : bar.start==null ? '#fff8dd99' : '#fff9f3';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x,Y(x)-tall/2,bar.thickness,tall,bar.thickness/2);
      else ctx.rect(x,Y(x)-tall/2,bar.thickness,tall);
      ctx.fill();
    }
  }
  ctx.restore();
  const current = cursor-cycle*length;
  const count = mobile ? 6 : meter.length;
  for (let i=0;i<count;i++) {
    const p = current+(i-count/2)*(mobile ? 3.1 : 4.1);
    const word = b.words.find(v=>p>=v.start && p<v.end);
    const value = word ? V.lvl(b.key,word.from+(word.to-word.from)*(p-word.start)/(word.end-word.start)) : 0;
    const height = 4+value*2.5+'px';
    if (meter[i].style.height!==height) meter[i].style.height=height;
  }
}
R.classList.add('try');
function squares(t){const[x,w,h]=fit(bars),p=w<600?7:9;for(let a=0;a<w;a+=p){const u=a/w,e=Math.pow(Math.sin(u*Math.PI*5+.6),2)*.7+.3,v=Math.abs(Math.sin(a*.021+t*.9)*Math.sin(a*.0083-t*.5)),n=Math.round(e*v*h/p*.95);for(let k=0;k<n;k++){x.fillStyle=`rgba(246,207,147,${.8*(1-k/n)+.08})`;x.fillRect(a,h-(k+1)*p,p-2,p-2)}}}
{const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d',{willReadFrequently:true});x.textBaseline='top';x.font='18px sans-serif';x.fillText('🇺🇸',0,2);const d=x.getImageData(0,0,24,24).data;let flags=false;
for(let i=0;i<d.length&&!flags;i+=4)flags=d[i+3]>40&&(Math.abs(d[i]-d[i+1])>40||Math.abs(d[i+1]-d[i+2])>40);
if(!flags){const code=(f,l)=>{f.dataset.f=l.toUpperCase();f.classList.add('code')};$$('.hero .lm [data-l]').forEach(o=>code($('.fl',o),o.dataset.l));code($('.hero .lb .fl'),V.lang)}}
let failed=false, speechPaused=false;
let endPaused=false, frameId=0;
const endButton=$('.end .stop');
function drawStill() {
  ribbon(0,false,true);
  squares(turn);
}
function show() {
  const active=!!speech&&!speechPaused, mobile=PH.matches;
  play.toggleAttribute('data-on',active);
  const caption=active ? (mobile?'Pause':'Stop') : mobile ? (speechPaused?'Resume':'Play') : 'Hear it';
  $('path',play).setAttribute('d',active?(mobile?'M7 6h3.5v12H7zM13.5 6H17v12h-3.5z':'M7 7h10v10H7z'):PLAY);
  $('span',play).textContent=active?'Stop':'Hear it';
  play.setAttribute('aria-label',caption);
  waveButton.setAttribute('aria-label',paused?'Move the words again':'Pause the moving words');
  waveButton.setAttribute('aria-pressed',String(paused));
  waveButton.disabled=calm();
  fail.hidden=!failed;
  see.hidden=!failed;
  requestDraw();
  $('#hold').setAttribute('aria-label',paused?'Play the animation':'Pause the animation');
  $('#hold path').setAttribute('d',paused?PLAY:PAUSE);
}
function stopSpeech(error=false) {
  const audio=speech;
  speech=null;
  if (audio) {
    audio.onended=audio.onerror=null;
    audio.pause();
  }
  failed=error;
  speechPaused=false;
  show();
}
function speak() {
  if (speech && !PH.matches) return stopSpeech();
  if (speech && !speechPaused) {
    speech.pause();
    speechPaused=true;
    show();
    return;
  }
  const audio=speech ||= new Audio('assets/home/voice/'+H.k+'.m4a');
  audio.onended=()=>stopSpeech();
  audio.onerror=()=>stopSpeech(true);
  speechPaused=false;
  failed=false;
  paused=false;
  show();
  audio.play().catch(()=>{if(speech===audio && !speechPaused) stopSpeech(true)});
}
V.on(l=>{stopSpeech();H.k=l+'_hero';ribbon(0,true)});
const initial=(PH.matches?navigator.languages:[navigator.language]).map(l=>l.slice(0,2).toLowerCase()).find(l=>V.N.includes(l));
if(initial&&initial!=='en')V.set(initial,'browser');

play.addEventListener('click',speak);
play.addEventListener('keydown',e=>{if(e.repeat)e.preventDefault()});
function toggleHero() {
  if (calm()) return;
  if (speech) stopSpeech();
  paused=!paused;
  show();
}
$('#hold').onclick=waveButton.onclick=toggleHero;
function updateEndButton() {
  const over=PH.matches && left<=0;
  endButton.setAttribute('aria-label',over||endPaused?'Play the animation':'Pause the animation');
  $('path',endButton).setAttribute('d',endPaused||over?PLAY:PAUSE);
}
bars.onclick=endButton.onclick=()=>{
  if (calm()) return;
  if (PH.matches && left<=0) {
    left=5; endPaused=false;
  } else endPaused=!endPaused;
  updateEndButton();
  requestDraw();
};
function resetHero() {
  stopSpeech();
  paused=false;
  R.classList.toggle('js',!calm());
  ribbon(0,true);
  squares(turn);
  updateEndButton();
  show();
}
const io=new IntersectionObserver(entries=>{
  for (const e of entries) {
    if(e.isIntersecting && e.intersectionRatio>0) {
      seen.add(e.target);
      if(e.target===bars) {left=5;endPaused=false;updateEndButton()}
    } else {
      seen.delete(e.target);
      if(e.target===hero) {
        if(speech)stopSpeech();
        if(paused) {paused=false;show()}
      }
    }
  }
  requestDraw();
}, {threshold:[0,.001]});
io.observe(hero);
io.observe(bars);
PH.addEventListener('change',resetHero);
reduce.addEventListener('change',resetHero);
addEventListener('resize',drawStill);
addEventListener('pagehide',()=>stopSpeech());
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSpeech();else requestDraw()});
flow.classList.add('live');
resetHero();
document.fonts.ready.then(drawStill);
function requestDraw() {
  const visible=(seen.has(hero)&&!paused&&!speechPaused) ||
    (seen.has(bars)&&!endPaused&&(!PH.matches||left>0));
  if (visible && !frameId && !calm() && !document.hidden) frameId=requestAnimationFrame(tick);
}
function tick(now){
  frameId=0;
  const delta=Math.min(.05,(now-last)/1000);
  last=now;
  if (!calm()&&!document.hidden) {
    if (seen.has(hero)&&!paused&&!speechPaused) {
      ribbon(delta);
    }
    if (seen.has(bars)&&!endPaused&&(!PH.matches||left>0)) {
      turn+=PH.matches?delta*Math.min(1,left):delta;
      left-=delta;
      squares(turn);
      if(PH.matches && left<=0)updateEndButton();
    }
  }
  requestDraw();
}
})();

(() => {
  'use strict';
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const still = new URLSearchParams(location.search).get('still') === '1';
  const reduced = () => media.matches || still;
  const scenes = [];
  let frame = 0;
  function queue() {
    if (!document.hidden && !frame) frame = requestAnimationFrame(check);
  }
  function check(now) {
    frame = 0;
    scenes.forEach(scene => scene.visit(now));
  }

  function register(root, duration, example) {
    const picture = root.querySelector('[data-picture]');
    const meter = document.createElement('span');
    meter.className = 'scene-progress';
    meter.setAttribute('aria-hidden','true');
    picture.append(meter);
    let visited = false, running = false, paused = false, elapsed = 0, last = null, length = duration;

    function draw(t) {
      example.draw(t);
      if (running) meter.style.setProperty('--fraction',String(Math.min(1,t/length)));
    }
    function play(reason = 'picture') {
      visited = true;
      elapsed = 0;
      last = null;
      paused = false;
      root.removeAttribute('data-paused');
      root.removeAttribute('data-running');
      root.removeAttribute('data-interactive');
      root.removeAttribute('data-beat');
      length = example.reset(reason) || duration;
      running = !reduced();
      if (running) {
        if (reason !== 'entry') void picture.offsetWidth;
        root.setAttribute('data-running', '');
        draw(0);
        queue();
      } else {
        draw(length);
        example.done?.();
      }
    }
    function stop(manual) {
      running = paused = false;
      root.removeAttribute('data-running');
      root.removeAttribute('data-paused');
      if (manual) {
        root.setAttribute('data-interactive', '');
        visited = true;
      }
    }
    function visit(now) {
      const area = picture.getBoundingClientRect();
      const visible = Math.min(innerHeight, area.bottom) - Math.max(0, area.top);
      if (visible <= 0) {
        if (visited && example.once) {
          if (running) {
            stop(false);
            draw(length);
          }
          return;
        }
        if (visited) {
          stop(false);
          visited = false;
          example.leave?.();
          if (!reduced() && !root.hasAttribute('data-interactive')) {
            example.reset('initial');
            draw(0);
          }
        }
        return;
      }
      if (!visited && visible >= .32 * Math.min(innerHeight, area.height)) play('entry');
      if (!running || paused || document.hidden) return;
      if (last !== null) elapsed += Math.min(140, now - last);
      last = now;
      draw(Math.min(elapsed, length));
      if (!running) return;
      if (elapsed >= length) {
        stop(false);
        example.done?.();
      } else queue();
    }
    function settings() {
      stop(false);
      if (!root.hasAttribute('data-interactive')) {
        visited = false;
        length = example.reset('initial') || duration;
        draw(reduced() ? length : 0);
        if (reduced()) example.done?.();
      }
      queue();
    }
    const scene = {
      visit, play, settings,
      engage() { stop(true); },
      suspend() { last = null; },
      seek(to) {
        elapsed = Math.min(length,Math.max(0,to));
        last = null;
        paused = false;
        root.removeAttribute('data-paused');
        if (running) { draw(elapsed); queue(); }
      },
      toggle() {
        if (!running || reduced()) return false;
        paused = !paused;
        last = null;
        root.toggleAttribute('data-paused', paused);
        queue();
        return paused;
      },
      get paused() { return paused; },
      get running() { return running; }
    };
    scenes.push(scene);
    picture.addEventListener('click', event => {
      if (event.defaultPrevented || event.target.closest('button,a,input,select,label,form,details,[data-pill],[data-keep],[contenteditable]')) return;
      if (window.getSelection()?.toString()) return;
      play();
    });
    settings();
    return scene;
  }
  function beat(root, value) {
    if (root.dataset.beat !== String(value)) root.dataset.beat = String(value);
  }
  const privacy = document.querySelector('[data-scene="privacy"]');
  if (privacy) register(privacy, 2320, {
    reset() {},
    draw(t) { beat(privacy, t < 640 ? 1 : t < 1280 ? 2 : 3); }
  });

  window.ownflowPreview = {register, reduced, beat};
  addEventListener('scroll', queue, {passive:true});
  addEventListener('resize', queue);
  addEventListener('pageshow', queue);
  document.fonts.ready.then(queue);
  media.addEventListener('change', () => scenes.forEach(scene => scene.settings()));
  document.addEventListener('visibilitychange', () => {
    document.documentElement.toggleAttribute('data-away', document.hidden);
    scenes.forEach(scene => scene.suspend());
    queue();
  });
})();

window.ownflowPreview.liveLine=function liveLine(host) {
  const track=document.createElement('span');
  track.className='spoken-track';
  let previous='';
  function fit() {
    if (!track.isConnected) return;
    const over=Math.max(0,track.offsetWidth-host.clientWidth);
    host.toggleAttribute('data-overflow',over>0);
    track.style.transform='translateX('+(-over)+'px)';
  }
  function show(value) {
    if (track.parentNode!==host) {
      host.classList.add('spoken-window');
      host.replaceChildren(track);
      previous='';
      track.replaceChildren();
    }
    if (previous===value) return;
    if (!value.startsWith(previous)) {
      previous='';
      track.replaceChildren();
    }
    const words=value.slice(previous.length).match(/\s*\S+/gu)||[];
    for (const word of words) {
      const item=document.createElement('span');
      item.textContent=word;
      track.append(item);
    }
    previous=value;
    fit();
  }
  function clear() {
    host.classList.remove('spoken-window');
    host.removeAttribute('data-overflow');
    track.remove();
    previous='';
  }
  new ResizeObserver(fit).observe(host);
  document.fonts.ready.then(fit);
  return {show,clear};
};

(() => {
  'use strict';
  const {register,reduced,beat,liveLine}=window.ownflowPreview;
  const section=document.getElementById('call-examples');
  if (!section) return;
  const q=s=>section.querySelector(s);
  const words=q('.heard-line').textContent.split(' ');
  const heard=liveLine(q('.heard-line'));
  const wave=q('.listen-wave');
  const bars=Array.from({length:29},(_,i)=>{
    const el=document.createElement('i');
    const size=4+Math.round((.25+.75*Math.abs(Math.sin(i*1.72)))*Math.sin(i*Math.PI/28)*32);
    el.style.height=size+'px';
    wave.append(el);
    return el;
  });
  let nextStart=0;
  const lengths={listen:1240,people:900};
  for (const root of section.querySelectorAll('[data-proof]')) {
    const key=root.dataset.proof;
    let offset=0,previous='';
    register(root,lengths[key],{
      reset(reason) {
        const now=performance.now();
        offset=0;
        previous='';
        if (reason==='entry' && !reduced()) {
          offset=Math.max(0,nextStart-now);
          nextStart=now+offset+500;
        }
        return lengths[key]+offset;
      },
      draw(t) {
        const local=t-offset;
        const step=local<0?'pending':local<lengths[key]*.55?'start':'done';
        if (step!==previous) {
          beat(root,step);
          previous=step;
        }
        if (key==='listen') {
          const n=Math.max(0,Math.min(words.length,1+Math.floor((local-90)/310)));
          heard.show(words.slice(0,n).join(' '));
          if (local>=0) bars.forEach((bar,i)=>{
            const amplitude=Math.min(1,(lengths[key]-local)/220);
            const level=1-amplitude*(.55+.45*Math.cos(local*.017-i*1.64))*.77;
            bar.style.transform='scaleY('+level+')';
          });
        }
        if (key==='people') {
          root.querySelectorAll('.people-line span').forEach((el,i)=>{
            el.toggleAttribute('data-in',local>=200*i);
          });
        }
      }
    });
  }
})();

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

(() => {
  'use strict';
  const {register,reduced,beat,createPill,createPhone} = window.ownflowPreview;
  const first=document.getElementById('dictation');
  const later=document.getElementById('iphone');
  const small=matchMedia('(max-width:600px)');
  const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  const apps={
    chat:{
      title:'Mira Novak',
      context:'<div><strong>Mira <small>9:38</small></strong>Which photo should I use?</div>',
      tools:['attach','bold','mention','post'],
      spoken:'Use the first, no, the second one. Um, crop out the van.',
      filler:[2,3,7],
      text:'Use the second one. Crop out the van.',
      wrong:'man', right:'van'
    },
    email:{
      title:'Start time',
      tools:['bold','attach','post'],
      context:'<div class="mail-row"><span>To</span><b>Mira Novak</b></div><div class="mail-row"><span>Subject</span>Start time</div>',
      spoken:'Hi Mira, um, could we start ten minutes later? Thanks.',
      filler:[2],
      text:'Hi Mira,\nCould we start ten minutes later?\nThanks!',
      wrong:'letter', right:'later'
    },
    list:{
      title:'Reminders',
      context:'For the shoot',
      spoken:'The camera, um, two lenses and the tripod.',
      filler:[2],
      text:'Camera\nTwo lenses\nTripod',
      wrong:'fences', right:'lenses'
    },
    note:{
      title:'Notes',
      context:'Studio visit',
      spoken:'The studio opens at nine, sorry, ten. Deliveries go round the back.',
      filler:[4,5],
      text:'The studio opens at 10. Deliveries go round the back.',
      wrong:'bank', right:'back'
    },
    prompt:{
      title:'New chat',
      context:'How can I help?',
      tools:['attach','ask'],
      spoken:'Give me, um, three names for a bike shop. Two words each.',
      filler:[2],
      text:'Give me three names for a bike shop. Two words each.',
      wrong:'bake', right:'bike'
    }
  };
  const message={text:'I’m by the fountain in a green coat.',wrong:'goat',right:'coat'};
  const tabs=[...first.querySelectorAll('[data-kind]')];
  const app=first.querySelector('.type-app');
  const field=app.querySelector('.page-text');
  const quote=first.querySelector('.said-aloud');
  const announcement=first.querySelector('.sr[role=status]');
  const cue=document.createElement('span');
  const full=document.createElement('span');
  cue.className='spoken-cue';
  full.className='spoken-copy';
  quote.replaceChildren(full,cue);
  const macLine=window.ownflowPreview.liveLine(cue);
  let kind='', spoken=[], count=-1, crossed=false;

  const complete=new Set();
  const feedback=app.querySelector('.app-feedback');
  let feedbackTimer;
  function showFeedback(text) {
    clearTimeout(feedbackTimer);
    feedback.textContent=text;
    feedback.hidden=false;
    feedbackTimer=setTimeout(()=>{feedback.hidden=true;},2400);
  }
  function tool(name) {
    const button=document.createElement('button'); button.dataset.try='';
    const icons={attach:icon(kind==='email'?'ic-pin':'ic-plus'),bold:'Aa',mention:'@',post:icon('ic-send'),ask:icon('ic-up')};
    const labels={attach:'Attach a sample file',bold:'Bold',mention:'Mention Mira',post:'Send in this example',ask:'Show a sample reply'};
    button.type='button';
    button.dataset.tool=name;
    button.setAttribute('aria-label',labels[name]);
    if (name!=='post') button.setAttribute('aria-pressed','false');
    button.innerHTML=icons[name];
    return button;
  }
  function showNames() {
    const asked=app.querySelector('[data-tool=ask]')?.getAttribute('aria-pressed')==='true';
    const bakery=field.textContent.includes('bake');
    const suggestions=bakery?'Daily Bread · Warm Loaf · Flour Mill':'Urban Spokes · Free Wheel · Pedal Club';
    const context=app.querySelector('.example-context');
    context.textContent=asked?suggestions:apps.prompt.context;
    context.classList.toggle('sample-reply',asked);
    if (asked) announcement.textContent=suggestions;
  }
  app.addEventListener('click',event=>{
    const item=event.target.closest('button');
    if (!item) return;
    if (item.classList.contains('item-check')) {
      const index=item.dataset.index;
      if (complete.has(index)) complete.delete(index);
      else complete.add(index);
      item.setAttribute('aria-checked',String(complete.has(index)));
      return;
    }
    const key=item.dataset.tool;
    if (!key || small.matches) return;
    mac.scene.engage();
    if (mac.part==='marking') mac.stage('fixed');
    if (!field.textContent) mac.stage('done');
    const active=item.getAttribute('aria-pressed')!=='true';
    if (key!=='post') item.setAttribute('aria-pressed',String(active));
    if (key==='ask') showNames();
    if (key==='post') showFeedback('Sent to Mira in this example.');
    if (key==='attach') {
      const file={email:'Invite.ics',chat:'Photo.jpg',prompt:'Brief.txt'}[kind];
      showFeedback(active?file+' attached':file+' removed');
    }
    if (key==='bold') app.toggleAttribute('data-bold',active);
    if (key==='mention') app.toggleAttribute('data-mention',active);
  });

  function select(next) {
    kind=next;
    const sample=apps[kind];
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));
    app.dataset.app=kind;
    app.querySelector('.v-toolbar b').textContent=sample.title;
    const context=app.querySelector('.example-context');
    context.innerHTML=sample.context;
    if (kind==='chat' && !small.matches) context.prepend(document.querySelector('#meetings .participants img').cloneNode());
    complete.clear();
    app.removeAttribute('data-bold');
    app.removeAttribute('data-mention');
    feedback.hidden=true;
    context.classList.remove('sample-reply');
    const buttons=small.matches?[]:(sample.tools||[]).map(tool);
    app.querySelector('.mail-tools').replaceChildren(...(kind==='email'?buttons:[]));
    app.querySelector('.app-controls').replaceChildren(...(kind==='email'?[]:buttons));
    spoken=('“'+sample.spoken+'”').split(' ').map(word=>{
      const item=document.createElement('span');
      item.textContent=word;
      if (word.includes(sample.right)) item.className='said-right';
      return item;
    });
    macLine.clear();
    cue.hidden=true;
    full.hidden=false;
    full.replaceChildren(...spoken.flatMap((item,i)=>i?[' ',item]:[item]));
    count=-1;
    announcement.textContent='';
    return sample;
  }
  function voice(portion,clean=false) {
    const n=Math.ceil(Math.min(1,Math.max(0,portion))*spoken.length);
    if (n===count && crossed===clean) return;
    count=n;
    crossed=clean;
    const live=!small.matches && !clean && n>0;
    cue.hidden=!live;
    full.hidden=!small.matches && !clean;
    if (live) macLine.show(spoken.slice(0,n).map(item=>item.textContent).join(' '));
    else macLine.clear();
    spoken.forEach((s,i)=>{
      s.classList.toggle('filler',clean && apps[kind].filler.includes(i));
    });
  }

  function render(target, text, sample, mark='') {
    const list=target===field && kind==='list';
    const word=mark==='fixed'?sample.right:sample.wrong;
    function line(value) {
      if (!mark || !value.includes(word)) return [value];
      const at=value.indexOf(word);
      const highlight=document.createElement('mark');
      highlight.className='heard '+mark;
      highlight.textContent=word;
      return [value.slice(0,at),highlight,value.slice(at+word.length)];
    }
    if (list && text) {
      target.replaceChildren(...text.split('\n').map((value,i)=>{
        const item=document.createElement('span');
        const label=document.createElement('span');
        label.append(...line(value));
        const check=document.createElement('button'); check.dataset.try='';
        check.type='button';
        check.className='item-check';
        check.setAttribute('role','checkbox');
        check.setAttribute('aria-label',value);
        check.setAttribute('aria-checked',String(complete.has(String(i))));
        check.dataset.index=String(i);
        check.innerHTML=icon('ic-check');
        item.append(check,label);
        return item;
      }));
    } else target.replaceChildren(...line(text));
  }
  function deliver(sample,target,phase) {
    const fixed=phase==='fixed';
    const text=fixed?sample.text:sample.text.replace(sample.right,sample.wrong);
    render(target,text,sample,phase);
    const status=target===field?announcement:later.querySelector('[role=status]');
    status.textContent=fixed?`Fixed ${sample.wrong} to ${sample.right}. ${text}`:
      phase==='marking'?`Correcting ${sample.wrong}.`:`${text} Press Fix to correct ${sample.wrong}.`;
    if (target===field) {
      voice(1,true);
      if (kind==='prompt' && !small.matches) showNames();
    }
    return text;
  }

  const corner=first.querySelector('.mac-corner');
  const keys=corner.querySelector('[data-keys]');
  const seat=first.querySelector('[data-pill]');
  const pocket=later.querySelector('.mac-sample');
  const pill=createPill(seat,action);
  const mac={
    root:first, target:field, scene:null,
    sample:null, part:'', path:'', held:false, capture:null, timer:null,
    attach(root,scene) {
      this.root=root;
      this.scene=scene;
      if (root===first) {
        first.querySelector('.type-scene').insertBefore(corner,first.querySelector('figure'));
        first.querySelector('[data-app-host]').append(seat);
        this.target=field;
      } else {
        pocket.append(corner);
        pocket.querySelector('.words-demo').append(seat);
        this.target=pocket.querySelector('.page-text');
      }
    },
    reset(reason) {
      clearTimeout(this.timer);
      this.held=false;
      this.part='';
      keys.setAttribute('aria-pressed','false');
      this.auto=['entry','initial','picture'].includes(reason);
      this.path=this.auto?'auto':reason;
      const compact=this.root===later;
      if (!['fix','finish'].includes(reason)) {
        const requested=Object.hasOwn(apps,reason)?reason:this.auto?'email':kind||'email';
        this.sample=compact?message:select(requested);
        render(this.target,'',this.sample);
      }
      if (this.auto) return compact?5150:10750;
      return reason==='fix'?2010:reason==='finish'?350:2010;
    },
    stage(part) {
      if (this.part===part) return;
      this.part=part;
      const main=this.root===first;
      beat(this.root,({hold:'listening',talk:'listening',write:'writing',done:'clean',
        rest:this.target.textContent?'fixed':'rest',menu:'open'})[part]||part);
      keys.setAttribute('aria-pressed',String(part==='hold'));
      if (['done','marking','fixed'].includes(part)) {
        deliver(this.sample,this.target,part);
      } else if (['hold','talk','write'].includes(part)) {
        render(this.target,'',this.sample);
      }
      if (main && part==='write') voice(1,true);
      pill.set(part==='marking'?'fixing':part);
      if (part==='menu') pill.hint('dict');
    },
    draw(t) {
      const main=this.root===first;
      if (reduced()) {
        if (this.auto && !main) {
          this.stage('fixed');
          this.stage('menu');
        } else this.stage(this.path==='fix'?'fixed':'done');
        return;
      }
      if (this.path==='fix') {
        this.stage(t<690?'marking':t<2010?'fixed':'rest');
        return;
      }
      if (this.path==='finish') {
        this.stage(t<330?'write':'done');
        return;
      }
      if (this.path==='auto' && main && t>=5040) {
        this.path='example';
        this.sample=select('prompt');
        render(this.target,'',this.sample);
        this.part='';
      }
      const second=this.path==='example';
      const mic=this.path==='mic'||second;
      const offset=second?5970:this.auto?230:0;
      const time=t-offset;
      if (time<0) {
        this.stage(second?'menu':'rest');
        if (main) voice(0);
        return;
      }
      const stage=time<1590?(mic?'talk':'hold'):time<1930?'write':
        !this.auto||time<2900?'done':time<3560?'marking':time<4730?'fixed':'rest';
      this.stage(stage);
      if (main && time<1590) voice((time+40)/1490);
    },
    leave() {
      clearTimeout(this.timer);
      this.held=false;
      this.capture=null;
      pill.leave();
    },
    press() {
      if (this.held) return;
      this.scene.play('keys');
      this.held=true;
      this.down=performance.now();
      if (reduced()) return;
      this.timer=setTimeout(()=>{
        if (this.held && this.scene.running && !this.scene.paused) {
          this.scene.toggle();
          if (this.root===first) voice(1);
        }
      },1460);
    },
    release() {
      if (!this.held) return;
      this.held=false;
      clearTimeout(this.timer);
      if (!reduced() && performance.now()-this.down>240) this.scene.play('finish');
    }
  };

  function action(id) {
    const scene=mac.scene;
    if (id==='menu'||id==='rest') {
      scene.engage();
      mac.stage(id);
    } else if (id==='dict') scene.play('mic');
    else if (id==='rec') {
      scene.engage();
      mac.stage('rest');
      document.getElementById('meetings').scrollIntoView({block:'start',behavior:'instant'});
    } else if (id==='pause'||id==='go') {
      const paused=scene.toggle();
      pill.set(paused?'paused':'talk');
    } else if (id==='fin') scene.play('finish');
    else if (id==='fix') scene.play('fix');
  }

  keys.addEventListener('pointerdown',e=>{
    if (e.button!==0 || !e.isPrimary) return;
    mac.capture=e.pointerId;
    keys.setPointerCapture(e.pointerId);
    mac.press();
  });
  function lift(e) {
    if (e.pointerId!==mac.capture) return;
    mac.capture=null;
    mac.release();
  }
  for (const event of ['pointerup','lostpointercapture','pointercancel']) keys.addEventListener(event,lift);
  keys.addEventListener('click',e=>{ if (!e.detail) mac.scene.play('keys'); });
  keys.addEventListener('keydown',e=>{ if (e.key===' ') { e.preventDefault(); if (!e.repeat) mac.press(); } });
  keys.addEventListener('keyup',e=>{ if (e.key===' ') { e.preventDefault(); mac.release(); } });

  const phone=createPhone({
    first,later,field,announcement,select,voice,deliver,render,
    current:()=>kind, has:reason=>Object.hasOwn(apps,reason)
  });
  const primary={root:first}, other={root:later};
  function layout() {
    mac.leave();
    phone.leave();
    primary.demo=small.matches?phone:mac;
    other.demo=small.matches?mac:phone;
    for (const slot of [primary,other]) {
      slot.demo.attach(slot.root,slot.scene);
      slot.root.removeAttribute('data-interactive');
    }
    for (const slot of [primary,other]) {
      if (slot.scene) slot.scene.settings();
      else {
        slot.scene=register(slot.root,2950,{
          reset:reason=>slot.demo.reset(reason),
          draw:t=>slot.demo.draw(t),
          leave:()=>slot.demo.leave()
        });
        slot.demo.scene=slot.scene;
      }
    }
  }
  layout();
  small.addEventListener('change',layout);
  tabs.forEach(b=>b.addEventListener('click',()=>primary.scene.play(b.dataset.kind)));

  let holding=null;
  function inView(section) {
    const box=section.querySelector('[data-picture]').getBoundingClientRect();
    return Math.min(box.bottom,innerHeight)-Math.max(0,box.top)>.5*Math.min(innerHeight,box.height);
  }
  function release() { holding?.release(); holding=null; }
  addEventListener('keydown',e=>{
    if (e.repeat || e.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
    const edit=window.ownflowPreview.edit;
    if (e.altKey && e.metaKey && ['Meta','Alt'].includes(e.key) && !holding) {
      holding=!small.matches && edit && inView(edit.root)?edit:inView(mac.root)?mac:null;
      holding?.press();
    }
    if (edit && inView(edit.root) && (e.target===document.body || edit.root.contains(e.target))) {
      if (e.key==='Escape') edit.dismiss();
      if (e.key==='Enter' && e.target===document.body) edit.enter();
    }
  });
  addEventListener('keyup',e=>{ if (['Meta','Alt'].includes(e.key)) release(); });
  addEventListener('blur',release);
})();

(() => {
  'use strict';
  const root = document.querySelector('#rewrite');
  const q = selector => root.querySelector(selector);
  const panel = q('[data-picture]');
  const source = q('.text-source mark');
  const strip = q('.v-strip');
  const revision = q('.revision');
  const replace = q('.replace');
  const undo = q('.undo-edit');
  const before = q('.before');
  const reopen = q('.edit-again');
  const tones = [...strip.querySelectorAll('[data-tone]')];
  const original = source.textContent;
  const versions = {
    fix: original.replace('wont','won’t'),
    shorter: revision.textContent,
    formal: 'Dear Mira, would Thursday at 3 p.m. suit you for our cover review? The prints will be available after lunch.',
    friendly: 'Hey Mira! How about Thursday at 3 for the cover review? We can put both prints side by side and pick one together.'
  };
  let choice = 'shorter', used = false, comparing = false, phase = '';
  function render() {
    const result = versions[choice];
    source.textContent = used ? result : original;
    panel.toggleAttribute('data-used', used);
    replace.hidden = used;
    undo.hidden = !used;
    before.hidden = used;
    before.textContent = comparing ? 'New' : 'Before';
    for (const tone of tones) tone.ariaPressed = String(tone.dataset.tone === choice);
    const label = tones.find(tone => tone.dataset.tone === choice).textContent;
    q('.strip-title').textContent = used ? 'Replaced · Before' : comparing ? 'Original message' : label;
    revision.textContent = used || comparing ? original : result;
    q('[role=status]').textContent = used ? 'Replaced in this example. Undo is available.' : revision.textContent;
  }
  const scene = window.ownflowPreview.register(root, 3700, {
    reset() {
      choice = 'shorter';
      used = comparing = false;
      phase = '';
      strip.hidden = false;
      reopen.hidden = true;
      panel.removeAttribute('data-closed');
    },
    draw(t) {
      const next = t < 480 ? 'shorter' : t < 2050 ? 'result' : t < 2420 ? 'replace' : 'applied';
      if (phase === next) return;
      phase = next;
      strip.dataset.pressing = next;
      used = next === 'applied';
      render();
      if (next === 'shorter') revision.textContent = '';
    }
  });
  function update(apply, compare = false) {
    scene.engage();
    strip.removeAttribute('data-pressing');
    used = apply;
    comparing = compare;
    render();
  }
  for (const tone of tones) tone.onclick = () => {
    choice = tone.dataset.tone;
    update(false);
  };
  replace.onclick = () => { update(true); undo.focus({preventScroll:true}); };
  undo.onclick = () => { update(false); replace.focus({preventScroll:true}); };
  before.onclick = () => update(false,!comparing);
  q('.strip-x').onclick = () => {
    scene.engage();
    panel.setAttribute('data-closed','');
    strip.hidden = true;
    reopen.hidden = false;
    reopen.focus({preventScroll:true});
  };
  reopen.onclick = () => {
    panel.removeAttribute('data-closed');
    reopen.hidden = true;
    strip.hidden = false;
    update(false);
    tones[0].focus({preventScroll:true});
  };
})();

(() => {
  'use strict';
  const root = document.querySelector('#agents');
  const steps = [...root.querySelectorAll('.choices li')];
  const draft = root.querySelector('dialog');
  draft.append(root.querySelector('.destination').cloneNode(true));
  const scene = window.ownflowPreview.register(root, 2600, {
    reset() {},
    draw(t) {
      steps.forEach((step,i) => step.toggleAttribute('data-found', t >= 320 + i*560));
    }
  });
  root.querySelector('.approval button').onclick = () => {
    scene.engage();
    draft.showModal();
  };
})();

(() => {
  'use strict';
  const root=document.getElementById('price');
  const {register,beat}=window.ownflowPreview;
  for (const meter of root.querySelectorAll('[data-hours]')) {
    for (let h=0;h<20;h++) {
      const hour=document.createElement('i');
      hour.classList.toggle('on',h<Number(meter.dataset.hours));
      hour.style.setProperty('--tick',String(h));
      meter.append(hour);
    }
  }
  register(root,2840,{
    reset() {},
    draw(t) { beat(root,t<640?'free':t<1450?'pro':'max'); }
  });
})();

(() => {
  const root = document.querySelector('#ask');
  const prompt = root.querySelector('.request b');
  const answer = root.querySelector('.answer p');
  const source = root.querySelector('.answer small');
  const buttons = [...root.querySelectorAll('button')];
  const replies = [
    [prompt.textContent, answer.textContent, source.textContent],
    [buttons[0].textContent, 'Mira wants to invite 25 people. The hotel price covers 20.', source.textContent],
    [buttons[1].textContent, 'Is there a bigger room for the same price?', source.textContent],
    [buttons[2].textContent, 'Nobody yet. Leo offered to ask for a new price.', source.textContent]
  ];
  const variants = [prompt, answer, source].map((element, column) => {
    const stack = document.createElement('div');
    stack.className = 'reply-stack';
    element.replaceWith(stack);
    return replies.map((reply, index) => {
      const item = index ? element.cloneNode(false) : element;
      item.textContent = reply[column];
      if (column === 0) {
        const row = document.createElement('div');
        row.className = 'request-row';
        row.append(root.querySelector('.request > span').cloneNode(true), item);
        stack.append(row);
        row.setAttribute('aria-hidden', String(index !== 0));
        return row;
      }
      item.setAttribute('aria-hidden', String(index !== 0));
      stack.append(item);
      return item;
    });
  });
  root.querySelector('.request > span').remove();
  const {register, beat} = window.ownflowPreview;
  const question = root.querySelector('.conversation > p');
  const clock = root.querySelector('.venue time');
  const bars = [...root.querySelectorAll('.speaking i')];
  const words = question.textContent.split(' ').map(word => {
    const span = document.createElement('span');
    span.textContent = word;
    return span;
  });
  question.replaceChildren(...words.flatMap((word,i) => i ? [' ',word] : [word]));

  const duration = 4000;
  function draw(t) {
    beat(root, t < 1900 ? 'speaking' : t < 3000 ? 'typing' :
      t < 3200 ? 'sent' : t < duration ? 'working' : 'done');
    clock.textContent = '0:' + (42 + Math.floor(t / 1000));
    words.forEach((word,i) => word.style.opacity = t >= i * 205 ? '1' : '0');
    if (t < 1900) bars.forEach((bar,i) => {
      bar.style.transform = 'scaleY(' + (.62 + .38 * Math.sin(t / 85 + i * 2)) + ')';
    });
    const text = replies[0][0].slice(0, Math.max(0, Math.floor((t - 1900) / 55)));
    if (prompt.textContent !== text) prompt.textContent = text;
  }
  const scene = register(root, duration, {once:true, reset() {}, draw});

  buttons.forEach((button,i) => button.onclick = () => {
    scene.engage();
    draw(duration);
    const next = button.ariaPressed === 'true' ? 0 : i+1;
    buttons.forEach((item,j) => item.ariaPressed = String(j+1 === next));
    variants.forEach(items => items.forEach((item,j) => {
      item.setAttribute('aria-hidden', String(j !== next));
    }));
  });
  window.ownflowPreview.register(document.querySelector('#coding'), 3800, {
    reset() {}, draw() {}
  });
})();

(() => {
  const root = document.querySelector('#meetings');
  const people = root.querySelectorAll('.participants > div');
  const clock = root.querySelector('.document-title time');
  const track = root.querySelector('.dialogue > div');
  const lines = [...track.children].map(row => {
    const text = row.querySelector('span');
    return {text, words:text.textContent.split(' '), start:Number(row.querySelector('time').textContent.slice(2))};
  });
  const {register} = window.ownflowPreview;
  const spoken = document.createElement('mark');
  let last = '';
  register(root, 11500, {
    reset() {
      last = '';
    },
    draw(t) {
      const seconds = 12 + t / 1000;
      const index = seconds < 16 ? 3 : seconds < 20 ? 4 : 5;
      const line = lines[index];
      const count = Math.min(line.words.length, 1 + Math.floor((seconds-line.start)*line.words.length/4));
      const key = index + '-' + count;
      if (key !== last) {
        last = key;
        people[0].classList.toggle('talking', index === 4);
        people[2].classList.toggle('talking', index !== 4);
        lines.slice(3).forEach(({text,words},i) => {
          text.parentElement.style.visibility = i+3 > index ? 'hidden' : '';
          if (i+3 < index) text.textContent = words.join(' ');
          if (i+3 === index) {
            spoken.textContent = words[count-1];
            text.replaceChildren(words.slice(0,count-1).join(' ') + (count>1?' ':''), spoken);
          }
        });
      }
      const time = '0:' + Math.floor(seconds);
      if (clock.textContent !== time) clock.textContent = time;
      track.style.transform = 'translateY(' + (-Math.max(0,Math.min(1,(t-7600)/400))*100/6) + '%)';
    }
  });
})();
