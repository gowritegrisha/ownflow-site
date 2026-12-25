/* The home page's script. The build (build.py) puts the other files where the marks are */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],R=document.documentElement,moving=R.classList.contains('js');let paused=!moving,clock=9.7,last=0;
/* hero: bars run in from the right, the words of the recording leave on the left */
const rib=$('#rib'),hero=$('.hero'),PH=matchMedia('(max-width:600px)'),bars=$('#bars'),seen=new Set();let turn=8,left=5;
const fit=c=>{const d=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!==w*d||c.height!==h*d){c.width=w*d;c.height=h*d}const x=c.getContext('2d');x.setTransform(d,0,0,d,0,0);x.clearRect(0,0,w,h);return[x,w,h]};
/*@voice*/
/* one line under every scene: Showing you how, with a bar, then Your turn, then what the press did */
const CUE={};$$('.cue').forEach(c=>{const p=$('p',c),u=$('u',c),say=(k,html,s)=>{c.dataset.k=k;if(k==='demo'){c.style.setProperty('--t',s+'s');u.style.animation='none';void u.offsetWidth;u.style.animation='';html='Showing you how'}if(p.innerHTML!==html)p.innerHTML=html};say.is=k=>c.dataset.k===k;CUE[c.dataset.cue]=say});const TAP=matchMedia('(hover:none)').matches?'Tap':'Click',YT='<b>Your turn.</b> ';
/* close: the voice in squares */
function squares(t){const[x,w,h]=fit(bars),p=w<600?7:9;for(let a=0;a<w;a+=p){const u=a/w,e=Math.pow(Math.sin(u*Math.PI*5+.6),2)*.7+.3,v=Math.abs(Math.sin(a*.021+t*.9)*Math.sin(a*.0083-t*.5)),n=Math.round(e*v*h/p*.95);for(let k=0;k<n;k++){x.fillStyle=`rgba(246,207,147,${.8*(1-k/n)+.08})`;x.fillRect(a,h-(k+1)*p,p-2,p-2)}}}
/* a still page stands where the first sentence of the chosen language is out */
const draw=()=>{if(!moving&&!(H.run&&PH.matches))clock=H.per()+V.D[H.k].w.find(w=>/[.?!]$/.test(w[0]))[2]+.08;ribbon(clock);squares(turn)};document.fonts.ready.then(()=>{tw=null;draw()});addEventListener('resize',()=>{if(paused||PH.matches)draw()});
const io=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){seen.add(e.target);if(e.target===bars)left=5}else seen.delete(e.target)}));io.observe(hero);io.observe(bars);
/* a still page draws nothing here, but its voice still ends, and stops off screen */
requestAnimationFrame(function f(n){const d=Math.min(.05,(n-last)/1000);last=n;if(!seen.has(hero)&&H.run){V.stop(H);H.lost()}if(!moving){if(H.run){H.tick(d);PH.matches&&ribbon(clock)}}else if((!paused||H.run)&&seen.size){if(seen.has(hero)&&(H.run||!PH.matches||clock<H.lim+1.2)){H.tick(d);ribbon(clock)}if(seen.has(bars)&&!paused&&(!PH.matches||left>0)){turn+=PH.matches?d*Math.min(1,left):d;left-=d;squares(turn)}}requestAnimationFrame(f)});
/* Pause stops every motion. The phone and the scenes add here how each comes to rest on its last frame */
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
/* the jobs: the scroll position picks the scene, so nobody has to find a tab.
   Where the scenes stand one below the other (reduced motion, ?still=1, a short window), each job's anchor moves into
   its scene, so the browser's own jump lands there, from a click and with the address alike. A script that scrolled on
   load lost that race: the browser's smooth jump to the old anchor came after it */
const short=matchMedia('(max-width:600px),(max-height:519.98px),(min-width:601px) and (max-height:574.98px),(min-width:601px) and (max-width:1000.98px) and (max-height:699.98px)'),AT=$$('.jobs .at'),D=$$('.desk'),CU=$$('.cue'),LI=$$('.list li'),place=()=>{const m=PH.matches?2:!moving||short.matches?1:0,end=$('#live');if(m===mode)return;mode=m;D.forEach((d,n)=>m>1?LI[n].append(d):end.before(d));AT.forEach((a,n)=>m>1?LI[n].prepend(a):m?D[n].prepend(a):$('.jobs').insertBefore(a,$('.stick')));CU.forEach((c,n)=>m?D[n].after(c):end.before(c));(m>1?hero:$('#agents')).after($('#iphone'));$('.more').href=m>1?'#iphone':'#jobs'};let mode=0;PH.addEventListener('change',()=>moving||place());
/* what the pill in a scene opens: the same place the job's link goes, without counting as a click on that link */
const toScene=n=>AT[n].scrollIntoView();
place();
if(moving){const J=$('.jobs');let now=-1;
 const go=()=>{const r=J.getBoundingClientRect(),n=Math.max(0,Math.min(D.length-1,Math.floor(-r.top/(r.height-innerHeight)*D.length)));if(n!==now){now=n;LI.forEach((e,k)=>{const a=$('a',e);e.classList.toggle('on',k===n);k===n?a.setAttribute('aria-current','true'):a.removeAttribute('aria-current')})}if(!short.matches)D.forEach((e,k)=>e.classList.toggle('on',k===n));$$('.cue').forEach((e,k)=>e.classList.toggle('on',k===n))};
 /* one below the other, a scene is on while it is in view, so none of them is left empty */
 const view=new IntersectionObserver(l=>{if(short.matches)l.forEach(e=>{const r=e.intersectionRatio;PH.matches?r>=.6?e.target.classList.add('on'):r||e.target.classList.remove('on'):e.target.classList.toggle('on',r>=.35)})},{threshold:[0,.35,.6]});
 const lay=()=>{place();D.forEach(d=>{view.unobserve(d);view.observe(d)});now=-1;go()};
 /* on the query's own change, not on resize: WebKit runs resize before it has updated the query */
 [short,PH].forEach(q=>q.addEventListener('change',lay));
 addEventListener('scroll',go,{passive:true});addEventListener('resize',go);D.forEach(d=>view.observe(d));go()}
/*@mac*/
/*@scene1*/
/*@scenes*/
