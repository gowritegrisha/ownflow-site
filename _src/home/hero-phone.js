/* A phone's hero: one line through the pill. The words of the sample leave its left end and the sound still to come goes
   in at its right. One clock, T, drives both: by itself in silence, and from the recording while that plays */
{const flow=$('.flow'),wave=$('#wave'),pill=$('.hero .pill'),meter=$$('.hero .pill .mt i'),play=$('#hb'),story=$('.story'),line=$('.tell li span'),see=$('#see'),fail=$('#fail'),
LINE=line.textContent,IDLE=rib.getAttribute('aria-label'),EN=['Play','Pause','Resume',see.textContent,fail.textContent],WORDS={es:['Reproducir','Pausa','Seguir','Ver la demo','Audio no disponible. ']},
data=()=>V.D[V.lang+'_hero'],period=()=>data().len+.08,sentence=()=>data().w.map(w=>w[0]).join(' '),mod=(a,b)=>((a%b)+b)%b,clamp=k=>Math.max(0,Math.min(1,k)),level=t=>V.lvl(V.lang+'_hero',mod(t,period())),
/* just after the second word, so that a readable fragment already stands left of the pill */
head=()=>period()+data().w[1][2]+.14;
let T=0,player=null,held=false,seen=true,fly=null,failed=false,watch=0,beatT=0,geo=null,shown='',drawn=NaN,glides=0,prev=performance.now(),width=innerWidth;
/* what another voice on the page calls when it takes the one sound object */
const owner={lost(){disarm();release()}};

/* the button, the wave's own name and the two lines under it, in the voice's words */
const words=()=>WORDS[V.lang]||EN,tongue=()=>WORDS[V.lang]?V.lang:'en';
function button(){if(!PH.matches)return;const on=!!player&&!player.paused,w=words();play.toggleAttribute('data-on',on);$('path',play).setAttribute('d',on?'[[d pause_fill]]':PLAY);play.setAttribute('aria-label',w[on?1:player?2:0]);play.lang=tongue();
wave.setAttribute('aria-label',held?'Move the words again':'Pause the moving words');wave.setAttribute('aria-pressed',held);wave.disabled=calm()}
function extras(){const w=words();see.textContent=w[3];fail.textContent=w[4];see.lang=fail.lang=tongue();see.hidden=!(calm()||failed);fail.hidden=!failed}
/* on a phone the canvas holds the sentence, and says so to a screen reader */
function named(){rib.setAttribute('aria-label',PH.matches?sentence():IDLE);PH.matches?rib.lang=V.lang:rib.removeAttribute('lang')}

function measure(x,w,h){const o=rib.getBoundingClientRect(),q=pill.getBoundingClientRect(),sz=w<350?20:21,l=q.left-o.left,r=q.right-o.left,t=q.top-o.top,b=q.bottom-o.top,R=(b-t)/2,g=[],pt=[[0,0]];let s='';
x.font=`600 ${sz}px Onest`;for(const[word,a,z]of data().w){const p=x.measureText(s).width;for(let c=0;c<word.length;c++)g.push([word[c],x.measureText(s+word.slice(0,c)).width,x.measureText(word[c]).width]);s+=word;pt.push([a,p],[Math.max(z,a+.08),x.measureText(s).width]);g.push([' ',x.measureText(s).width,x.measureText(' ').width]);s+=' '}
const W=x.measureText(s).width+sz*1.2,last=pt[pt.length-1],P=period(),out=new Path2D();pt.push([Math.max(last[0],P-.1),last[1]],[P,W]);
/* everything outside the pill's outline, so that nothing is painted under it */
out.rect(0,0,w,h);out.moveTo(l+R,t);out.arc(r-R,t+R,R,-Math.PI/2,0);out.arc(r-R,b-R,R,0,Math.PI/2);out.arc(l+R,b-R,R,Math.PI/2,Math.PI);out.arc(l+R,t+R,R,Math.PI,Math.PI*1.5);out.closePath();
return{key:w+'x'+h,g,pt,W,P,sz,l,r,out,cx:(l+r)/2,cy:h/2,amp:w<350?13:15}}
function draw(){const[x,w,h]=fit(rib);if(!w)return;const L=geo&&geo.key===w+'x'+h?geo:geo=measure(x,w,h),{l,r,cx,cy,amp,g,W}=L,
/* the desktop's gentle bend, level where the line passes through the pill */
Y=q=>cy+amp*Math.sin((q-cx)/w*5.2)*Math.min(1,Math.abs(q-cx)/(w*.3));drawn=T;x.save();x.clip(L.out,'evenodd');x.font=`600 ${L.sz}px Onest`;x.textBaseline='middle';
/* the pill's left end is where the word being said comes out */
let o=0;for(let k=-4;k<=4;k++)o+=emerged(L,Math.max(0,T+k*.028));o/=9;const rows=[];x.fillStyle='#fff';x.shadowColor='#1c143699';x.shadowBlur=10;
for(let c=Math.floor(o/W);c>=0&&l-(o-(c+1)*W)>-30;c--){let row='';for(const[ch,p,cw]of g){const d=o-(c*W+p),X=l+4-d;if(d<=0||X<-20)continue;const a=clamp((X+2)/14);if(a>.5&&X+cw/2<l)row+=ch;if(ch===' ')continue;x.save();x.globalAlpha=a;x.translate(X,Y(X+cw/2));x.rotate(Math.atan((Y(X+cw/2+4)-Y(X+cw/2-4))/8));x.fillText(ch,0,0);x.restore()}rows.unshift(row)}
/* a bar goes into the pill's right end at the moment its sound is heard */
x.shadowBlur=0;x.fillStyle='#ffe2b8';const dt=6/72;for(let n=Math.floor(T/dt)-2;;n++){const u=n*dt,X=r-4+(u-T)*72;if(X>w)break;if(X<r-12)continue;const tall=4+Math.pow(Math.max(level(u),level(u+dt/2))/9,1.25)*28;x.globalAlpha=clamp((w-X)/24);x.fillRect(X,Y(X+1.7)-tall/2,3.4,tall)}
x.restore();shown=rows.join(' ').replace(/\s+/g,' ').trim();meter.forEach((e,n)=>e.style.height=4+level(T-(11-n)*.05)*2.5+'px')}

/* the sound. Every try has its own audio element, one that has never played: WebKit can cut a replayed one short */
function release(){const p=player;player=null;clearInterval(watch);if(p){const a=p.a;a.onended=a.onerror=a.onpause=a.onloadedmetadata=null;a.pause();V.stop(owner)}button()}
function broke(p){if(player!==p)return;release();failed=true;extras()}
/* five seconds with no progress of the recording itself is a refusal. It ends this try for good */
function listen(p){clearInterval(watch);let at=p.a.currentTime,since=performance.now();watch=setInterval(()=>{if(player!==p||p.paused)return;const now=performance.now(),t=p.a.currentTime;if(t>at+.01){at=t;since=now}else if(now-since>=5000)broke(p)},250);const r=p.a.play();r&&r.catch(()=>{if(player===p&&!p.paused)broke(p)})}
/* Play goes on from the word on screen: the line's time is the place in the recording */
function start(){disarm();draftOff(false);failed=false;extras();const len=data().len,quiet=calm();let tau=quiet?0:mod(T,period());const base=quiet?T:T-tau;tau=Math.min(tau,len-.02);
V.mute(false);const a=V.take(V.lang+'_hero',owner),p=player={a,base,from:tau,paused:false,armed:!quiet,y0:scrollY};button();
/* the only cue for the move: this recording ran out by itself */
a.onended=()=>{if(player!==p)return;if(a.currentTime<len-.52){broke(p);return}const go=p.armed&&!calm()&&!document.hidden;if(!calm())T=Math.max(T,p.base+a.duration);release();if(go)glide()};
a.onerror=()=>broke(p);
a.onpause=()=>{if(player===p&&!p.paused&&!a.ended&&!a.error){disarm();pause()}};
a.onloadedmetadata=()=>{if(player===p&&a.currentTime<p.from-.1)a.currentTime=p.from};
try{a.currentTime=tau}catch{}listen(p)}
function pause(){const p=player;if(!p||p.paused)return;p.paused=true;clearInterval(watch);p.a.pause();if(!calm()&&p.a.currentTime>=p.from)T=Math.max(T,p.base+p.a.currentTime);button()}
function resume(){const p=player;p.paused=false;p.from=p.a.currentTime;p.armed=!calm();p.y0=scrollY;button();listen(p)}

/* the draft: the same words, unsent, on the story's phone. Then the earlier call in the same place */
function draftOn(){clearTimeout(beatT);STORY.draft(sentence(),V.lang);story.classList.remove('earlier-on');story.classList.add('draft');line.textContent='Your words become a draft.'}
function draftOff(named){if(!story.classList.contains('draft'))return;clearTimeout(beatT);story.classList.remove('draft');line.textContent=LINE;STORY.endDraft();if(named)story.classList.add('earlier-on')}
const beat=()=>{clearTimeout(beatT);beatT=setTimeout(()=>draftOff(true),2200)};
/* the one move. disarm forgets it, also half way, and nothing ever scrolls back */
function disarm(){if(player)player.armed=false;if(fly){cancelAnimationFrame(fly.raf);fly=null;land();draftOff(false)}}
/* html.glide is on for the flight and two frames more: no scroll anchoring and no smooth scrolling meanwhile */
const land=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!fly)R.classList.remove('glide')}));
/* rounded up: WebKit drops the fraction of a scroll, and a line of the first screen would stay above the story */
function glide(){const from=scrollY,to=Math.min(R.scrollHeight-innerHeight,Math.ceil(story.getBoundingClientRect().top+from));draftOn();if(Math.abs(to-from)<2){beat();return}
glides++;R.classList.add('glide');const f=fly={last:from,t0:null},step=ts=>{if(fly!==f)return;if(Math.abs(scrollY-f.last)>2){disarm();return}if(f.t0===null)f.t0=ts;const q=Math.min(1,(ts-f.t0)/600);
scrollTo({top:from+(to-from)*(q<.5?4*q*q*q:1-(2-2*q)**3/2),behavior:'instant'});f.last=scrollY;if(q<1)f.raf=requestAnimationFrame(step);else{fly=null;land();beat()}};f.raf=requestAnimationFrame(step)}

play.addEventListener('click',()=>{if(!PH.matches)return;if(!player)start();else if(player.paused)resume();else{disarm();pause()}});
play.addEventListener('keydown',e=>{if(e.repeat)e.preventDefault()});
/* a tap on the line holds the silent words, and lets them go again */
wave.addEventListener('click',()=>{if(player||calm())return;held=!held;button()});
see.addEventListener('click',e=>{e.preventDefault();disarm();release();draftOff(false);STORY.part(0);story.scrollIntoView({block:'start',behavior:'instant'})});
/* anything the visitor does after the press cancels the move. The press itself is safe: its own pointer, touch and key
   events all come before the click that arms it */
for(const n of['pointerdown','touchstart','touchmove','wheel','keydown','click','contextmenu'])addEventListener(n,disarm,{capture:true,passive:true});
addEventListener('scroll',()=>{if(player&&Math.abs(scrollY-player.y0)>1)player.armed=false;if(fly&&Math.abs(scrollY-fly.last)>2)disarm()},{passive:true});
for(const n of['blur','hashchange'])addEventListener(n,disarm);
const away=()=>{disarm();pause()};
document.addEventListener('visibilitychange',()=>{if(document.hidden)away()});addEventListener('pagehide',away);
/* a tap on the story ends the reading beat early */
for(const n of['pointerdown','keydown'])story.addEventListener(n,()=>{if(!fly)draftOff(true)},{capture:true,passive:true});
/* off the screen the line stands still, and a voice does not go on there */
new IntersectionObserver(l=>{seen=l[l.length-1].isIntersecting;if(!seen&&PH.matches&&player)away()}).observe(wave);

const reset=()=>{held=false;failed=false;T=head();geo=null;named();button();extras();if(PH.matches)draw()};
/* a change of language stops the sound and starts the silent line of the new one */
V.on(()=>{disarm();release();draftOff(false);reset()});
onCalm(()=>{disarm();draftOff(false);if(calm()){held=false;T=head()}button();extras();if(PH.matches)draw()});
/* turned or resized across 600 px: each width has its own player */
PH.addEventListener('change',()=>{disarm();draftOff(false);if(PH.matches){if(H.run){V.stop(H);H.run=null}reset()}else{release();for(const a of['aria-label','data-on','lang'])play.removeAttribute(a);named();H.show()}});
addEventListener('resize',()=>{if(innerWidth!==width){width=innerWidth;disarm();geo=null;if(PH.matches)draw()}});
const redraw=()=>{geo=null;if(PH.matches)draw()};
if(document.fonts){document.fonts.ready.then(redraw);document.fonts.load('600 21px Onest').then(redraw)}
/* a flag where the system draws flags, two letters where it does not */
{const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d',{willReadFrequently:true});x.textBaseline='top';x.font='18px sans-serif';x.fillText('🇺🇸',0,2);const d=x.getImageData(0,0,24,24).data;let flags=false;
for(let i=0;i<d.length&&!flags;i+=4)flags=d[i+3]>40&&(Math.abs(d[i]-d[i+1])>40||Math.abs(d[i+1]-d[i+2])>40);
if(!flags){const code=(f,l)=>{f.dataset.f=l.toUpperCase();f.classList.add('code')};$$('.hero .lm [data-l]').forEach(o=>code($('.fl',o),o.dataset.l));code($('.hero .lb .fl'),V.lang)}}
flow.classList.add('live');reset();
requestAnimationFrame(function tick(now){const d=Math.min(.05,Math.max(0,(now-prev)/1000));prev=now;requestAnimationFrame(tick);if(!PH.matches)return;
if(player){const p=player,a=p.a;if(!p.paused&&!a.paused&&!a.seeking&&!calm()&&a.currentTime>=p.from)T=Math.max(T,p.base+a.currentTime)}else if(!held&&!paused&&!calm()&&seen&&!document.hidden)T+=d;
if(seen&&T!==drawn)draw()});
window.__hero={get state(){return player?player.paused?'paused':'playing':failed?'failed':'silent'},get armed(){return!!player&&player.armed},get flying(){return!!fly},get glides(){return glides},get T(){return T},get tau(){return mod(T,period())},get shown(){return shown}}}
