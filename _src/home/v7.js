/* The home page's script. The build (build.py) puts the other files where the marks are */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],R=document.documentElement,moving=R.classList.contains('js');let paused=!moving,clock=9.7,last=0;
const ua=navigator.userAgent;
if(/iPhone|iPad|iPod|Android/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1))R.classList.add('handheld');
/* hero: bars run in from the right, the words of the recording leave on the left */
const rib=$('#rib'),hero=$('.hero'),PH=matchMedia('(max-width:600px)'),bars=$('#bars'),seen=new Set();let turn=8,left=5;
const fit=c=>{const d=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!==w*d||c.height!==h*d){c.width=w*d;c.height=h*d}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);return[x,w,h]};
/*@voice*/
/* the page can be tried: what needs the script shows */
R.classList.add('try');
/* close: the voice in squares */
function squares(t){const[x,w,h]=fit(bars),p=w<600?7:9;for(let a=0;a<w;a+=p){const u=a/w,e=Math.pow(Math.sin(u*Math.PI*5+.6),2)*.7+.3,v=Math.abs(Math.sin(a*.021+t*.9)*Math.sin(a*.0083-t*.5)),n=Math.round(e*v*h/p*.95);for(let k=0;k<n;k++){x.fillStyle=`rgba(246,207,147,${.8*(1-k/n)+.08})`;x.fillRect(a,h-(k+1)*p,p-2,p-2)}}}
/* a still page stands where the first sentence of the chosen language is out */
const draw=()=>{if(!moving)clock=H.per()+V.D[H.k].w.find(w=>/[.?!]$/.test(w[0]))[2]+.08;ribbon(clock);squares(turn)};document.fonts.ready.then(()=>{tw=null;draw()});addEventListener('resize',()=>{if(paused||PH.matches)draw()});
const io=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){seen.add(e.target);if(e.target===bars)left=5}else seen.delete(e.target)}));io.observe(hero);io.observe(bars);
/* a still page draws nothing here, but its voice still ends, and stops off screen */
requestAnimationFrame(function f(n){const d=Math.min(.05,(n-last)/1000);last=n;if(!seen.has(hero)&&H.run){V.stop(H);H.lost()}if(!moving){if(H.run)H.tick(d)}else if((!paused||H.run)&&seen.size){if(seen.has(hero)&&!PH.matches){H.tick(d);ribbon(clock)}if(seen.has(bars)&&!paused&&(!PH.matches||left>0)){turn+=PH.matches?d*Math.min(1,left):d;left-=d;squares(turn)}}requestAnimationFrame(f)});
/* Pause stops every motion. The phone and the two stories add here how each comes to rest on its last frame */
const rests=[];
$$('.hold').forEach(b=>b.onclick=()=>{if(H.run){V.stop(H);H.lost()}paused=!paused;R.classList.toggle('hold',paused);$$('button.hold').forEach(e=>{e.setAttribute('aria-label',paused?'Play the animation':'Pause the animation');e.querySelector('path').setAttribute('d',paused?PLAY:PAUSE)});rests.forEach(f=>f(paused))});
const PAUSE='[[d pause]]',PLAY='[[d play]]';
/*@phone*/
/* things that open once */
if(moving){const once=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){once.unobserve(e.target);e.target.classList.add('in')}}),{threshold:.25,rootMargin:'0px 0px 200px 0px'});$$('.seen').forEach(e=>once.observe(e))}
/* the phone. It shows itself once, silently, with a bar that says how long. The first touch hands it over */
{const box=$('#phone'),now=$('#pnow'),say=$('p',now),St=$$('.steps li'),own={lost(){}},tap=matchMedia('(hover:none)').matches?'Tap':'Click';let silent=0;
const TX={demo:'Showing you how',turn:'Your turn. '+tap+' Dictate on the phone.',rest:'Your turn. '+tap+' Dictate on the phone.',rec:'A sample voice talks. '+tap+' ✓ when it’s done.',paused:'Paused',done:'Now send it, or try Rewrite.',sent:'Sent. '+tap+' Dictate to go again.'};
box.innerHTML='<div></div>';box.setAttribute('role','group');box.setAttribute('aria-label','Try it: the Ownflow keyboard on an iPhone');
const time=()=>{const a=V.el();return silent&&(!a||a.paused)?(performance.now()-silent)/1000:a?a.currentTime:0};
const api=mountPhone(box.firstChild,{still:!moving,time,level:i=>V.lvl('phone_en',time()-(7-i)*.05)/9,step:n=>St.forEach((e,k)=>e.classList.toggle('on',k<n)),state(k){if(say.textContent!==TX[k])say.textContent=TX[k];now.dataset.k=k},
 play(){silent=0;const go=performance.now();V.play('phone_en',own).catch(()=>{});setTimeout(()=>{const a=V.el();if(a.paused||!a.currentTime)silent=go},1500)},stop(){silent=0;V.stop(own)},pause(b){const a=V.el();if(!a||a.dataset.k!=='phone_en')return;b?a.pause():a.currentTime&&a.paused&&a.play().catch(()=>{})}});
now.style.setProperty('--t',api.length+'s');if(moving){const see=new IntersectionObserver(([e])=>{if(e.intersectionRatio>=(PH.matches?.42:.55)&&now.dataset.k==='wait'){see.disconnect();paused?api.rest():api.demo()}},{threshold:[.42,.55]});now.dataset.k='wait';say.textContent=TX.demo;see.observe(box)}
new IntersectionObserver(([e])=>{if(!e.isIntersecting)api.halt()}).observe(box);
rests.push(p=>{api.still(p);p&&api.rest()})}
/* a phone has the story right under the first screen and the iPhone after it; wider windows have the iPhone after the agents */
const order=()=>$(PH.matches?'#jobs':'#agents').after($('#iphone'));PH.addEventListener('change',order);order();
/* the voice starts in the browser's first language, when it is one of the five, and on a phone in the first of the five
   anywhere in the browser's list; nothing plays */
{const l=(PH.matches?navigator.languages:[navigator.language]).map(x=>(x||'').slice(0,2).toLowerCase()).find(x=>V.N.includes(x));if(l&&l!=='en')V.set(l,'browser')}
/* the two stories, and the addresses of the scenes that stood here before: each leads to its part */
{/*@story-kit*/
/*@story*/
/*@stages*/
/*@hero-phone*/
const WIDE=matchMedia('(min-width:1001px)'),PART={meetings:[0,0],ready:[0,1],done:[0,2],dictation:[1,0],rewrite:[1,1],ask:[1,2]};
/* the address's anchor moves to where its part is drawn at this width, so the browser's own jump lands there */
const anchor=()=>{for(const id in PART){const n=PART[id][0];(WIDE.matches?$('#mac'+(n+1)):n===0?$('#story'):id==='dictation'?$('#iphone'):$('.also')).prepend($('#'+id))}};
const arrive=()=>{const p=PART[location.hash.slice(1)];if(!p)return;if(WIDE.matches)STAGES?.part(...p);else if(p[0]===0)STORY?.part(p[1])};
anchor();arrive();WIDE.addEventListener('change',anchor);addEventListener('hashchange',arrive);
}
