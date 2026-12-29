/* One sentence on one iPhone: the story on a phone or a tablet. The clock runs only while the phone is in view, and
   every state can be reached with seek(). */
const STORY=(()=>{const box=document.querySelector('.stg');if(!box)return;document.documentElement.classList.add('st');
const STORY_CSS='{{story_css}}';
const DOTS=ic('<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></g>'),
SIG='<svg width="19" height="13" viewBox="0 0 19 13" fill="currentColor"><rect y="8.500" width="3.400" height="4.500" rx="1"/><rect x="5.200" y="6" width="3.400" height="7" rx="1"/><rect x="10.400" y="3" width="3.400" height="10" rx="1"/><rect x="15.600" width="3.400" height="13" rx="1"/></svg><svg width="18" height="13" viewBox="0 0 18 13" fill="none" stroke="currentColor" stroke-width="2.200"><path d="M1 4.600a11.500 11.500 0 0 1 16 0M4 7.800a7.200 7.200 0 0 1 10 0"/><circle cx="9" cy="11" r="1" fill="currentColor" stroke-width="1"/></svg><svg width="28" height="14" viewBox="0 0 28 14"><rect x=".6" y=".6" width="24" height="12.800" rx="4" fill="none" stroke="currentColor" opacity=".5" stroke-width="1.100"/><rect x="2.300" y="2.300" width="18" height="9.400" rx="2.500" fill="currentColor"/></svg>',
job=(i,icon,body)=>`<div class="gs job j${i}">${G0}<div class="c"><div class="hd"><span class="ic" aria-hidden="true">${icon}</span><b>${cap(K[i])}</b><span class="sp" aria-hidden="true"><i class="ld"></i><i class="ck">${CHK(17)}</i></span></div>${body}</div></div>`;
const root=box.firstElementChild.attachShadow({mode:'open'});
root.innerHTML=`<style>${KIT_CSS}${STORY_CSS}</style><div class="all" data-p="0"><div class="sky"></div><div class="cam"><div class="ph">${[-16,-13,-10,-7,-4].map(z=>`<i style="transform:translateZ(${z}px)"></i>`).join('')}<u style="left:-3px;top:190px;height:62px"></u><u style="left:-3px;top:268px;height:62px"></u><u style="right:-3px;top:220px;height:98px"></u><div class="fr"><div class="scr"><div class="sb" aria-hidden="true"><b>9:41</b><i></i><span>${SIG}</span></div><div class="hi"></div><div class="dpg"><b>New message</b><p>To ${av(0,'M')} <span>Mira</span></p></div>
<section class="pg" aria-label="The meeting, being written down"><div class="nav"><span class="rd" aria-hidden="true">${ic('<path d="m5 9 7 7 7-7"/>')}</span><span>${ic('<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M3 9v6M21 9v6"/>',20)}With others</span><span class="rd" aria-hidden="true">${DOTS}</span></div><h1>Catch-up</h1><p class="mt">Everyone said yes</p>
<div class="was">${[[0,'M','Mira','When can the first five teams try the folders?'],[1,'L','Leo','Soon. I can take the technical part.']].map(x=>`<div>${av(x[0],x[1])}<span><b>${x[2]}</b>${x[3]}</span></div>`).join('')}</div>
<div class="foot"><div class="bar"><span class="rd" aria-hidden="true">${ic('<path d="M6 6l12 12M18 6 6 18"/>',24)}</span><span class="m">${ecl('#ff6b3d',28)}<span class="ck0">29:52</span><span class="lv" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><button type="button" class="go fin1" aria-label="Finish the meeting">${CHK(26)}</button></div></div></section>
<section class="pg nx" aria-label="The note"><div class="nav"><span class="rd" aria-hidden="true">${ic('<path d="m15 5-7 7 7 7"/>')}</span><span>Catch-up</span><span class="rd" aria-hidden="true">${DOTS}</span></div></section></div></div></div></div>
<div class="gs say">${G0}<div class="c">${SAID}</div></div>
${job(0,DOC(23),PLAN())}
${job(1,own('#1a73e8',23),HOUR())}
${job(2,own('#5e6ad2',23),TICKETS(17))}
<div class="gs nt" role="group" aria-label="A question from your assistant">${G0}<div class="c"><div class="nh" aria-live="polite"><span class="ai" aria-hidden="true">${ecl('',28)}</span><span><b><span>Biscuit</span><i>now</i></b><p></p></span><span class="avs" aria-hidden="true">${av(0,'M')}${av(1,'L')}</span></div><div class="bs"><button type="button">Share</button><button type="button">Look first</button></div></div></div>
<div class="gs tabs" role="group" aria-label="What is ready">${G0}<div class="c">${[DOC(22),own('#1a73e8',22),own('#5e6ad2',22)].map((x,i)=>`<button type="button" aria-label="${cap(K[i])}"><span class="ic">${x}</span></button>`).join('')}</div></div>
<div class="gs dsay">${G0}<div class="c"><small>Draft to Mira</small><p></p></div></div>
<span class="chip" aria-hidden="true"></span><div class="who" aria-hidden="true"><svg width="20" height="22" viewBox="0 0 20 22"><path d="M2 2l15.500 7.500-6.700 2.300L7.500 19z" fill="#17181c" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg><span>Biscuit</span></div><div class="tch"></div></div>`;
const $=q=>root.querySelector(q),$$=q=>[...root.querySelectorAll(q)],all=$('.all'),dsay=$('.dsay p'),ph=$('.ph'),pg=$$('.pg'),J=$$('.job'),kk=$$('.k'),say=$('.say'),nt=$('.nt'),chip=$('.chip'),who=$('.who'),tch=$('.tch'),slot=$('.slot'),L=[...document.querySelectorAll('.tell li')],B=[...document.querySelectorAll('.tell button')],LV=$$('.lv i');
const S=[0,4.7,14.1],END=15.4,
/* where the story stands when nothing may move: finished, and on a phone at "You talk", which the hero's link opens */
REST=()=>PH.matches?4.2:END;
let t=0,k=0,held=false,quick=false,seen=false,last=0,page=0,touched=false,G={},cur=-1,deck=false,order=[0,1,2];
const word=s=>nt.querySelector('p').textContent=s,ask=()=>{word(NQ);return $('.nh').offsetHeight};
const V=(n,v)=>all.style.setProperty(n,v);
/* where everything stands */
const size=()=>{const w=box.clientWidth,h=box.clientHeight,z=Math.min((h-22)/834,w*.8/396),sh=say.offsetHeight||120,y1=z*122,y0=Math.min(z*446,h-z*122-sh-6),jy=y1+sh+10;G={w,h,z,sh,y1,y0,jy};V('--z',z);V('--h',h+'px');V('--sy',z*204+'px');const nh=(nt.classList.contains('sm')?G.nh:ask()+84),ny=Math.max(z*66,50);G.dy=ny+nh+10;G.ny=ny;G.nh=nh;V('--jh',Math.min(h-Math.max(jy,G.dy)-12,272)+'px');V('--iy',z*22+'px');V('--ny',ny+'px');V('--nh',nh+'px');place()};
const place=()=>{const P=[[-13,5,1],[9,3,1],[0,0,1]][page];ph.style.transform=`scale(${G.z*P[2]}) rotateX(${P[1]}deg) rotateY(${P[0]}deg)`;say.style.transform=page===2?`translateY(${G.y1-8}px) scale(.94)`:page?`translateY(${G.y1}px)`:say.classList.contains('on')?`translateY(${G.y0}px)`:`translateY(${G.y0+30}px) scale(.8)`;if(page===2)say.classList.remove('on');V('--ty',G.y1+'px');
J.forEach((e,i)=>{const d=deck?order.indexOf(i):cur-i,on=d>=0&&d<3&&cur>=0;e.classList.toggle('on',on);e.classList.toggle('ov',d>0);e.style.zIndex=on?7-d:3;e.style.transform=on?`translateY(${deck?(nt.classList.contains('lo')?G.y1+62:nt.classList.contains('sm')?G.ny+86:G.dy):G.jy-d*9}px) scale(${1-d*.055})`:`translateY(${G.jy+46}px) scale(.9)`;})};
const go=n=>{page=n;all.dataset.p=n;pg.forEach((p,i)=>{const m=Math.min(n,1);p.classList.toggle('pv',i<m);p.classList.toggle('nx',i>m);p.inert=i!==m});nt.inert=n!==2;deck=n===2;place();L.forEach((l,i)=>{l.classList.toggle('on',i===n);i===n?B[i].setAttribute('aria-current','step'):B[i].removeAttribute('aria-current')})};
const rel=e=>{const a=e.getBoundingClientRect(),s=all.getBoundingClientRect();return{x:a.left-s.left,y:a.top-s.top,w:a.width,h:a.height}};
const tap=e=>{if(quick)return;const a=rel(e);tch.style.left=a.x+a.w/2+'px';tch.style.top=a.y+a.h/2+'px';tch.classList.remove('on');void tch.offsetWidth;tch.classList.add('on');e.classList.add('dn');setTimeout(()=>e.classList.remove('dn'),300)};
/* the assistant's hand, in stage coordinates */
const hand=(x,y,ms=460)=>{who.style.transitionDuration=ms+'ms,.25s';who.style.transform=`translate(${Math.min(x,G.w-104)}px,${y}px)`};
/* a point inside a card, from its corner, wherever the card is on its way */
const inJ=(i,e)=>{let x=0,y=0;for(let p=e;p&&p!==J[i];p=p.offsetParent){x+=p.offsetLeft;y+=p.offsetTop}return[16+x,G.jy+y]};
/* the words leave the sentence, stay the same words, and become the name of the job */
const send=i=>{if(quick)return;const s=kk[i].getClientRects(),o=all.getBoundingClientRect(),a=s[s.length-1],a0=s[0],[x,y]=inJ(i,J[i].querySelector('.hd b')),c=chip;c.textContent=cap(K[i]);const y1=y+J[i].querySelector('.hd b').offsetHeight/2-16,x0=Math.min(a0.left-o.left-4,G.w-c.offsetWidth-18),y0=a0.top-o.top-2;
hand(x0+c.offsetWidth-18,y0+18,300);c.animate([{transform:`translate(${x0}px,${y0}px)`,opacity:0},{offset:.12,transform:`translate(${x0}px,${y0-3}px) scale(1.06)`,opacity:1},{offset:.34,transform:`translate(${x0}px,${y0-3}px) scale(1.06)`,opacity:1,easing:'cubic-bezier(.4,0,.1,1)'},{offset:.86,transform:`translate(${x-10}px,${y1}px)`,backgroundColor:'#f6cf93',color:'#17181c',opacity:1},{transform:`translate(${x-10}px,${y1}px)`,backgroundColor:'#f6cf9300',color:'#fff',boxShadow:'0 0 0 #0000',opacity:1}],{duration:1150});setTimeout(()=>page===1&&hand(x-10+c.offsetWidth-18,y1+18,560),390)};
const at2=(i,e,fx=.5,fy=.5,ms)=>{const[x,y]=inJ(i,e);hand(x+e.offsetWidth*fx,y+e.offsetHeight*fy,ms)};

const E=[],at=(s,f)=>E.push([s,f]);
/* one: the sentence */
at(.5,()=>{say.classList.add('on');place()});$$('.say .w').forEach((e,i)=>at(.7+i*.17,()=>e.classList.add('h')));K.forEach((_,i)=>at(3.45+i*.2,()=>kk[i].classList.add('lit')));
at(4.45,()=>tap($('.fin1')));at(S[1],()=>go(1));
/* two: job after job, each one from its own words */
const D=2.85,A=i=>5.45+i*D;at(5.2,()=>who.classList.add('on'));
K.forEach((_,i)=>{const a=A(i),c=J[i];at(a,()=>{kk[i].classList.add('act');send(i)});at(a+.4,()=>{cur=i;place()});at(a+1.08,()=>c.classList.add('got'));at(a+D-.35,()=>{c.classList.add('dne');kk[i].classList.remove('act','lit');kk[i].classList.add('ok')})});
const h3=$('.doc h3'),dp=$('.doc p'),br=$$('.br'),ty=(e,s,a,d)=>[...s].forEach((_,n)=>at(a+n*d,()=>e.textContent=s.slice(0,n+1)));
ty(h3,'Shared folders',A(0)+.95,.028);ty(dp,'For the first five teams',A(0)+1.32,.014);br.forEach((e,i)=>{at(A(0)+1.45+i*.33,()=>at2(0,e,.94,.4,300));at(A(0)+1.5+i*.33,()=>e.classList.add('h'))});
const bz=$$('.gr i');bz.forEach((e,i)=>at(A(1)+.75+i*.06,()=>e.classList.add('h')));at(A(1)+1.12,()=>{slot.classList.add('h');at2(1,slot,.7,.3,300)});at(A(1)+1.75,()=>{slot.style.setProperty('--s',1);at2(1,slot,.7,1.3,420)});at(A(1)+2.12,()=>slot.classList.add('fit'));
const tk=$$('.tks>div');tk.forEach((e,i)=>{at(A(2)+1+i*.3,()=>{e.classList.add('h');at2(2,e,.62,.4,260)})});
/* three: the question */
at(13.85,()=>who.classList.remove('on'));at(S[2],()=>{go(2);word(NQ);nt.classList.add('on')});at(END,()=>all.classList.add('ring'));
E.sort((a,b)=>a[0]-b[0]);
const reset=()=>{cur=-1;order=[2,1,0];[say,...$$('.w'),...kk,...J,...br,...bz,...tk,slot,who].forEach(e=>e.classList.remove('on','h','lit','act','ok','got','dne','fit'));slot.style.setProperty('--s',0);h3.textContent=dp.textContent='';nt.classList.remove('on','sm','lo');$('.tabs').classList.remove('on');$('.tabs').inert=true;nt.querySelector('b i').textContent='now';all.classList.remove('ring');chip.getAnimations().forEach(a=>a.cancel());go(0);k=0};
/* the visitor's answer */
const[yes,look]=$$('.bs button');yes.onclick=()=>{take();nt.classList.remove('lo');nt.classList.add('sm');tabs.classList.remove('on');tabs.inert=true;word('Shared with Mira and Leo');nt.querySelector('b i').textContent='';place()};
look.onclick=()=>{take();nt.classList.add('lo');tabs.classList.add('on');tabs.inert=false;show(0)};
const tabs=$('.tabs'),tb=$$('.tabs button'),show=i=>{order=[i,...[0,1,2].filter(x=>x!==i)];tb.forEach((e,n)=>e.setAttribute('aria-pressed',n===i));place()};tb.forEach((e,i)=>e.onclick=()=>show(i));

const bars=()=>B.forEach((l,i)=>l.querySelector('u').style.transform=`scaleX(${Math.max(0,Math.min(1,(t-S[i])/((S[i+1]||END)-S[i])))})`);
/* jump without movement */
const seek=x=>{quick=true;all.classList.add('still');reset();t=x;while(k<E.length&&E[k][0]<=t)E[k++][1]();bars();void all.offsetWidth;requestAnimationFrame(()=>requestAnimationFrame(()=>all.classList.toggle('still',calm()||paused)));quick=false};
const take=()=>{touched=true;t=END;k=E.length;all.classList.remove('ring');bars()};
$('.fin1').onclick=()=>{if(page)return;if(calm()||paused)return seek(13.8);seek(4.4);t=4.44};
/* a part, from its bar, its title's address or a link of the pages before this one */
const part=i=>{touched=false;seek(calm()||paused?[4.2,13.8,END][i]:S[i]+(i?.01:0))};
B.forEach((l,i)=>l.onclick=()=>part(i));
/* the draft a phone's hero leaves here: what was just said, unsent. The story waits behind it */
const draft=(text,lang)=>{part(0);held=true;dsay.textContent=text;dsay.lang=lang;all.classList.add('draft')},
endDraft=()=>{held=false;all.classList.remove('draft');part(0)};
new IntersectionObserver(l=>{const r=l[l.length-1];if(r.intersectionRatio>=.6)seen=true;else if(!r.isIntersecting)seen=false},{threshold:[0,.6]}).observe(box);
const lap=n=>{const d=Math.min(.05,(n-last)/1000);last=n;if(seen&&!document.hidden&&!calm()&&!paused&&!touched&&!held&&t<END){t+=d;while(k<E.length&&E[k][0]<=t)E[k++][1]();bars();if(!page){const on=t>.8&&t<3.4;LV.forEach((e,i)=>e.style.height=(on?7+19*Math.abs(Math.sin(n/130+i*1.7)):6)+'px');$('.ck0').textContent='29:'+Math.floor(52+t)}}requestAnimationFrame(lap)};
new ResizeObserver(()=>{if(box.clientWidth){all.classList.add('still');size();requestAnimationFrame(()=>requestAnimationFrame(()=>all.classList.toggle('still',calm()||paused)))}}).observe(box);size();seek(calm()?REST():0);RM.addEventListener('change',()=>seek(calm()?REST():0));PH.addEventListener('change',()=>calm()&&seek(REST()));document.fonts?.ready.then(()=>box.clientWidth&&size());requestAnimationFrame(lap);
/* Pause: the story comes to rest on its last picture, unless somebody is using it */
rests.push(p=>{if(p&&!touched)seek(END);all.classList.toggle('still',p||calm())});
window.__story={seek,END,draft,get t(){return t}};
return{part,draft,endDraft};
})();
