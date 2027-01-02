(() => {
  'use strict';
  const root = document.querySelector('#agents');
  const steps = [...root.querySelectorAll('.choices li')];
  const draft = root.querySelector('dialog');
  draft.append(root.querySelector('.destination').cloneNode(true));
  const scene = window.ownflowPreview.register(root, 2600, {
    reset() {},
    draw(t) {
      steps.forEach((step,i) => step.toggleAttribute('data-found', t >= 320 + i*560));
    }
  });
  root.querySelector('.approval button').onclick = () => {
    scene.engage();
    draft.showModal();
  };
})();
