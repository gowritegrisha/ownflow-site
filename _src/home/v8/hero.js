// Keep the supplied word timings and both hero canvases.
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
const V=(()=>{const D={{voices}},N=['en','es','fr','de','ru'];for(const k in D){const s=D[k].w.split('|');let t=0;for(D[k].w=[];s[0];){const[c,a,b]=s.splice(0,3),u=c[0]==='~';D[k].w.push([u?c.slice(1):c,(t+=+a)/100,(t+=+b)/100,u])}}let lang='en';const subs=[];
const lvl=(k,t)=>{const a=D[k].lv,n=Math.floor(t/.05);return t<0?0:+a[n]||0};
return {D,N,lvl,get lang(){return lang},
 on:f=>subs.push(f),set(l,from){lang=l;$$('.lng').forEach(g=>{$$('[data-l]',g).forEach(o=>{const y=o.dataset.l===l;o.setAttribute('aria-selected',y);if(y){const b=$('.lb',g),t=$('b',b),f=$('.fl',b);if(f)f.dataset.f=$('.fl',o).dataset.f;t.textContent=o.textContent.trim();t.lang=l;b.setAttribute('aria-label','Language of the voice: '+t.textContent)}})});subs.forEach(f=>f(l,from))}}})();
$$('.lng').forEach(g=>{const b=$('.lb',g),m=$('.lm',g),O=$$('[data-l]',m);
const shut=k=>{if(m.hidden)return;m.hidden=true;b.setAttribute('aria-expanded',false);if(k)b.focus({preventScroll:true})},open=()=>{m.hidden=false;b.setAttribute('aria-expanded',true);(O.find(o=>o.dataset.l===V.lang)||O[0]).focus({preventScroll:true})},take=o=>{shut(true);V.set(o.dataset.l,'press')};
b.onclick=()=>m.hidden?open():shut(true);b.onkeydown=e=>{if((e.key==='ArrowDown'||e.key==='ArrowUp')&&m.hidden){e.preventDefault();open()}};
O.forEach((o,n)=>{o.onclick=()=>take(o);o.onkeydown=e=>{const to={ArrowDown:n+1,ArrowUp:n-1,Home:0,End:O.length-1}[e.key];if(to!==undefined){e.preventDefault();O[(to+O.length)%O.length].focus()}else if(e.key==='Enter'||e.key===' '){e.preventDefault();take(o)}else if(e.key==='Escape'){e.preventDefault();shut(true)}else if(e.key==='Tab')shut()}});
document.addEventListener('pointerdown',e=>{if(!g.contains(e.target))shut()});addEventListener('scroll',()=>shut(m.contains(document.activeElement)),{passive:true})});
// Lay out the text once. Each word and its sound occupy the very same interval.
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
    // Preserve pair spacing while bending the baseline one character at a time.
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
      // The outside edges of the two end bars coincide with the ink edges.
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
    // A horizontal tangent at the pill keeps even tiny glyphs level at handoff.
    return centerY + (x<left ? -1 : 1)*amplitude*(.5-.5*Math.cos(Math.min(1,u)*4.65));
  }
  return {key:H.k,width,height,font,size,words,sound,left,right,mobile,baseline,length:pen,
    speed:mobile ? Math.max(36,Math.min(60,(left-8)/2.6)) : Math.min(109,Math.max(64,(left-16)/4.15))};
}
function opening(b) {
  const firstSentence = b.words.find(w=>/[.?!]$/.test(w.text));
  const room = b.left - Math.min(20, b.left*.075);
  // A fixed still should leave the entire sentence, greeting or first word visible.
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
    // Font loading, a changed viewport and orientation must not restart speech.
    const ratio = belt.length/old.length;
    position *= ratio;

  }
}
// Match ink and silence to the media clock, including after a seek or a stalled frame.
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
  // Clip at the pill, rather than fading or snapping whole letters into view.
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
  // The meter samples the sound at the same position, including the spaces.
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
// Let both canvases sleep while the reader is in the story.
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
