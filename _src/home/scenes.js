/* scenes 2 to 5. Until the first touch a scene plays as before; the first touch puts it in the person's hands */
{const own=(j,f)=>{const d=$('[data-job='+j+']');return[d,()=>{if(!d.classList.contains('mine')){d.classList.add('mine');f&&f()}}]},live=$('#live'),still=!moving,later=(f,t)=>setTimeout(f,still?0:t),fresh=e=>{e.classList.remove('fresh');void e.offsetWidth;e.classList.add('fresh')};let toDone;
/* 2 Fix it. The Rewrite card (mac.js) over the page's mail */
{const[d,mine]=own('rewrite'),tx=$('.sel',d),again=$('#fxa'),LONG=tx.textContent;
const say=t=>live.textContent=t;
const card=MAC.fix($('#fix'),{mine,say,paused:()=>paused,off(how,t,key){d.classList.add('bare');if(how==='put'){tx.innerHTML=t;tx.classList.remove('sel');fresh(tx);say('Replaced')}else say('Rewrite is closed. Your text has not changed');again.textContent=how==='put'?'Try another style':'Open Rewrite again';again.hidden=false;if(key)again.focus({preventScroll:true})}});
again.onclick=e=>{again.hidden=true;d.classList.remove('bare');tx.textContent=LONG;tx.classList.add('sel');say('Your text is back');card.again(e.detail===0)};
MAC.pill($('#fixpill'),a=>toScene(a==='dict'?0:2));
rests.push(p=>p&&d.classList.contains('on')&&card.demo());
if(still)card.demo();else{let on=false;const see=()=>{const n=d.classList.contains('on');if(n!==on){on=n;n?card.demo():card.rest()}};new MutationObserver(see).observe(d,{attributes:true,attributeFilter:['class']});see()}}
/* 3 Catch it. One recording of the call. The transcript, the pill and the ring around the speaker follow it */
const seen5=(d,f)=>{let on=false;const see=()=>{const n=d.classList.contains('on');if(n!==on){on=n;f(n)}};new MutationObserver(see).observe(d,{attributes:true,attributeFilter:['class']});see()},shown=d=>!document.hidden&&(still?(r=>r.top<innerHeight&&r.bottom>0)(d.getBoundingClientRect()):d.classList.contains('on')),step=(t,s='')=>`<div><span class="m">${t}${s&&`<small>${s}</small>`}</span></div>`,NX='<div class="lab">Next steps so far</div><div class="z-li">';
{const[d,own3]=own('meetings'),C={{call}},LEN=C.len,tiles=$$('.tile',d),hear=$('#hear'),WHO=[['them','Mira'],['me','You'],['them','Mira'],['me','You'],['them','Leo']],end=n=>C.w[n].at(-1).t+.35,me={lost(){if(!on||demo)return;au=null;S.api.flip()}};let au=null,on=false,demo=false,t=0,silent=false,wait=0,was=0,key='',toPause=false;
const mine=()=>{own3();hear.classList.remove('ringed');if(demo){demo=false;silent=true}},now=()=>Math.floor(t/.05),lv=n=>on&&t<LEN?C.lv[n]||0:0,talker=()=>on?C.who.findIndex(([a,b])=>t>=a-.05&&t<b+.12):-1;
const P=MAC.pill($('#callpill'),a=>a==='rec'?play():toScene(0)),S=MAC.stage($('#callcard'),P,mine);
const feed=()=>({lv:lv(now())/9,who:C.who[Math.max(0,talker())][2]===2?'y':'m',sec:866+t,bars:n=>lv(now()-(8-n))/9});P.feed=feed;
const lines=()=>C.w.map((w,n)=>n).filter(n=>t>=C.w[n][0].t).slice(-3).map(n=>[...WHO[n],'',C.w[n].map(x=>`<i data-t="${x.t}">${x.w.replace("'",'’')}</i>`).join(' ')]),next=()=>t<end(1)?'':NX+step('You draft the plan',t<end(3)?'':'by Friday')+(t<end(4)?'':step('Leo checks the old links'))+'</div>';
const sync=()=>{const A=S.api,c=A&&A.c;if(!c||!A.live)return;A.p.sec=866+t;if(t>=C.w[0][0].t&&!$('.z-say',c)&&$('.z-m',c)&&c.dataset.go!=='1'){c.dataset.go=1;A.live()}
 const n=C.w.filter(w=>t>=w[0].t).length,k=n+next().length+'';const box=$('.z-say',c);if(k!==key||box&&box.dataset.k!==k){key=k;if(box){const a=c.offsetHeight,x=document.createElement('div');x.innerHTML=A.says(lines());box.innerHTML=x.firstChild.innerHTML;box.dataset.k=k;const nx=$('.nx',c),h=next();if(nx.innerHTML!==h)nx.innerHTML=h;const b=c.offsetHeight;if(a!==b&&!still)c.animate([{height:a+'px'},{height:b+'px'}],{duration:240,easing:'cubic-bezier(.3,.8,.3,1)'})}}
 $$('.z-say i',c).forEach(e=>e.classList.toggle('w0',+e.dataset.t>t));const tm=$('[data-t].tt,time[data-t]',c);if(tm)tm.textContent='14:'+String(26+Math.floor(t)).padStart(2,'0');
 const w=talker(),who=w<0?-1:C.who[w][2];tiles.forEach((e,i)=>e.classList.toggle('sp',i===who));const m=tiles[who];if(m)$$('.mt i',m).forEach((e,n)=>{e.style.animation='none';e.style.transform='none';e.style.height=3+lv(now()-n)*1.1+'px'});
 /* Pause is drawn with the first words: after a key press on Hear the call the focus goes on to it, once */
 if(toPause&&$('[data-p]',c)){toPause=false;if(S.r.activeElement===S.st)$('[data-p]',c).focus({preventScroll:true})}};
const sound=()=>{silent=false;V.play('call',me).then(()=>{au=V.el();if(!on)return V.stop(me);if(t>.1)au.currentTime=t;silent=false}).catch(()=>{if(on)silent=true});setTimeout(()=>{if(on&&!au)silent=true},1500)};
const hush=()=>{if(au){const a=au;au=null;t=Math.max(t,a.currentTime||0)}on=false;V.stop(me)};
const flip=p=>{if(p){demo?on=false:hush();S.ring('')}else{on=true;t<LEN?demo||sound():0}},stop=()=>{demo?on=false:hush();S.ring('');tiles.forEach(e=>e.classList.remove('sp'));S.draw((st,L)=>MAC.ended(L,st,{said(){S.keep();if(d.classList.contains('mine'))live.textContent='Notes ready. Five teams go first, view only. You draft the plan by Friday.'}},still?'ready':'work'));$('span',hear).textContent='Hear it again';hear.hidden=false;if(S.key)S.focus('Call notes')};
const begin=()=>{key='';S.draw((st,L)=>MAC.call(L,st,null,t>0?'live':'first',{sec:866+t,lines,next,flip,stop,said(){}}));sync()};
const play=()=>{clearTimeout(wait);own3();hear.classList.remove('ringed');if(on)hush();demo=false;t=0;on=true;hear.hidden=true;begin();sound();toPause=S.key;if(toPause)S.focus('Call')};hear.onclick=e=>{S.key=!e.detail;play()};
const show=()=>{if(d.classList.contains('mine'))return;clearTimeout(wait);S.clear();t=0;on=false;if(still||paused){t=LEN;begin();return}P.set('soon');wait=setTimeout(()=>{if(d.classList.contains('mine'))return;demo=on=true;begin()},1500)},rest=()=>{if(d.classList.contains('mine'))return;clearTimeout(wait);demo=on=false;S.clear()};
requestAnimationFrame(function f(n){const dt=Math.min(.1,(n-was)/1000);was=n;if(on){if(!shown(d)){demo?rest():S.api.flip()}else{if(t<LEN){t=demo?t+dt*1.5:silent?t+dt:au?Math.max(t,au.ended?LEN:au.currentTime):t;if(t>=LEN){t=LEN;if(demo)setTimeout(()=>demo&&S.tap('[data-s]'),1300);else{au=null;V.stop(me);S.ring('stop')}}}sync()}}requestAnimationFrame(f)});
if(still)show();else seen5(d,n=>n?show():rest());
rests.push(p=>p&&d.classList.contains('on')&&show())}
/* 4 Ask it. The same card during the call, with its three questions */
{const[d,own4]=own('ask'),mine=()=>{own4();S.ring('')};let sec=912,run=true,was=0,wait=0;const P=MAC.pill($('#askpill'),()=>{}),S=MAC.stage($('#askcard'),P,mine),T=()=>performance.now()/1000,hum=()=>run?Math.max(.05,Math.abs(Math.sin(T()*2.1))*(.35+.65*Math.abs(Math.sin(T()*7.3)))):0;P.feed=()=>({lv:hum(),who:'m',sec});
const all=[['them','Mira','','Can you have it by Friday?'],['me','You','','Yes, Friday works.'],['them','Leo','','And I’ll check that the old links still work.']],nx=NX+step('You draft the plan','by Friday')+step('Leo checks the old links')+'</div>';
const size=()=>{const c=S.api&&S.api.c;if(!c||!c.isConnected||!$('.z-say',c))return;c.getAnimations().forEach(x=>x.finish());c.classList.remove('fixed');c.style.minHeight='';c.style.minHeight=c.offsetHeight+'px';c.classList.add('fixed')};
const begin=()=>{run=true;S.draw((st,L)=>MAC.call(L,st,null,'live',{sec,focus:1,lines:()=>all,next:()=>nx,flip(p){run=!p},stop(){toScene(4);setTimeout(begin,700);if(S.key)toDone()},said(a){if(d.classList.contains('mine'))live.textContent=a}}));size()};
const show=()=>{if(d.classList.contains('mine'))return;clearTimeout(wait);S.clear();if(still||paused){begin();S.ring('chips');return}P.set('call');wait=setTimeout(()=>{if(d.classList.contains('mine'))return;begin();const L=S.L;L.after(1700,()=>S.tap('[data-q]'));L.after(4300,()=>d.classList.contains('mine')||S.ring('chips'))},900)},rest=()=>{if(d.classList.contains('mine'))return;clearTimeout(wait);S.clear()};
addEventListener('resize',size);requestAnimationFrame(function f(n){const dt=Math.min(.1,(n-was)/1000);was=n;if(run&&!still&&(!paused||d.classList.contains('mine'))&&shown(d)&&S.api){sec+=dt;S.api.p.sec=sec;const e=$('time[data-t]',S.api.c),x=Math.floor(sec/60)+':'+String(Math.floor(sec)%60).padStart(2,'0');if(e&&e.textContent!==x)e.textContent=x}requestAnimationFrame(f)});
if(still)show();else seen5(d,n=>n?show():rest());
rests.push(p=>p&&d.classList.contains('on')&&show())}
/* 5 Done. The card after the call, with a calendar and Linear connected */
{const[d,own5]=own('done'),mine=()=>{own5();S.ring('')};let wait=0;const P=MAC.pill($('#donepill'),()=>{}),S=MAC.stage($('#donecard'),P,mine),begin=()=>S.draw((st,L)=>MAC.after(L,st,null,{conn:1,said(x){if(d.classList.contains('mine'))live.textContent=x}}));
toDone=()=>S.focus('Next steps');
const show=()=>{if(d.classList.contains('mine'))return;clearTimeout(wait);S.clear();if(still||paused){begin();S.ring('make');return}wait=setTimeout(()=>{if(d.classList.contains('mine'))return;begin();const L=S.L;L.after(3000,()=>S.tap('[data-a="1"]'));L.after(3700,()=>d.classList.contains('mine')||S.ring('make'))},600)},rest=()=>{if(d.classList.contains('mine'))return;clearTimeout(wait);S.clear()};
if(still)show();else seen5(d,n=>n?show():rest());
rests.push(p=>p&&d.classList.contains('on')&&show())}}
