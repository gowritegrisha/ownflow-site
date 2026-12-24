/* The Mac: the Rewrite card, the call cards and the pill (mac-lib.js, mac.css), each in its own shadow root */
const MAC=(()=>{const STILL=!moving,still=()=>STILL,el=h=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild},CSS='{{mac_css}}';let ROOT=null;
/*@mac-lib*/
const roots=[],pills=[],mine=host=>host.closest('.desk').classList.contains('mine');
const root=host=>{const r=host.shadowRoot||host.attachShadow({mode:'open'});r.innerHTML='<style>'+CSS+'</style><div class="st'+(STILL?' still':'')+'"></div>';roots.push(r);return r};
/* the pill. P.act hears its buttons, P.feed gives the sound: {lv, who, sec, bars}. At rest the pointer, a tap or the keyboard opens the menu;
   for 0.6 s after that its buttons don't answer. While a call runs, the bars open the card */
const pill=(host,act)=>{const r=root(host),at=r.querySelector('.st'),P={host,act,feed:()=>({lv:0,sec:0})};pills.push(P);let from=0,run=0,end=0;const w=P.w=new W(at,'mix',a=>{if(a==='open'&&w.ph==='rest')return open();if(performance.now()-from<600)return;if(w.ph==='menu')shut();P.act(a)});
const MOVES=/^(hold|talk|call|write|cwrite|confirm)$/,paint=()=>{end=performance.now()+900;if(run)return;run=1;const f=n=>{const s=P.feed();w.tick(s,n/1000);(MOVES.test(w.ph)||n<end)&&!STILL&&!(paused&&!mine(host))&&!document.hidden?requestAnimationFrame(f):run=0};STILL?f(performance.now()):requestAnimationFrame(f)};document.addEventListener('visibilitychange',()=>document.hidden||paint());
P.paint=paint;P.set=ph=>{if(w.ph!==ph){const key=!!r.activeElement;w.set(ph);w.n.classList.remove('soon');if(/^(call|cpaused|confirm|cwrite)$/.test(ph)&&P.card){const b=w.n.querySelector('.bars,.in>span');b.setAttribute('role','button');b.tabIndex=0;b.setAttribute('aria-label','Open the card');b.classList.add('opn');b.onclick=()=>P.act('open');b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();P.act('open')}}}if(key)r.querySelector('button')?.focus({preventScroll:true})}paint()};
const open=()=>{if(w.ph!=='rest')return;const key=!!r.activeElement;w.set('menu');from=performance.now();w.n.classList.add('soon');setTimeout(()=>w.n.classList.remove('soon'),600);if(key)w.n.querySelector('button').focus({preventScroll:true});paint()},shut=()=>{if(w.ph==='menu'){w.set('rest');paint()}};
host.addEventListener('pointerenter',e=>e.pointerType==='mouse'&&open());host.addEventListener('pointerleave',e=>e.pointerType==='mouse'&&shut());host.addEventListener('focusout',()=>setTimeout(()=>r.activeElement||host.matches(':hover')||shut()));host.addEventListener('keydown',e=>{if(e.key==='Escape'&&w.ph==='menu'){shut();w.n.querySelector('button').focus()}});document.addEventListener('pointerdown',e=>{if(!host.contains(e.target))shut()});
w.set('rest');paint();return P};
/* a card opens from the pill and takes its place; closed, it folds back into it */
class Dock{constructor(st,L,o){Object.assign(this,{o,L,at:st,sec:o.sec??0,p:st.pill});const p=this.p;p.card=true;p.act=a=>{if(a==='fin'&&this.fin){const f=this.fin;this.fin=null;return f()}({pause:o.onPause,go:o.onPause,fin:o.onFinish,open:o.onOpen})[a]?.call(o)}}
get isOpen(){return!!this.card}set(s){this.st=s;this.fin=null;this.p.set({rec:'call',paused:'cpaused',work:'cwrite',done:'cdone'}[s]);return this}
show(c){const key=!!this.p.host.shadowRoot.activeElement;if(this.card)this.card.remove();this.card=c;this.at.append(c);this.p.host.classList.add('in');if(!STILL&&this.L)c.animate([{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.3,.8,.3,1)'});if(key)requestAnimationFrame(()=>c.querySelector('button')?.focus({preventScroll:true}))}
hide(){const key=!!this.at.getRootNode().activeElement;this.card?.remove();this.card=null;this.p.host.classList.remove('in');this.p.paint();if(key)this.p.host.shadowRoot.querySelector('button,[tabindex]')?.focus({preventScroll:true})}
ask(t,f){const was=this.st;this.fin=f;this.p.set('confirm');this.L.after(3000,()=>{if(this.fin===f)this.set(was)})}}
/* iOS clicks a tap on plain card only if something inside the shadow root listens, so the card's box does. The box has
   no grey flash of its own; what is in it keeps the usual one */
const tappable=st=>{st.onclick=()=>{};st.insertAdjacentHTML('beforebegin','<style>.st{-webkit-tap-highlight-color:#0000}.st>*{-webkit-tap-highlight-color:initial}</style>');return st};
/* a scene with a card and a pill. make(st, L) draws one of the cards. S.key says the last press came from the keyboard.
   A finger that lands on a card may only be starting a scroll, so a touch counts once it clicks, here and in fix */
const stage=(host,P,first)=>{const r=root(host),st=tappable(r.querySelector('.st'));st.pill=P;let L=null;for(const x of[r,P.host.shadowRoot]){x.addEventListener('pointerdown',e=>e.pointerType!=='touch'&&first(),true);x.addEventListener('click',e=>{S.key=e.isTrusted&&!e.detail;e.isTrusted&&first()},true);x.addEventListener('keydown',e=>e.key!=='Tab'&&first(),true)}
st.insertAdjacentHTML('beforebegin','<style>.st{border-radius:20px}.st:empty{outline:0}</style>');
/* A key press that takes its button away would drop the focus, and WebKit then tabs from the top of the page. S.focus
   gives it to the card's place, which stays while cards are drawn in it, so Tab goes on into the card. It can't be the
   host outside the shadow root: WebKit skips the shadow tree of a host with tabindex="-1". A scene that is still
   scrolling into view can't take it yet, so it asks again for up to three seconds. S.keep holds it there while the
   finished notes replace the card, or mac-lib would send it to the pill */
const S={st,r,key:false,focus(label,end=performance.now()+3000){st.tabIndex=-1;st.setAttribute('role','group');st.setAttribute('aria-label',label);st.focus({preventScroll:true});if(r.activeElement!==st&&performance.now()<end)requestAnimationFrame(()=>S.focus(label,end))},keep(){if(r.activeElement===st){st.blur();queueMicrotask(()=>st.focus({preventScroll:true}))}},
clear(){L&&L.end();L=null;st.innerHTML='';P.host.classList.remove('in')},draw(make){S.clear();L=S.L=new Life();return S.api=make(st,L)},ring(q){st.dataset.ring=q||''},tap(q){const b=r.querySelector(q);if(!b)return;b.classList.add('tapme');L.after(260,()=>mine(host)||r.querySelector(q)?.click())}};return S};
/* Rewrite over the page's mail */
const fix=(host,o)=>{ROOT=root(host);const st=tappable(ROOT.querySelector('.st'));let L=null,taken=false,told=false,picked=false;
const clear=()=>{L&&L.end();L=null;st.innerHTML='';st.classList.remove('ring')};
const api={close(){leave('closed')},replace(t){leave('put',t)},said(k,t){if(taken&&t)o.say(k+': '+t.replace(/<br>/g,' '))}};
const leave=(how,t)=>{const key=!!ROOT.activeElement;clear();o.off(how,t,key)};
const show=begin=>{clear();L=new Life();rewrite(L,st,api,begin)};
/* a press on a button takes the card. One on plain card only stops the show: it is still the visitor's turn */
const touch=e=>{if(picked)return;picked=!!e.target.closest('button');taken=true;st.classList.toggle('ring',!picked);o.mine(picked)};ROOT.addEventListener('pointerdown',e=>e.pointerType!=='touch'&&touch(e),true);ROOT.addEventListener('keydown',e=>e.key!=='Tab'&&touch(e),true);ROOT.addEventListener('click',e=>e.isTrusted&&touch(e),true);
/* shown once, until somebody touches it: the card opens, Shorter is pressed, the result stays, the styles get the ring */
const demo=()=>{if(taken||told)return;if(STILL||o.paused()){show('done');st.classList.add('ring');o.turn();return}clear();const q=PH.matches?.6:1;o.demo(1.8+1.9*q);L=new Life();const l=L;l.after(800*q,()=>{rewrite(l,st,api);l.after(1100*q,()=>{const b=$('[data-k=Shorter]',st);if(taken||!b)return;b.classList.add('tapme');l.after(260,()=>{if(taken)return;$('[data-k=Shorter]',st).click();l.after(1500,()=>{if(!taken){told=true;st.classList.add('ring');o.turn()}})})})})};
return{demo,rest(){if(!taken&&!told)clear()},again(key){taken=picked=true;show();if(key)$('.z-chip',st).focus({preventScroll:true})}}};
/* Pause: the pills stop where they are and the rings stop pulsing, except in a scene somebody is using */
rests.push(p=>{roots.forEach(r=>r.querySelector('.st').classList.toggle('still',STILL||p&&!mine(r.host)));pills.forEach(P=>P.paint())});
return{pill,fix,stage,call,ended,after}})();
