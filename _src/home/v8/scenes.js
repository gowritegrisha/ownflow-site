/* A clock runs only while its example is on screen. No audio or live input is required. */
(() => {
  'use strict';
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const still = new URLSearchParams(location.search).get('still') === '1';
  const reduced = () => media.matches || still;
  const scenes = [];
  let frame = 0;
  function queue() {
    if (!document.hidden && !frame) frame = requestAnimationFrame(check);
  }
  function check(now) {
    frame = 0;
    scenes.forEach(scene => scene.visit(now));
  }

  function register(root, duration, example) {
    const picture = root.querySelector('[data-picture]');
    const meter = document.createElement('span');
    meter.className = 'scene-progress';
    meter.setAttribute('aria-hidden','true');
    picture.append(meter);
    let visited = false, running = false, paused = false, elapsed = 0, last = null, length = duration;

    function draw(t) {
      example.draw(t);
      if (running) meter.style.setProperty('--fraction',String(Math.min(1,t/length)));
    }
    function play(reason = 'picture') {
      visited = true;
      elapsed = 0;
      last = null;
      paused = false;
      root.removeAttribute('data-paused');
      root.removeAttribute('data-running');
      root.removeAttribute('data-interactive');
      root.removeAttribute('data-beat');
      length = example.reset(reason) || duration;
      running = !reduced();
      if (running) {
        if (reason !== 'entry') void picture.offsetWidth;
        root.setAttribute('data-running', '');
        draw(0);
        queue();
      } else {
        draw(length);
        example.done?.();
      }
    }
    function stop(manual) {
      running = paused = false;
      root.removeAttribute('data-running');
      root.removeAttribute('data-paused');
      if (manual) {
        root.setAttribute('data-interactive', '');
        visited = true;
      }
    }
    function visit(now) {
      const area = picture.getBoundingClientRect();
      const visible = Math.min(innerHeight, area.bottom) - Math.max(0, area.top);
      if (visible <= 0) {
        if (visited && example.once) {
          if (running) {
            stop(false);
            draw(length);
          }
          return;
        }
        if (visited) {
          stop(false);
          visited = false;
          example.leave?.();
          if (!reduced() && !root.hasAttribute('data-interactive')) {
            example.reset('initial');
            draw(0);
          }
        }
        return;
      }
      if (!visited && visible >= .32 * Math.min(innerHeight, area.height)) play('entry');
      if (!running || paused || document.hidden) return;
      if (last !== null) elapsed += Math.min(140, now - last);
      last = now;
      draw(Math.min(elapsed, length));
      if (!running) return;
      if (elapsed >= length) {
        stop(false);
        example.done?.();
      } else queue();
    }
    function settings() {
      stop(false);
      if (!root.hasAttribute('data-interactive')) {
        visited = false;
        length = example.reset('initial') || duration;
        draw(reduced() ? length : 0);
        if (reduced()) example.done?.();
      }
      queue();
    }
    const scene = {
      visit, play, settings,
      engage() { stop(true); },
      suspend() { last = null; },
      seek(to) {
        elapsed = Math.min(length,Math.max(0,to));
        last = null;
        paused = false;
        root.removeAttribute('data-paused');
        if (running) { draw(elapsed); queue(); }
      },
      toggle() {
        if (!running || reduced()) return false;
        paused = !paused;
        last = null;
        root.toggleAttribute('data-paused', paused);
        queue();
        return paused;
      },
      get paused() { return paused; },
      get running() { return running; }
    };
    scenes.push(scene);
    picture.addEventListener('click', event => {
      if (event.defaultPrevented || event.target.closest('button,a,input,select,label,form,details,[data-pill],[data-keep],[contenteditable]')) return;
      if (window.getSelection()?.toString()) return;
      play();
    });
    settings();
    return scene;
  }
  function beat(root, value) {
    if (root.dataset.beat !== String(value)) root.dataset.beat = String(value);
  }
  const privacy = document.querySelector('[data-scene="privacy"]');
  if (privacy) register(privacy, 2320, {
    reset() {},
    draw(t) { beat(privacy, t < 640 ? 1 : t < 1280 ? 2 : 3); }
  });

  window.ownflowPreview = {register, reduced, beat};
  addEventListener('scroll', queue, {passive:true});
  addEventListener('resize', queue);
  addEventListener('pageshow', queue);
  document.fonts.ready.then(queue);
  media.addEventListener('change', () => scenes.forEach(scene => scene.settings()));
  document.addEventListener('visibilitychange', () => {
    document.documentElement.toggleAttribute('data-away', document.hidden);
    scenes.forEach(scene => scene.suspend());
    queue();
  });
})();

/* Only the inner line moves. Its parent reserves the available width before
   the first word, including space for any neighbouring mark and level meter. */
window.ownflowPreview.liveLine=function liveLine(host) {
  const track=document.createElement('span');
  track.className='spoken-track';
  let previous='';
  function fit() {
    if (!track.isConnected) return;
    const over=Math.max(0,track.offsetWidth-host.clientWidth);
    host.toggleAttribute('data-overflow',over>0);
    track.style.transform='translateX('+(-over)+'px)';
  }
  function show(value) {
    if (track.parentNode!==host) {
      host.classList.add('spoken-window');
      host.replaceChildren(track);
      previous='';
      track.replaceChildren();
    }
    if (previous===value) return;
    if (!value.startsWith(previous)) {
      previous='';
      track.replaceChildren();
    }
    const words=value.slice(previous.length).match(/\s*\S+/gu)||[];
    for (const word of words) {
      const item=document.createElement('span');
      item.textContent=word;
      track.append(item);
    }
    previous=value;
    fit();
  }
  function clear() {
    host.classList.remove('spoken-window');
    host.removeAttribute('data-overflow');
    track.remove();
    previous='';
  }
  new ResizeObserver(fit).observe(host);
  document.fonts.ready.then(fit);
  return {show,clear};
};
