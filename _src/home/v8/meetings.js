(() => {
  const root = document.querySelector('#meetings');
  const people = root.querySelectorAll('.participants > div');
  const clock = root.querySelector('.document-title time');
  const track = root.querySelector('.dialogue > div');
  const lines = [...track.children].map(row => {
    const text = row.querySelector('span');
    return {text, words:text.textContent.split(' '), start:Number(row.querySelector('time').textContent.slice(2))};
  });
  const {register} = window.ownflowPreview;
  const spoken = document.createElement('mark');
  let last = '';
  register(root, 11500, {
    reset() {
      last = '';
    },
    draw(t) {
      const seconds = 12 + t / 1000;
      const index = seconds < 16 ? 3 : seconds < 20 ? 4 : 5;
      const line = lines[index];
      const count = Math.min(line.words.length, 1 + Math.floor((seconds-line.start)*line.words.length/4));
      const key = index + '-' + count;
      if (key !== last) {
        last = key;
        people[0].classList.toggle('talking', index === 4);
        people[2].classList.toggle('talking', index !== 4);
        lines.slice(3).forEach(({text,words},i) => {
          text.parentElement.style.visibility = i+3 > index ? 'hidden' : '';
          if (i+3 < index) text.textContent = words.join(' ');
          if (i+3 === index) {
            spoken.textContent = words[count-1];
            text.replaceChildren(words.slice(0,count-1).join(' ') + (count>1?' ':''), spoken);
          }
        });
      }
      const time = '0:' + Math.floor(seconds);
      if (clock.textContent !== time) clock.textContent = time;
      track.style.transform = 'translateY(' + (-Math.max(0,Math.min(1,(t-7600)/400))*100/6) + '%)';
    }
  });
})();
