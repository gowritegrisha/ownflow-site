/* What the two stories share, the phone's (story.js) and the computer's (stages.js): the icons, the sentence in three
   pieces and the three cards it turns into. build.py puts it in front of them, inside one block with them */
const KIT_CSS='{{kit_css}}';
const ic=(d,s=22,w=1.9)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`,
ecl=(c,s=22)=>`<svg viewBox="0 0 64 64" width="${s}" height="${s}" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M32 5a27 27 0 1 0 0 54a27 27 0 1 0 0-54zM37.5 14.500a15 15 0 1 0 0 30a15 15 0 1 0 0-30z"/>${c?`<circle fill="${c}" cx="37.500" cy="29.500" r="13"/>`:''}</svg>`,
CHK=s=>ic('<path d="m4.500 12.500 5 5L19.500 7"/>',s,2.8),
DOC=s=>ic('<path d="M6 2.500h8l5 5v14H6z"/><path d="M9.500 12h6M9.500 16h6"/>',s),
/* a brand mark, copied from the ones around the app icon further down the page */
own=(q,s)=>{const e=document.querySelector(`#agents svg[style*="${q}"]`);if(!e)return'';const c=e.cloneNode(true);c.setAttribute('width',s);c.setAttribute('height',s);return c.outerHTML},
/* the three layers of a glass surface: body, rim and edge */
G0='<i class="b"></i><i class="r"></i><i class="e"></i>',av=(n,l)=>`<span class="av a${n}">${l}</span>`,W=s=>s.split(' ').map(w=>`<span class="w">${w}</span>`).join(' '),cap=s=>s[0].toUpperCase()+s.slice(1),
/* the three pieces of the sentence are the names of the three jobs, word for word */
K=['write the plan','find a time on Friday','open the tickets'],
SAID=`<small>You said</small><p>${W('I’ll')} <span class="k">${W(K[0])}</span><span class="w">,</span> <span class="k">${W(K[1])}</span> ${W('and')} <span class="k">${W(K[2])}</span><span class="w">.</span></p>`,
BUSY=[[0,0,1],[0,2,2],[1,0,1],[1,3,1],[2,2,1]],
PLAN=()=>`<div class="pn doc"><h3></h3><p></p><div class="gt"><span class="wk"><span>Week 1</span><span>Week 2</span><span>Week 3</span><span>Week 4</span></span>${[['0%','49%','#f6cf93','Invite the teams'],['25%','49%','#f3a7a0','View only'],['50%','50%','#c5b8f7','Comments']].map(x=>`<span class="br" style="--a:${x[0]};--b:${x[1]};background:${x[2]}">${x[3]}</span>`).join('')}</div></div>`,
HOUR=()=>`<div class="pn cal"><span></span>${[[0,'M','Mira'],[1,'L','Leo'],[2,'Y','You']].map(x=>`<span>${av(x[0],x[1])}${x[2]}</span>`).join('')}<div class="gr">${[9,10,11,12].map((h,i)=>`<em style="top:${i*25}%">${h}:00</em>`).join('')}${BUSY.map(b=>`<i style="--c:${b[0]};--t:${b[1]};--n:${b[2]}"></i>`).join('')}<div class="slot"><b>All three are free</b></div></div></div>`,
TICKETS=s=>`<div class="pn tks">${[['Set who can see what',av(1,'L')],['Keep the old links working',av(1,'L')],['Invite the first five teams',av(2,'Y')],['Test every folder',`<span class="cl">${own('#d97757',s)}Claude</span>`]].map(x=>`<div><u></u>${x[0]}${x[1]}</div>`).join('')}</div>`,
NQ='Plan, time and tickets are ready. Share with Mira and Leo?';
/* reduced motion, ?still=1 and the page's Pause: the stories stand still */
const RM=matchMedia('(prefers-reduced-motion:reduce)'),NOMOVE=new URLSearchParams(location.search).get('still')==='1',calm=()=>RM.matches||NOMOVE;
/* Chrome drops the change event of a query whose answer is read every frame, on a page with any @media rule (seen in 159).
   So what has to hear of a change listens on a query of its own, which nothing can read */
const onCalm=(q=>f=>q.addEventListener('change',f))(matchMedia('(prefers-reduced-motion:reduce)'));
