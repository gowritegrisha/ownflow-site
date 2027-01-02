(() => {
  'use strict';
  const root = document.querySelector('#rewrite');
  const q = selector => root.querySelector(selector);
  const panel = q('[data-picture]');
  const source = q('.text-source mark');
  const strip = q('.v-strip');
  const revision = q('.revision');
  const replace = q('.replace');
  const undo = q('.undo-edit');
  const before = q('.before');
  const reopen = q('.edit-again');
  const tones = [...strip.querySelectorAll('[data-tone]')];
  const original = source.textContent;
  const versions = {
    fix: original.replace('wont','won’t'),
    shorter: revision.textContent,
    formal: 'Dear Mira, would Thursday at 3 p.m. suit you for our cover review? The prints will be available after lunch.',
    friendly: 'Hey Mira! How about Thursday at 3 for the cover review? We can put both prints side by side and pick one together.'
  };
  let choice = 'shorter', used = false, comparing = false, phase = '';
  function render() {
    const result = versions[choice];
    source.textContent = used ? result : original;
    panel.toggleAttribute('data-used', used);
    replace.hidden = used;
    undo.hidden = !used;
    before.hidden = used;
    before.textContent = comparing ? 'New' : 'Before';
    for (const tone of tones) tone.ariaPressed = String(tone.dataset.tone === choice);
    const label = tones.find(tone => tone.dataset.tone === choice).textContent;
    q('.strip-title').textContent = used ? 'Replaced · Before' : comparing ? 'Original message' : label;
    revision.textContent = used || comparing ? original : result;
    q('[role=status]').textContent = used ? 'Replaced in this example. Undo is available.' : revision.textContent;
  }
  const scene = window.ownflowPreview.register(root, 3700, {
    reset() {
      choice = 'shorter';
      used = comparing = false;
      phase = '';
      strip.hidden = false;
      reopen.hidden = true;
      panel.removeAttribute('data-closed');
    },
    draw(t) {
      const next = t < 480 ? 'shorter' : t < 2050 ? 'result' : t < 2420 ? 'replace' : 'applied';
      if (phase === next) return;
      phase = next;
      strip.dataset.pressing = next;
      used = next === 'applied';
      render();
      if (next === 'shorter') revision.textContent = '';
    }
  });
  function update(apply, compare = false) {
    scene.engage();
    strip.removeAttribute('data-pressing');
    used = apply;
    comparing = compare;
    render();
  }
  for (const tone of tones) tone.onclick = () => {
    choice = tone.dataset.tone;
    update(false);
  };
  replace.onclick = () => { update(true); undo.focus({preventScroll:true}); };
  undo.onclick = () => { update(false); replace.focus({preventScroll:true}); };
  before.onclick = () => update(false,!comparing);
  q('.strip-x').onclick = () => {
    scene.engage();
    panel.setAttribute('data-closed','');
    strip.hidden = true;
    reopen.hidden = false;
    reopen.focus({preventScroll:true});
  };
  reopen.onclick = () => {
    panel.removeAttribute('data-closed');
    reopen.hidden = true;
    strip.hidden = false;
    update(false);
    tones[0].focus({preventScroll:true});
  };
})();
