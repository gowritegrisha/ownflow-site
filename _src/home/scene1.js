/* scene 1. One state machine: demo (silent, by itself) until the first touch, then it waits for the person.
   hold: pointer, Space or Enter on the drawn keys, or the real Option and Command. A short press keeps the keys down until the next one. */
{const T=$('[data-job=dictation]'),hk=$('#hk'),say=$('#say'),pl=$('.pl',T),live=$('#live'),still=!moving;
let W=$$('#say [data-t]'),LV=V.D.en_say.lv,LEN=V.D.en_say.len;const SUB={en:'Shared folders',es:'Plan de carpetas compartidas',fr:'Plan des dossiers partagés',de:'Plan für geteilte Ordner',ru:'План по общим папкам'},own={lost(){au=null;if(run&&run.kind!=='demo')idle()}},C=matchMedia('(hover:none)').matches,tap=C?'Tap':'Click';
const KEYS=C?'the gold keys':'<kbd>⌥ option</kbd> and <kbd>⌘ command</kbd>',TIP={rest:YT+(C?'Tap ':'Hold ')+KEYS+'.',hold:'<b>Keep holding.</b> Let go when you’re done.',end:'<b>Now let go.</b> The ums come out.',latch:'<b>Held down for you.</b> '+tap+' again to let go.',wait:'<b>Let go to hear it.</b>',done:'<b>The ums are gone.</b> '+(C?'Tap':'Hold')+' the keys to hear it again.'};
const HASTE=PH.matches?1.7:1;let shown1=false,run=null,touched=false,au=null,after=0,rest=PH.matches?.4:1.2;
const setTip=k=>CUE.dictation(k==='rest'?'turn':k,TIP[k]);
/* the pill: at rest a menu, then bars, writing, and Inserted with Fix */
const P=MAC.pill($('#saypill'),a=>a==='dict'?start('latch'):toScene(a==='rec'?2:1)),pill=s=>{if(pl.dataset.st!==s){pl.dataset.st=s;P.set({idle:'rest',hold:'hold',work:'write',done:'done'}[s])}};let lt=-1;P.feed=()=>{const at=n=>still?[3,5,8,6,9,5,7,4,3][n]:lt<0?0:LV[Math.floor(lt/.05)-(8-n)]||0;return{lv:at(8)/9,sec:lt,bars:n=>at(n)/9}};
const words=t=>W.forEach(e=>e.classList.toggle('off',+e.dataset.t>t));
const level=t=>{lt=t};
const press=d=>{T.classList.toggle('down',d);T.classList.toggle('rest',!d)};
const quiet=()=>{if(au){V.stop(own);au=null}};
const text=raw=>{say.className=raw};
function start(kind){clearTimeout(after);quiet();const me=run={kind,t:0,ok:kind==='demo'};if(kind!=='demo')touched=true;text('raw');words(-1);press(true);pill('hold');level(-1);kind==='demo'?CUE.dictation('demo','',LEN/HASTE+1.7):setTip(kind);if(kind!=='demo')sound(me)}
function sound(me){const p=V.play(V.lang+'_say',own);au=V.el();setTimeout(()=>{if(run===me&&!me.ok&&!me.wait){me.ok=true;me.silent=true}},1500);
 /* the words go on, and a late sound joins them where they are */
 p&&p.then(()=>{if(!run)return quiet();if(run===me){if(me.silent){au.currentTime=me.t;me.silent=false}me.ok=true;if(me.wait){me.wait=false;setTip(me.kind)}}}).catch(e=>{if(run!==me)return;if(e.name==='NotAllowedError'&&me.kind==='hold'){me.wait=true;setTip('wait')}else if(e.name!=='AbortError'){me.ok=true;me.silent=true;me.refused=e.name==='NotAllowedError'}})}
function letGo(){const me=run;if(!me)return;const t=me.t;run=null;quiet();press(false);if(t<+W[0].dataset.t)return idle();pill('work');me.kind==='demo'||setTip('done');after=setTimeout(()=>{text('raw cut');after=setTimeout(()=>{text('');pill('done');if(me.kind==='demo'){shown1=true;setTip('rest')}if(me.kind!=='demo')live.textContent='Inserted: '+W.filter(e=>!e.classList.contains('off')&&!e.classList.contains('um')).map(e=>e.textContent).join('').trim();after=setTimeout(()=>{pill('idle')},2400)},still?0:820)},still?0:380)}
function idle(){clearTimeout(after);run=null;quiet();press(false);pill('idle');text('');if(!still||touched)words(-1);setTip('rest');rest=1.2}
const here=()=>still?(r=>r.top<innerHeight*.6&&r.bottom>innerHeight*.4)(T.getBoundingClientRect()):T.classList.contains('on')&&(PH.matches||(r=>r.top<innerHeight*.7&&r.bottom>innerHeight*.3)(T.getBoundingClientRect()));
let was=0;requestAnimationFrame(function f(n){const d=Math.min(.1,(n-was)/1000);was=n;const me=run;
 if(me){if(me.kind==='demo'){if(touched||!here())idle();else if(!paused)me.t+=d*HASTE}else if(!here())idle();else if(me.ok&&!me.wait)me.t=me.silent||!au||au.ended?me.t+d:Math.max(me.t,au.currentTime);
  if(run===me&&!me.wait){words(me.t);level(me.t);if(me.t>=LEN){if(me.kind==='hold'){if(!me.end){me.end=true;setTip('end')}}else if(me.t>=LEN+.45||paused)letGo()}}}
 else if(!still&&!touched&&!shown1&&!paused&&pl.dataset.st==='idle'&&P.w.ph==='rest'&&here()){rest-=d;if(rest<=0)start('demo')}
 requestAnimationFrame(f)});
/* one press, whatever it came from */
let t0=0,held=false,skip=false,before=false;
const down=e=>{if(run&&run.kind==='latch'){letGo();held=false;return}held=true;t0=e.timeStamp;before=touched;start('hold')};
const up=e=>{if(!held)return;held=false;if(!run)return;if(run.wait){start('latch');return}if(e.timeStamp-t0<350){run.kind='latch';setTip('latch');return}letGo()};
const cancel=()=>{if(!held)return;held=false;if(run&&run.t>.6)return letGo();touched=before;idle()};
hk.disabled=false;hk.onpointerdown=e=>{if(e.button)return;skip=true;try{hk.setPointerCapture(e.pointerId)}catch{}down(e)};hk.onpointerup=up;hk.onpointercancel=cancel;hk.oncontextmenu=e=>e.preventDefault();
/* iPhone gives a page the right to play only when the finger lifts, so ask again there */
for(const t of['touchend','click'])hk.addEventListener(t,()=>{const me=run;if(me&&me.kind==='latch'&&me.refused&&me.t<.6){me.refused=me.ok=me.silent=false;me.t=0;sound(me)}});
hk.onkeydown=e=>{if(e.key!==' '&&e.key!=='Enter')return;e.preventDefault();if(!e.repeat)down(e)};hk.onkeyup=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();up(e)}};
/* a click with no press before it: VoiceOver and other tools */
hk.onclick=()=>{if(skip){skip=false;return}run&&run.kind==='latch'?letGo():start('latch')};
/* the real keys. Option and Command also begin other shortcuts, so wait a moment and give up if a third key comes */
let real=0,rd=false;const drop=()=>{clearTimeout(real);real=0;if(rd){rd=false;cancel()}};
addEventListener('keydown',e=>{const m=e.key==='Alt'||e.key==='Meta';if(!m){drop();return}if(e.repeat||!e.altKey||!e.metaKey||e.ctrlKey||e.shiftKey||rd||real||!here())return;real=setTimeout(()=>{real=0;if(run&&run.kind==='latch')return letGo();rd=true;held=true;t0=-1e4;before=touched;start('hold')},250)});
addEventListener('keyup',e=>{if(e.key!=='Alt'&&e.key!=='Meta')return;clearTimeout(real);real=0;if(rd){rd=false;up(e)}});
addEventListener('blur',()=>{drop();cancel()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&run&&run.kind!=='demo')idle()});
/* another language: the mail changes, and the voice says it at once if it was chosen here */
V.on((l,from)=>{const d=V.D[l+'_say'];if(run)idle();LV=d.lv;LEN=d.len;say.innerHTML='';d.w.forEach(([w,t,,um])=>{const e=document.createElement('span');e.dataset.t=t;if(um)e.className='um';e.textContent=w+' ';say.append(e)});say.lang=l;W=$$('#say [data-t]');$('.mail.say dd[data-s]').textContent=SUB[l];
 if(from==='scene')start('latch');else{text('');if(!still)words(touched||shown1?99:-1)}});
/* Pause on the page: an untouched scene stands on the finished mail; Play lets it show itself again */
rests.push(p=>{if(touched)return;if(p){clearTimeout(after);run=null;quiet();press(false);pill('idle');text('');words(99);setTip('rest')}else if(!shown1){words(-1);rest=1.2}});
R.classList.add('try');press(false);setTip('rest');pill('idle');if(!still)words(-1)}

/* the voice starts in the browser's first language, if we have it, and in English if we don't. Only the first one counts: the others in the list are a guess. It never plays by itself */
{const l=(navigator.language||'').slice(0,2).toLowerCase();if(l!=='en'&&V.N.includes(l))V.set(l,'browser')}
