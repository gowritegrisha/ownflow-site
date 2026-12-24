/* The phone: the iPhone keyboard (phone-lib.js, phone.css) in its own shadow root, over a small message thread */
const mountPhone=(()=>{let ROOT=document,STILL=false;
/*@phone-lib*/
const K1="Ten minutes away. Start without me, I have the pricing draft and the key to the hall.",TT={{phone_times}},DEMO=4.6;
return(host,o)=>{STILL=o.still;ROOT=host.attachShadow({mode:'open'});ROOT.innerHTML='<style>{{phone_css}}</style><div class="ph m"><div class="scr'+(STILL?' still':'')+'" data-theme="dark" style="width:402px;height:874px;--sb:58px;--hi:24px"><div class="sb" aria-hidden="true"><b>9:41</b><i class="di"></i><span>'+SIG+'</span></div><div class="hi"></div></div></div>';
const scr=$('.scr',ROOT),ph=$('.ph',ROOT),L=new Life();const fit=()=>{ph.style.transform='scale('+host.clientWidth/424+')'};new ResizeObserver(fit).observe(host);fit();
const h=el('<section class="host"><div class="hh"><div class="av" aria-hidden="true">M</div>Maya</div><div class="bubs" role="log" aria-label="Messages with Maya"><div class="bub">Are you close?</div><div class="bub">We start at three.</div></div><div class="mi"><span class="pl" aria-hidden="true">'+ic(I.plus,20)+'</span><div class="f"><div class="e" data-ph="Message"></div></div><button type="button" class="snd" aria-label="Send" hidden>'+ic('<path d="M12 19V5.5M6 11l6-6 6 6"/>',20,2.6)+'</button></div></section>');scr.append(h);
const send=$('.snd',h),W=K1.split(' ');let mode='wait',pre=false,k,apple=null;
const ed=new Ed($('.e',h),{scroll:$('.mi .f',h),on:()=>show()}),show=()=>{if(k)send.hidden=!ed.text().trim()||!!k.T};
const step=n=>o.step(n),bubble=()=>{const t=ed.text().trim();if(!t)return;const b=el('<div class="bub me in"></div>');b.textContent=t;$('.bubs',h).append(b);while($$('.bubs .bub',h).length>4)$('.bubs .bub',h).remove();ed.clear();pre=false;k.idle();show();step(3);o.state(mode==='demo'?'demo':'sent')};
send.onclick=()=>{o.stop();bubble()};
const RWC={src:K1,out:{Improve:K1,Shorter:'Ten minutes away. Start without me. I have the draft and the key.',Formal:'I will arrive in ten minutes. Please start without me. I have the pricing draft and the key to the hall.',Friendly:'Nearly there, ten minutes! Start without me. I’ve got the pricing draft and the key to the hall.'}};
const go2=()=>{const real=mode==='you'&&!STILL||mode==='you',t0=performance.now(),now=()=>real?o.time():(performance.now()-t0)/1000,T=real?TT:W.map((_,i)=>.05+i*2.35/W.length);return{words:K1,lead:0,at:i=>i>=T.length?0:Math.max(0,(T[i]-now())*1000),lvl:i=>real?o.level(i):Math.abs(Math.sin(performance.now()/140+i*1.3))*.8}};
k=new Kbd(L,scr,ed,{rw:RWC,ontap(){if(mode==='demo')return;mode='you';if(pre){ed.clear();pre=false}o.play();Object.assign(k.o,go2())},
 on(s){show();if(s==='rec'){step(2);if(mode==='you')o.pause(false)}else if(s==='paused')o.pause(true);else if(s==='work')o.stop();else if(s==='off'){step(3)}o.state(mode==='demo'?'demo':s==='rec'?'rec':s==='paused'?'paused':'done');L.after(0,show)},
 done(t){if(t===null){o.stop();step(1);o.state('rest')}L.after(0,show)},onkey(){if(mode!=='you'){mode='you'}},onrewrite(){const t=ed.text().trim();if(!t){ed.put(K1,'t')}k.o.rw={src:ed.text(),out:ed.text().trim()===K1?RWC.out:{Improve:ed.text()}};k.rewrite()},onglobe(){k.n.hidden=true;apple=apple||new Kbd(L,scr,ed,{apple:1,onglobe(){apple.n.hidden=true;k.n.hidden=false}});apple.n.hidden=false}});
k.seen=true;const own=k.idle.bind(k);k.idle=u=>{own(u);show()};show();step(1);
const tapOn=q=>{const b=$(q,k.n);if(!b)return;b.classList.add('tapme');L.after(420,()=>b.classList.remove('tapme'));return b};
const demo=()=>{if(mode!=='wait'||STILL)return;mode='demo';pre=true;o.state('demo');const at=(s,f)=>L.after(s*1000,()=>mode==='demo'&&f());
 at(.35,()=>tapOn('.main'));at(.6,()=>{Object.assign(k.o,go2());k.start()});at(3.2,()=>tapOn('.ck'));at(3.45,()=>k.T&&k.T.finish());at(DEMO-.35,()=>{send.classList.add('tapme')});at(DEMO,()=>{send.classList.remove('tapme');mode='rest';bubble();step(1);o.state('turn')})};
/* Pause on the page: the show is not played out, the message it ends with is there at once */
const rest=()=>{if(mode!=='wait'&&mode!=='demo')return;const wasDemo=mode==='demo';mode='rest';if(wasDemo&&k.T)k.T.discard();send.classList.remove('tapme');ed.clear();ed.put(K1,'t');bubble();step(1);o.state('turn')};
/* the first real touch ends the demo; what is on the screen stays, and the person goes on from there */
const take=e=>{if(mode==='demo'){mode='you';k.T&&!e.target.closest('button')?k.T.discard():o.state(k.T?'rec':'turn')}};ph.onclick=()=>{};ROOT.addEventListener('pointerdown',e=>e.pointerType!=='touch'&&take(e),true);ROOT.addEventListener('click',take,true);ROOT.addEventListener('keydown',()=>{if(mode==='demo'){mode='you';o.state('turn')}},true);
if(STILL){ed.put(K1,'t');pre=true;show();o.state('turn')}
return{demo,rest,length:DEMO,halt(){if(k.T)k.T.discard()},still(b){scr.classList.toggle('still',STILL||b)}}}})();
