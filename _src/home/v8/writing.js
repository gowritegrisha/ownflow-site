/* A single Mac pill and a single iPhone keyboard move with their examples. */
(() => {
  'use strict';
  const {register,reduced,beat,createPill,createPhone} = window.ownflowPreview;
  const first=document.getElementById('dictation');
  const later=document.getElementById('iphone');
  const small=matchMedia('(max-width:600px)');
  const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  const apps={
    chat:{
      title:'Mira Novak',
      context:'<div><strong>Mira <small>9:38</small></strong>Which photo should I use?</div>',
      tools:['attach','bold','mention','post'],
      spoken:'Use the first, no, the second one. Um, crop out the van.',
      filler:[2,3,7],
      text:'Use the second one. Crop out the van.',
      wrong:'man', right:'van'
    },
    email:{
      title:'Start time',
      tools:['bold','attach','post'],
      context:'<div class="mail-row"><span>To</span><b>Mira Novak</b></div><div class="mail-row"><span>Subject</span>Start time</div>',
      spoken:'Hi Mira, um, could we start ten minutes later? Thanks.',
      filler:[2],
      text:'Hi Mira,\nCould we start ten minutes later?\nThanks!',
      wrong:'letter', right:'later'
    },
    list:{
      title:'Reminders',
      context:'For the shoot',
      spoken:'The camera, um, two lenses and the tripod.',
      filler:[2],
      text:'Camera\nTwo lenses\nTripod',
      wrong:'fences', right:'lenses'
    },
    note:{
      title:'Notes',
      context:'Studio visit',
      spoken:'The studio opens at nine, sorry, ten. Deliveries go round the back.',
      filler:[4,5],
      text:'The studio opens at 10. Deliveries go round the back.',
      wrong:'bank', right:'back'
    },
    prompt:{
      title:'New chat',
      context:'How can I help?',
      tools:['attach','ask'],
      spoken:'Give me, um, three names for a bike shop. Two words each.',
      filler:[2],
      text:'Give me three names for a bike shop. Two words each.',
      wrong:'bake', right:'bike'
    }
  };
  const message={text:'I’m by the fountain in a green coat.',wrong:'goat',right:'coat'};
  const tabs=[...first.querySelectorAll('[data-kind]')];
  const app=first.querySelector('.type-app');
  const field=app.querySelector('.page-text');
  const quote=first.querySelector('.said-aloud');
  const announcement=first.querySelector('.sr[role=status]');
  const cue=document.createElement('span');
  const full=document.createElement('span');
  cue.className='spoken-cue';
  full.className='spoken-copy';
  quote.replaceChildren(full,cue);
  const macLine=window.ownflowPreview.liveLine(cue);
  let kind='', spoken=[], count=-1, crossed=false;

  const complete=new Set();
  const feedback=app.querySelector('.app-feedback');
  let feedbackTimer;
  function showFeedback(text) {
    clearTimeout(feedbackTimer);
    feedback.textContent=text;
    feedback.hidden=false;
    feedbackTimer=setTimeout(()=>{feedback.hidden=true;},2400);
  }
  function tool(name) {
    const button=document.createElement('button'); button.dataset.try='';
    const icons={attach:icon(kind==='email'?'ic-pin':'ic-plus'),bold:'Aa',mention:'@',post:icon('ic-send'),ask:icon('ic-up')};
    const labels={attach:'Attach a sample file',bold:'Bold',mention:'Mention Mira',post:'Send in this example',ask:'Show a sample reply'};
    button.type='button';
    button.dataset.tool=name;
    button.setAttribute('aria-label',labels[name]);
    if (name!=='post') button.setAttribute('aria-pressed','false');
    button.innerHTML=icons[name];
    return button;
  }
  function showNames() {
    const asked=app.querySelector('[data-tool=ask]')?.getAttribute('aria-pressed')==='true';
    const bakery=field.textContent.includes('bake');
    const suggestions=bakery?'Daily Bread · Warm Loaf · Flour Mill':'Urban Spokes · Free Wheel · Pedal Club';
    const context=app.querySelector('.example-context');
    context.textContent=asked?suggestions:apps.prompt.context;
    context.classList.toggle('sample-reply',asked);
    if (asked) announcement.textContent=suggestions;
  }
  app.addEventListener('click',event=>{
    const item=event.target.closest('button');
    if (!item) return;
    if (item.classList.contains('item-check')) {
      const index=item.dataset.index;
      if (complete.has(index)) complete.delete(index);
      else complete.add(index);
      item.setAttribute('aria-checked',String(complete.has(index)));
      return;
    }
    const key=item.dataset.tool;
    if (!key || small.matches) return;
    mac.scene.engage();
    if (mac.part==='marking') mac.stage('fixed');
    if (!field.textContent) mac.stage('done');
    const active=item.getAttribute('aria-pressed')!=='true';
    if (key!=='post') item.setAttribute('aria-pressed',String(active));
    if (key==='ask') showNames();
    if (key==='post') showFeedback('Sent to Mira in this example.');
    if (key==='attach') {
      const file={email:'Invite.ics',chat:'Photo.jpg',prompt:'Brief.txt'}[kind];
      showFeedback(active?file+' attached':file+' removed');
    }
    if (key==='bold') app.toggleAttribute('data-bold',active);
    if (key==='mention') app.toggleAttribute('data-mention',active);
  });

  function select(next) {
    kind=next;
    const sample=apps[kind];
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.kind===kind)));
    app.dataset.app=kind;
    app.querySelector('.v-toolbar b').textContent=sample.title;
    const context=app.querySelector('.example-context');
    context.innerHTML=sample.context;
    if (kind==='chat' && !small.matches) context.prepend(document.querySelector('#meetings .participants img').cloneNode());
    complete.clear();
    app.removeAttribute('data-bold');
    app.removeAttribute('data-mention');
    feedback.hidden=true;
    context.classList.remove('sample-reply');
    const buttons=small.matches?[]:(sample.tools||[]).map(tool);
    app.querySelector('.mail-tools').replaceChildren(...(kind==='email'?buttons:[]));
    app.querySelector('.app-controls').replaceChildren(...(kind==='email'?[]:buttons));
    spoken=('“'+sample.spoken+'”').split(' ').map(word=>{
      const item=document.createElement('span');
      item.textContent=word;
      if (word.includes(sample.right)) item.className='said-right';
      return item;
    });
    macLine.clear();
    cue.hidden=true;
    full.hidden=false;
    full.replaceChildren(...spoken.flatMap((item,i)=>i?[' ',item]:[item]));
    count=-1;
    announcement.textContent='';
    return sample;
  }
  function voice(portion,clean=false) {
    const n=Math.ceil(Math.min(1,Math.max(0,portion))*spoken.length);
    if (n===count && crossed===clean) return;
    count=n;
    crossed=clean;
    const live=!small.matches && !clean && n>0;
    cue.hidden=!live;
    full.hidden=!small.matches && !clean;
    if (live) macLine.show(spoken.slice(0,n).map(item=>item.textContent).join(' '));
    else macLine.clear();
    spoken.forEach((s,i)=>{
      s.classList.toggle('filler',clean && apps[kind].filler.includes(i));
    });
  }

  /* Only the misheard word changes. The filler belongs to the spoken line. */
  function render(target, text, sample, mark='') {
    const list=target===field && kind==='list';
    const word=mark==='fixed'?sample.right:sample.wrong;
    function line(value) {
      if (!mark || !value.includes(word)) return [value];
      const at=value.indexOf(word);
      const highlight=document.createElement('mark');
      highlight.className='heard '+mark;
      highlight.textContent=word;
      return [value.slice(0,at),highlight,value.slice(at+word.length)];
    }
    if (list && text) {
      target.replaceChildren(...text.split('\n').map((value,i)=>{
        const item=document.createElement('span');
        const label=document.createElement('span');
        label.append(...line(value));
        const check=document.createElement('button'); check.dataset.try='';
        check.type='button';
        check.className='item-check';
        check.setAttribute('role','checkbox');
        check.setAttribute('aria-label',value);
        check.setAttribute('aria-checked',String(complete.has(String(i))));
        check.dataset.index=String(i);
        check.innerHTML=icon('ic-check');
        item.append(check,label);
        return item;
      }));
    } else target.replaceChildren(...line(text));
  }
  function deliver(sample,target,phase) {
    const fixed=phase==='fixed';
    const text=fixed?sample.text:sample.text.replace(sample.right,sample.wrong);
    render(target,text,sample,phase);
    const status=target===field?announcement:later.querySelector('[role=status]');
    status.textContent=fixed?`Fixed ${sample.wrong} to ${sample.right}. ${text}`:
      phase==='marking'?`Correcting ${sample.wrong}.`:`${text} Press Fix to correct ${sample.wrong}.`;
    if (target===field) {
      voice(1,true);
      if (kind==='prompt' && !small.matches) showNames();
    }
    return text;
  }

  const corner=first.querySelector('.mac-corner');
  const keys=corner.querySelector('[data-keys]');
  const seat=first.querySelector('[data-pill]');
  const pocket=later.querySelector('.mac-sample');
  const pill=createPill(seat,action);
  const mac={
    root:first, target:field, scene:null,
    sample:null, part:'', path:'', held:false, capture:null, timer:null,
    attach(root,scene) {
      this.root=root;
      this.scene=scene;
      if (root===first) {
        first.querySelector('.type-scene').insertBefore(corner,first.querySelector('figure'));
        first.querySelector('[data-app-host]').append(seat);
        this.target=field;
      } else {
        pocket.append(corner);
        pocket.querySelector('.words-demo').append(seat);
        this.target=pocket.querySelector('.page-text');
      }
    },
    reset(reason) {
      clearTimeout(this.timer);
      this.held=false;
      this.part='';
      keys.setAttribute('aria-pressed','false');
      this.auto=['entry','initial','picture'].includes(reason);
      this.path=this.auto?'auto':reason;
      const compact=this.root===later;
      if (!['fix','finish'].includes(reason)) {
        const requested=Object.hasOwn(apps,reason)?reason:this.auto?'email':kind||'email';
        this.sample=compact?message:select(requested);
        render(this.target,'',this.sample);
      }
      if (this.auto) return compact?5150:10750;
      return reason==='fix'?2010:reason==='finish'?350:2010;
    },
    stage(part) {
      if (this.part===part) return;
      this.part=part;
      const main=this.root===first;
      beat(this.root,({hold:'listening',talk:'listening',write:'writing',done:'clean',
        rest:this.target.textContent?'fixed':'rest',menu:'open'})[part]||part);
      keys.setAttribute('aria-pressed',String(part==='hold'));
      if (['done','marking','fixed'].includes(part)) {
        deliver(this.sample,this.target,part);
      } else if (['hold','talk','write'].includes(part)) {
        render(this.target,'',this.sample);
      }
      if (main && part==='write') voice(1,true);
      pill.set(part==='marking'?'fixing':part);
      if (part==='menu') pill.hint('dict');
    },
    draw(t) {
      const main=this.root===first;
      if (reduced()) {
        if (this.auto && !main) {
          this.stage('fixed');
          this.stage('menu');
        } else this.stage(this.path==='fix'?'fixed':'done');
        return;
      }
      if (this.path==='fix') {
        this.stage(t<690?'marking':t<2010?'fixed':'rest');
        return;
      }
      if (this.path==='finish') {
        this.stage(t<330?'write':'done');
        return;
      }
      if (this.path==='auto' && main && t>=5040) {
        this.path='example';
        this.sample=select('prompt');
        render(this.target,'',this.sample);
        this.part='';
      }
      const second=this.path==='example';
      const mic=this.path==='mic'||second;
      const offset=second?5970:this.auto?230:0;
      const time=t-offset;
      if (time<0) {
        this.stage(second?'menu':'rest');
        if (main) voice(0);
        return;
      }
      const stage=time<1590?(mic?'talk':'hold'):time<1930?'write':
        !this.auto||time<2900?'done':time<3560?'marking':time<4730?'fixed':'rest';
      this.stage(stage);
      if (main && time<1590) voice((time+40)/1490);
    },
    leave() {
      clearTimeout(this.timer);
      this.held=false;
      this.capture=null;
      pill.leave();
    },
    press() {
      if (this.held) return;
      this.scene.play('keys');
      this.held=true;
      this.down=performance.now();
      if (reduced()) return;
      this.timer=setTimeout(()=>{
        if (this.held && this.scene.running && !this.scene.paused) {
          this.scene.toggle();
          if (this.root===first) voice(1);
        }
      },1460);
    },
    release() {
      if (!this.held) return;
      this.held=false;
      clearTimeout(this.timer);
      if (!reduced() && performance.now()-this.down>240) this.scene.play('finish');
    }
  };

  function action(id) {
    const scene=mac.scene;
    if (id==='menu'||id==='rest') {
      scene.engage();
      mac.stage(id);
    } else if (id==='dict') scene.play('mic');
    else if (id==='rec') {
      scene.engage();
      mac.stage('rest');
      document.getElementById('meetings').scrollIntoView({block:'start',behavior:'instant'});
    } else if (id==='pause'||id==='go') {
      const paused=scene.toggle();
      pill.set(paused?'paused':'talk');
    } else if (id==='fin') scene.play('finish');
    else if (id==='fix') scene.play('fix');
  }

  keys.addEventListener('pointerdown',e=>{
    if (e.button!==0 || !e.isPrimary) return;
    mac.capture=e.pointerId;
    keys.setPointerCapture(e.pointerId);
    mac.press();
  });
  function lift(e) {
    if (e.pointerId!==mac.capture) return;
    mac.capture=null;
    mac.release();
  }
  for (const event of ['pointerup','lostpointercapture','pointercancel']) keys.addEventListener(event,lift);
  keys.addEventListener('click',e=>{ if (!e.detail) mac.scene.play('keys'); });
  keys.addEventListener('keydown',e=>{ if (e.key===' ') { e.preventDefault(); if (!e.repeat) mac.press(); } });
  keys.addEventListener('keyup',e=>{ if (e.key===' ') { e.preventDefault(); mac.release(); } });

  const phone=createPhone({
    first,later,field,announcement,select,voice,deliver,render,
    current:()=>kind, has:reason=>Object.hasOwn(apps,reason)
  });
  const primary={root:first}, other={root:later};
  function layout() {
    mac.leave();
    phone.leave();
    primary.demo=small.matches?phone:mac;
    other.demo=small.matches?mac:phone;
    for (const slot of [primary,other]) {
      slot.demo.attach(slot.root,slot.scene);
      slot.root.removeAttribute('data-interactive');
    }
    for (const slot of [primary,other]) {
      if (slot.scene) slot.scene.settings();
      else {
        slot.scene=register(slot.root,2950,{
          reset:reason=>slot.demo.reset(reason),
          draw:t=>slot.demo.draw(t),
          leave:()=>slot.demo.leave()
        });
        slot.demo.scene=slot.scene;
      }
    }
  }
  layout();
  small.addEventListener('change',layout);
  tabs.forEach(b=>b.addEventListener('click',()=>primary.scene.play(b.dataset.kind)));

  let holding=null;
  function inView(section) {
    const box=section.querySelector('[data-picture]').getBoundingClientRect();
    return Math.min(box.bottom,innerHeight)-Math.max(0,box.top)>.5*Math.min(innerHeight,box.height);
  }
  function release() { holding?.release(); holding=null; }
  addEventListener('keydown',e=>{
    if (e.repeat || e.target.closest?.('input,textarea,select,[contenteditable=true]')) return;
    const edit=window.ownflowPreview.edit;
    if (e.altKey && e.metaKey && ['Meta','Alt'].includes(e.key) && !holding) {
      holding=!small.matches && edit && inView(edit.root)?edit:inView(mac.root)?mac:null;
      holding?.press();
    }
    if (edit && inView(edit.root) && (e.target===document.body || edit.root.contains(e.target))) {
      if (e.key==='Escape') edit.dismiss();
      if (e.key==='Enter' && e.target===document.body) edit.enter();
    }
  });
  addEventListener('keyup',e=>{ if (['Meta','Alt'].includes(e.key)) release(); });
  addEventListener('blur',release);
})();
