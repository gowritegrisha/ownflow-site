(() => {
  'use strict';
  const root=document.getElementById('price');
  const {register,beat}=window.ownflowPreview;
  for (const meter of root.querySelectorAll('[data-hours]')) {
    for (let h=0;h<20;h++) {
      const hour=document.createElement('i');
      hour.classList.toggle('on',h<Number(meter.dataset.hours));
      hour.style.setProperty('--tick',String(h));
      meter.append(hour);
    }
  }
  register(root,2840,{
    reset() {},
    draw(t) { beat(root,t<640?'free':t<1450?'pro':'max'); }
  });
})();
