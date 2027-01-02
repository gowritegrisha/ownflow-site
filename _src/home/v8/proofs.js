/* Each illustration starts only when visible. Stagger ones that enter together. */
(() => {
  'use strict';
  const {register,reduced,beat,liveLine}=window.ownflowPreview;
  const section=document.getElementById('call-examples');
  if (!section) return;
  const q=s=>section.querySelector(s);
  const words=q('.heard-line').textContent.split(' ');
  const heard=liveLine(q('.heard-line'));
  const wave=q('.listen-wave');
  const bars=Array.from({length:29},(_,i)=>{
    const el=document.createElement('i');
    const size=4+Math.round((.25+.75*Math.abs(Math.sin(i*1.72)))*Math.sin(i*Math.PI/28)*32);
    el.style.height=size+'px';
    wave.append(el);
    return el;
  });
  let nextStart=0;
  const lengths={listen:1240,people:900};
  for (const root of section.querySelectorAll('[data-proof]')) {
    const key=root.dataset.proof;
    let offset=0,previous='';
    register(root,lengths[key],{
      reset(reason) {
        const now=performance.now();
        offset=0;
        previous='';
        if (reason==='entry' && !reduced()) {
          offset=Math.max(0,nextStart-now);
          nextStart=now+offset+500;
        }
        return lengths[key]+offset;
      },
      draw(t) {
        const local=t-offset;
        const step=local<0?'pending':local<lengths[key]*.55?'start':'done';
        if (step!==previous) {
          beat(root,step);
          previous=step;
        }
        if (key==='listen') {
          const n=Math.max(0,Math.min(words.length,1+Math.floor((local-90)/310)));
          heard.show(words.slice(0,n).join(' '));
          if (local>=0) bars.forEach((bar,i)=>{
            const amplitude=Math.min(1,(lengths[key]-local)/220);
            const level=1-amplitude*(.55+.45*Math.cos(local*.017-i*1.64))*.77;
            bar.style.transform='scaleY('+level+')';
          });
        }
        if (key==='people') {
          root.querySelectorAll('.people-line span').forEach((el,i)=>{
            el.toggleAttribute('data-in',local>=200*i);
          });
        }
      }
    });
  }
})();
