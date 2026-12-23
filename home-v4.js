const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],R=document.documentElement,moving=R.classList.contains('js');let paused=!moving,clock=8.4,last=0;
/* hero: bars run in from the right, sentences leave on the left, in reading order */
const rib=$('#rib'),bars=$('#bars'),seen=new Set(),SAY='Hi Mira, the plan is ready.     Can we move the review to Thursday?     Tell Leo the numbers look good.     I’ll be ten minutes late.     ';
const fit=c=>{const d=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!==w*d||c.height!==h*d){c.width=w*d;c.height=h*d}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);return[x,w,h]};
const voice=u=>{const a=Math.abs(Math.sin(u*.021)*Math.sin(u*.0083+1)),b=.55+.45*Math.sin(u*.13)*Math.sin(u*.37);return Math.pow(a,.7)*b};
let glyphs,gw,gs;
function ribbon(t){const[x,w,h]=fit(rib),pill=$('.hero .pill').getBoundingClientRect(),box=rib.getBoundingClientRect(),cx=pill.left-box.left+pill.width/2,cy=pill.top-box.top+pill.height/2,half=pill.width/2,small=w<600,sz=small?22:Math.min(40,w/38),A=small?22:h*.062,Y=q=>cy+Math.sin((q-cx)/w*5.2)*A*Math.min(1,Math.abs(q-cx)/(w*.3)),s=t*(small?70:105);
 x.font=`600 ${sz}px Onest`;x.textBaseline='middle';if(gs!==sz){gs=sz;glyphs=[...SAY].map((c,n)=>[c,x.measureText(SAY.slice(0,n)).width]);gw=x.measureText(SAY).width}
 x.fillStyle='#fff';x.shadowColor='#1c1436b3';x.shadowBlur=16;for(let k=Math.floor((s-w)/gw);k<=Math.floor(s/gw);k++)for(const[c,p]of glyphs){const d=s-(p+k*gw),X=cx-half+18-d;if(d<0||X<-40||c===' ')continue;const m=(Y(X+3)-Y(X-3))/6;x.save();x.globalAlpha=Math.min(1,(X+30)/140)*Math.min(1,d/30);x.translate(X,Y(X));x.rotate(Math.atan(m));x.fillText(c,0,0);x.restore()}
 x.shadowBlur=0;const step=small?8:11,off=s%step;for(let X=cx+half-6-off;X<w+step;X+=step){if(X<cx)continue;const u=Math.round((X+s)/step)*step,H=8+voice(u)*(small?84:h*.17),f=(X-cx)/(w-cx);x.globalAlpha=Math.min(1,(w-X)/160+.15);x.fillStyle=f<.45?'#fff':'#ffe2b8';x.beginPath();x.roundRect?x.roundRect(X,Y(X)-H/2,small?4:5,H,3):x.rect(X,Y(X)-H/2,small?4:5,H);x.fill()}x.globalAlpha=1}
/* close: the voice in squares */
function squares(t){const[x,w,h]=fit(bars),p=w<600?7:9;for(let a=0;a<w;a+=p){const u=a/w,e=Math.pow(Math.sin(u*Math.PI*5+.6),2)*.7+.3,v=Math.abs(Math.sin(a*.021+t*.9)*Math.sin(a*.0083-t*.5)),n=Math.round(e*v*h/p*.95);for(let k=0;k<n;k++){x.fillStyle=`rgba(246,207,147,${.8*(1-k/n)+.08})`;x.fillRect(a,h-(k+1)*p,p-2,p-2)}}}
const draw=()=>{ribbon(clock);squares(clock);$('#clk').textContent='0:'+String(Math.floor(clock)%60).padStart(2,'0')};document.fonts.ready.then(()=>{gs=0;draw()});addEventListener('resize',()=>{if(paused)draw()});
const io=new IntersectionObserver(l=>l.forEach(e=>e.isIntersecting?seen.add(e.target):seen.delete(e.target)));io.observe(rib);io.observe(bars);
if(moving)requestAnimationFrame(function f(n){const d=Math.min(.05,(n-last)/1000);last=n;if(!paused&&seen.size){clock+=d;if(seen.has(rib)){ribbon(clock);$('#clk').textContent='0:'+String(Math.floor(clock)%60).padStart(2,'0')}if(seen.has(bars))squares(clock)}requestAnimationFrame(f)});
let rest=()=>{};
$$('.hold').forEach(b=>b.onclick=()=>{paused=!paused;R.classList.toggle('hold',paused);$$('button.hold').forEach(e=>{e.setAttribute('aria-label',paused?'Play the animation':'Pause the animation');e.querySelector('path').setAttribute('d',paused?PLAY:PAUSE)});if(paused)rest()});
const PAUSE='M9 6v12M15 6v12',PLAY='M8 5l11 7-11 7z';
/* things that open once, and the phone: five real keyboard screens in a row */
const F=$$('.phone img'),S=$$('.steps li');let timers=[];const shot=k=>{F.forEach((e,n)=>e.classList.toggle('on',n===k));S.forEach((e,n)=>e.classList.toggle('on',n===[0,1,1,1,2][k]))};
if(moving){shot(0);const run=()=>{timers.forEach(clearTimeout);shot(0);timers=[1500,2300,3300,4600].map((t,n)=>setTimeout(()=>shot(n+1),t))};rest=()=>{timers.forEach(clearTimeout);shot(F.length-1)};$$('#again').forEach(b=>b.onclick=run);const once=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){once.unobserve(e.target);e.target.classList.add('in');if(e.target.id==='phone')paused?rest():run()}}),{threshold:.25,rootMargin:'0px 0px 200px 0px'});$$('.seen').forEach(e=>once.observe(e))}
/* the jobs: the scroll position picks the scene, so nobody has to find a tab */
if(moving){const J=$('.jobs'),L=$$('.list li'),D=$$('.desk'),P=$$('.screen .st');let now=-1;const go=()=>{const r=J.getBoundingClientRect(),n=Math.max(0,Math.min(D.length-1,Math.floor(-r.top/(r.height-innerHeight)*D.length)));if(n!==now){now=n;[L,D,P].forEach(a=>a.forEach((e,k)=>e.classList.toggle('on',k===n)));L.forEach((e,k)=>k===n?e.firstChild.setAttribute('aria-current','true'):e.firstChild.removeAttribute('aria-current'))}};
 addEventListener('scroll',go,{passive:true});addEventListener('resize',go);go();}
/* where the scenes stand one below the other (reduced motion, ?still=1, a short window), each job's anchor moves into
   its scene, so the browser's own jump lands there, from a click and with the address alike. A script that scrolled on
   load lost that race: the browser's smooth jump to the old anchor came after it */
const short=matchMedia('(max-height:519.98px),(min-width:601px) and (max-height:574.98px),(min-width:601px) and (max-width:1000.98px) and (max-height:699.98px)'),AT=$$('.jobs .at'),place=()=>{const stacked=!moving||short.matches;AT.forEach((a,n)=>{const d=$$('.desk')[n];if(stacked!==(a.parentNode===d))stacked?d.prepend(a):$('.jobs').insertBefore(a,$('.stick'))})};
place();
// on the query's own change, not on resize: WebKit runs resize before it has updated the query
short.addEventListener?short.addEventListener('change',place):short.addListener(place);
