(() => {
  const root = document.querySelector('#ask');
  const prompt = root.querySelector('.request b');
  const answer = root.querySelector('.answer p');
  const source = root.querySelector('.answer small');
  const buttons = [...root.querySelectorAll('button')];
  const replies = [
    [prompt.textContent, answer.textContent, source.textContent],
    [buttons[0].textContent, 'Mira wants to invite 25 people. The hotel price covers 20.', source.textContent],
    [buttons[1].textContent, 'Is there a bigger room for the same price?', source.textContent],
    [buttons[2].textContent, 'Nobody yet. Leo offered to ask for a new price.', source.textContent]
  ];
  // Overlap variants so every question reserves the same space.
  const variants = [prompt, answer, source].map((element, column) => {
    const stack = document.createElement('div');
    stack.className = 'reply-stack';
    element.replaceWith(stack);
    return replies.map((reply, index) => {
      const item = index ? element.cloneNode(false) : element;
      item.textContent = reply[column];
      if (column === 0) {
        const row = document.createElement('div');
        row.className = 'request-row';
        row.append(root.querySelector('.request > span').cloneNode(true), item);
        stack.append(row);
        row.setAttribute('aria-hidden', String(index !== 0));
        return row;
      }
      item.setAttribute('aria-hidden', String(index !== 0));
      stack.append(item);
      return item;
    });
  });
  root.querySelector('.request > span').remove();
  const {register, beat} = window.ownflowPreview;
  const question = root.querySelector('.conversation > p');
  const clock = root.querySelector('.venue time');
  const bars = [...root.querySelectorAll('.speaking i')];
  const words = question.textContent.split(' ').map(word => {
    const span = document.createElement('span');
    span.textContent = word;
    return span;
  });
  question.replaceChildren(...words.flatMap((word,i) => i ? [' ',word] : [word]));

  const duration = 4000;
  function draw(t) {
    beat(root, t < 1900 ? 'speaking' : t < 3000 ? 'typing' :
      t < 3200 ? 'sent' : t < duration ? 'working' : 'done');
    clock.textContent = '0:' + (42 + Math.floor(t / 1000));
    words.forEach((word,i) => word.style.opacity = t >= i * 205 ? '1' : '0');
    if (t < 1900) bars.forEach((bar,i) => {
      bar.style.transform = 'scaleY(' + (.62 + .38 * Math.sin(t / 85 + i * 2)) + ')';
    });
    const text = replies[0][0].slice(0, Math.max(0, Math.floor((t - 1900) / 55)));
    if (prompt.textContent !== text) prompt.textContent = text;
  }
  const scene = register(root, duration, {once:true, reset() {}, draw});

  buttons.forEach((button,i) => button.onclick = () => {
    scene.engage();
    draw(duration);
    const next = button.ariaPressed === 'true' ? 0 : i+1;
    buttons.forEach((item,j) => item.ariaPressed = String(j+1 === next));
    variants.forEach(items => items.forEach((item,j) => {
      item.setAttribute('aria-hidden', String(j !== next));
    }));
  });
  window.ownflowPreview.register(document.querySelector('#coding'), 3800, {
    reset() {}, draw() {}
  });
})();
