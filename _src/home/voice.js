/* one voice for the whole page: a new one stops the last, and one switch mutes them all. A recording is fetched
   only when somebody presses for it; a page nobody presses asks for no sound */
const V=(()=>{const D={{voices}},N=['en','es','fr','de','ru'];for(const k in D){const s=D[k].w.split('|');let t=0;for(D[k].w=[];s[0];){const[c,a,b]=s.splice(0,3),u=c[0]==='~';D[k].w.push([u?c.slice(1):c,(t+=+a)/100,(t+=+b)/100,u])}}let au=null,own=null,muted=false,lang='en';const subs=[];
const lvl=(k,t)=>{const a=D[k].lv,n=Math.floor(t/.05);return t<0?0:+a[n]||0};
return{D,N,lvl,get lang(){return lang},get muted(){return muted},el:()=>au,
 play(k,o){if(own&&own!==o)own.lost();own=o;au=au||new Audio();au.pause();if(au.dataset.k!==k||au.error){au.src='assets/home/voice/'+k+'.m4a';au.dataset.k=k}try{au.currentTime=0}catch{}au.muted=muted;return au.play()||Promise.resolve()},
 stop(o){if(au&&own===o){au.pause();own=null}},
 mute(b){muted=b;if(au)au.muted=b;$$('.snd').forEach(e=>{e.setAttribute('aria-checked',!b);e.querySelector('path').setAttribute('d',b?'[[d soundoff]]':'[[d sound]]')})},
 on:f=>subs.push(f),set(l,from){lang=l;$$('.lng').forEach(g=>{$$('[data-l]',g).forEach(o=>{const y=o.dataset.l===l;o.setAttribute('aria-selected',y);if(y){const b=$('.lb',g),t=$('b',b);t.textContent=o.textContent.trim();t.lang=l;b.setAttribute('aria-label','Language of the voice: '+t.textContent)}})});subs.forEach(f=>f(l,from))}}})();
$$('.snd').forEach(b=>b.onclick=()=>V.mute(!V.muted));
/* the language choice: one small button with the language in its own name, the same in the hero and under Say it.
   A choice speaks at once. Arrows, Home, End, Enter and Escape work, and a press outside closes it.
   The page holds it once, in the hero; the one under Say it is a copy */
$('[data-cue=dictation] .cr').prepend($('.hero .lng').cloneNode(true));
$$('.lng').forEach(g=>{const b=$('.lb',g),m=$('.lm',g),O=$$('[data-l]',m),from=g.closest('.hero')?'hero':'scene';
const shut=k=>{if(m.hidden)return;m.hidden=true;b.setAttribute('aria-expanded',false);if(k)b.focus({preventScroll:true})},open=()=>{m.hidden=false;b.setAttribute('aria-expanded',true);(O.find(o=>o.dataset.l===V.lang)||O[0]).focus({preventScroll:true})},take=o=>{shut(true);V.set(o.dataset.l,from)};
b.onclick=()=>m.hidden?open():shut(true);b.onkeydown=e=>{if((e.key==='ArrowDown'||e.key==='ArrowUp')&&m.hidden){e.preventDefault();open()}};
O.forEach((o,n)=>{o.onclick=()=>take(o);o.onkeydown=e=>{const to={ArrowDown:n+1,ArrowUp:n-1,Home:0,End:O.length-1}[e.key];if(to!==undefined){e.preventDefault();O[(to+O.length)%O.length].focus()}else if(e.key==='Enter'||e.key===' '){e.preventDefault();take(o)}else if(e.key==='Escape'){e.preventDefault();shut(true)}else if(e.key==='Tab')shut()}});
document.addEventListener('pointerdown',e=>{if(!g.contains(e.target))shut()});addEventListener('scroll',()=>shut(m.contains(document.activeElement)),{passive:true})});
/* hero. The wave is the recording itself: a bar reaches the pill at the moment it is heard, and a word leaves the pill while it is spoken */
const cap=$('#cap');if(PH.matches)clock=-1;
const H={k:'en_hero',run:null,VB:105,GAP:1.5,lim:2,
 per(){return V.D[this.k].len+this.GAP},
 lost(){H.run=null;H.show()},
 show(){const b=$('#hb'),on=!!H.run;$('path',b).setAttribute('d',on?'[[d stop]]':'[[d play]]');$('span',b).textContent=on?'Stop':'Hear it';if(!on)H.lim=Math.min(H.lim,clock);if(paused)draw()},
 play(){const me=H.run={t:0,ok:false};clock=PH.matches?Math.min(clock,H.lim):0;H.back=clock*3;H.lim=1/0;V.play(H.k,H).then(()=>{if(H.run===me){if(me.silent)V.el().currentTime=me.t;me.ok=true;me.silent=false}}).catch(()=>{if(H.run===me)H.lost()});setTimeout(()=>{if(H.run===me&&!me.ok)me.silent=me.ok=true},1500);H.show()},
 tick(d){const me=H.run;if(!me){clock+=d;return}if(!me.ok){clock=Math.max(0,clock-d*H.back);return}const a=V.el();me.t=me.silent||a.ended?me.t+d:Math.max(me.t,a.currentTime);clock=Math.max(me.t,clock-d*H.back);if(me.t>=V.D[H.k].len+.3){V.stop(H);H.run=null;H.show()}}};
let tw=null;
function layout(x,sz){const key=H.k+sz;if(tw&&tw.key===key)return tw;const w=V.D[H.k].w,g=[],pt=[[0,0]];let s='';w.forEach(([t,a,b])=>{const p=x.measureText(s).width;for(let c=0;c<t.length;c++)g.push([t[c],x.measureText(s+t.slice(0,c)).width]);s+=t;pt.push([a,p],[Math.max(b,a+.08),x.measureText(s).width]);s+=' '});const W=x.measureText(s).width+sz*2.4,P=H.per();pt.push([V.D[H.k].len+.15,pt[pt.length-1][1]],[P,W]);return tw={key,g,W,P,pt,s}}
const emerged=(L,t)=>{const c=Math.floor(t/L.P),u=t-c*L.P;let i=1;while(i<L.pt.length-1&&L.pt[i][0]<u)i++;const a=L.pt[i-1],b=L.pt[i],k=b[0]>a[0]?Math.max(0,Math.min(1,(u-a[0])/(b[0]-a[0]))):1;return c*L.W+a[1]+(b[1]-a[1])*k};
const wave=(t,P)=>$$('.hero .mt i').forEach((e,n,a)=>{e.style.height=4+V.lvl(H.k,(t%P)-(a.length-1-n)*.05)*2.5+'px'});
function drops(t){const[x,w,h]=fit(rib),key=H.k+w+h,W=V.D[H.k].w,mid=(a,b,k)=>a+(b-a)*k,on=k=>Math.max(0,Math.min(1,k));x.font='500 20px Onest';
 if(!tw||tw.key!==key){cap.lang=H.k.slice(0,2);cap.innerHTML=W.map(e=>`<i>${e[0]}</i>`).join(' ');const o=rib.getBoundingClientRect(),g=[],R=document.createRange(),up=x.measureText('x').fontBoundingBoxAscent,gap=cap.offsetTop-$('.hero .pill').offsetTop-56;W.forEach(([s,a,b],n)=>[...s].forEach((c,i)=>{if(c.trim()){R.setStart(cap.children[n].firstChild,i);R.setEnd(R.startContainer,i+1);const r=R.getBoundingClientRect(),u=mid(a,b,i/s.length);g.push({c,n,a,w:r.width,x:r.x+r.width/2,y:r.y-o.y+up-7,s:Math.max(0,u-.2),h:5+(Math.max(V.lvl(H.k,u),V.lvl(H.k,u+.05))/9)**1.25*gap*.55})}}));tw={key,g,y:cap.offsetTop-gap/2}}
 const{g,y}=tw,st=(w-36)/g.length,bw=st*.6,out=W.map(()=>1),v=t<H.lim&&!paused?V.lvl(H.k,t)/9:0;let live=0;g.forEach(e=>{e.k=e.a>=H.lim?0:paused?+(H.run?t>=e.a:1):on((t-e.s)/.65);if(e.k<1)out[e.n]=0});
 g.forEach((e,i)=>{const X=18+st*(i+.5);if(e.k){x.fillStyle='#ffe2b859';x.fillRect(X-bw/2,y-1,bw,2);if(out[e.n])return}else live++;
 const a=on(e.k/.65),p=a*a*(3-2*a),o=1-on((1-e.k)/.7)**2,b=mid(e.k?e.h:e.h*(1+v*.5*on(1-live/16)*Math.sin(t*22+i)),14,p),q=bw*on(1-1.6*o);x.save();x.translate(mid(X,e.x,p),mid(y,e.y,p));x.fillStyle=`hsl(36 100% ${86+14*o}%)`;x.fillRect(-q/2,-b/2,q,b);x.scale(mid(bw/e.w,1,o),mid(b/14,1,o));if(o)x.fillText(e.c,-e.w/2,7);x.restore()});
 [...cap.children].forEach((e,n)=>e.className=out[n]?'in':'');wave(t<H.lim?t:1.3,H.per())}
function ribbon(t){if(PH.matches)return drops(t);const[x,w,h]=fit(rib),pill=$('.hero .pill').getBoundingClientRect(),box=rib.getBoundingClientRect(),cx=pill.left-box.left+pill.width/2,cy=pill.top-box.top+pill.height/2,half=pill.width/2,sz=Math.min(38,w/38),A=h*.055,Y=q=>cy+Math.sin((q-cx)/w*5.2)*A*Math.min(1,Math.abs(q-cx)/(w*.3)),vb=H.VB;
 x.font=`600 ${sz}px Onest`;x.textBaseline='middle';const L=layout(x,sz);let o=0;for(let k=-4;k<=4;k++)o+=emerged(L,Math.max(0,t+k*.028));o/=9;
 x.fillStyle='#fff';x.shadowColor='#1c1436b3';x.shadowBlur=16;const X0=cx-half+16;for(let c=Math.floor(o/L.W);c>=0&&X0-(o-(c+1)*L.W)>-60;c--)for(const[ch,p]of L.g){const d=o-(p+c*L.W),X=X0-d;if(d<0||X<-40||ch===' ')continue;const m=(Y(X+3)-Y(X-3))/6;x.save();x.globalAlpha=Math.min(1,(X+30)/110)*Math.min(1,d/22);x.translate(X,Y(X));x.rotate(Math.atan(m));x.fillText(ch,0,0);x.restore()}
 x.shadowBlur=0;const step=11,dt=step/vb,X1=cx+half-4;for(let n=Math.floor(t/dt);;n++){const X=X1+(n*dt-t)*vb;if(X>w+step)break;if(X<X1-step)continue;const u=(n*dt)%L.P,v=Math.max(V.lvl(H.k,u),V.lvl(H.k,u+.05))/9,B=7+Math.pow(v,1.25)*h*.135,f=(X-cx)/(w-cx);x.globalAlpha=Math.min(1,(w-X)/160+.15)*Math.min(1,Math.max(0,(X-X1+step)/step));x.fillStyle=f<.45?'#fff':'#ffe2b8';x.beginPath();x.roundRect?x.roundRect(X,Y(X)-B/2,5,B,3):x.rect(X,Y(X)-B/2,5,B);x.fill()}x.globalAlpha=1;
 if(!paused||H.run)wave(t,L.P)}
V.on((l,from)=>{if(H.run){V.stop(H);H.run=null}H.k=l+'_hero';clock=0;tw=null;H.show();H.lim=2;if(from==='hero'){V.mute(false);H.play()}if(paused)draw()});
$('#hb').onclick=()=>{if(H.run){V.stop(H);H.run=null;H.show();return}V.mute(false);H.play()};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&H.run){V.stop(H);H.lost()}});
