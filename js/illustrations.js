(() => {
  const albums = [
    { name: '春のスケッチ', label: 'Spring', colors: ['#b3beaf','#687d65','#d9875f','#e5eee3','#8b5136'], pages: ['春の色','小さな花','春のスケッチ','ふたりの絵'] },
    { name: '誕生日', label: 'Birthday', colors: ['#e4a273','#9b6446','#6c8c76','#f5e5d4','#366e68'], pages: ['誕生日のイラスト','誕生日のプレゼント','バースデーカード','誕生日の記録'] },
    { name: '冬のスケッチ', label: 'Winter', colors: ['#96b9b9','#5c7d7b','#bb795b','#e1eeee','#8e513d'], pages: ['冬の空','冬のスケッチ','あたたかい日','冬の思い出'] },
    { name: '記念日', label: 'Anniversary', colors: ['#c3a77f','#897450','#78979a','#f0e8d7','#536e61'], pages: ['記念日のイラスト','記念日の贈りもの','ふたりのカード','記念日の記録'] },
    { name: 'スマホの絵', label: 'Our drawings', phone: true, colors: ['#96b9b9','#39524d','#c3a77f','#e1efeb','#367673'], pages: ['ふたりで描いた絵','スマホのお絵描き','小さなスケッチ','ふたりの作品'] }
  ];

  // 可在 albums 的各本資料加入 cover: 'images/cover.webp'
  // 以及 art: ['images/page-1.webp', '', '', '']。空字串代表空白頁。
  const find = selector => document.querySelector(selector);
  const track = find('.album-track');
  if (!track) return;

  const reader = find('.album-reader');
  const book = find('.album-book');
  const lid = find('.book-lid');
  const left = find('.left-leaf');
  const right = find('.right-leaf');
  const spine = find('.book-spine');
  const shadow = find('.paper-shadow');
  const veil = find('.reader-veil');
  const detail = find('.album-detail');
  const close = find('#close-book');
  const prev = find('#prev-page');
  const next = find('#next-page');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let page = 0;
  let busy = false;
  let source;
  let jacket;
  let openMotions = [];
  let audio;

  const active = () => albums[index];
  const width = () => right.offsetWidth;
  const play = (node, frames, duration, easing = 'cubic-bezier(.36,0,.26,1)') =>
    node.animate(frames, { duration: reduced.matches ? 0 : duration, easing, fill: 'both' });
  const finish = list => Promise.all(list.map(motion => motion.finished));
  const cancel = list => list.forEach(motion => motion.cancel());

  function paintColors(node, item) {
    ['cloth','edge','ribbon','wash','accent'].forEach((name, i) => {
      node.style.setProperty('--' + name, item.colors[i]);
    });
  }

  function makeCover(item, interactive) {
    const cover = document.createElement(interactive ? 'button' : 'div');
    cover.className = 'album-cover' + (item.phone ? ' phone-cover' : '');
    if (interactive) {
      cover.type = 'button';
      cover.setAttribute('aria-label', item.name + 'を開く');
    } else {
      cover.setAttribute('aria-hidden', 'true');
    }
    const label = document.createElement('span');
    label.className = 'cover-label';
    label.textContent = item.label;
    cover.append(label);
    paintColors(cover, item);
    if (item.cover && !item.phone) {
      cover.style.setProperty('--cover-image', 'url(' + JSON.stringify(item.cover) + ')');
      cover.classList.add('with-image');
    }
    return cover;
  }

  function select(value, direction = 0) {
    index = (value + albums.length) % albums.length;
    paintColors(document.body, active());
    track.replaceChildren(...[-1, 0, 1].map(offset => {
      const id = (index + offset + albums.length) % albums.length;
      const slot = document.createElement('figure');
      slot.className = 'album-slot' + (offset ? '' : ' current');
      const cover = makeCover(albums[id], true);
      const caption = document.createElement('figcaption');
      caption.textContent = albums[id].name;
      cover.addEventListener('click', () => offset ? select(id, offset) : openBook(cover));
      slot.append(cover, caption);
      return slot;
    }));
    if (direction && !reduced.matches) {
      track.animate([
        { transform: 'translateX(' + direction * 12 + 'px)', opacity: .73 },
        { transform: 'translateX(' + direction * -4 + 'px)', opacity: 1, offset: .68 },
        { transform: 'translateX(0)' }
      ], { duration: 350, easing: 'ease-out' });
    }
  }

  function showArt(frame, number) {
    const path = active().art?.[number];
    frame.replaceChildren();
    if (path) {
      const image = document.createElement('img');
      image.src = path;
      image.alt = active().pages[number];
      frame.append(image);
    }
  }

  function paintLeaf(leaf, number) {
    leaf.innerHTML = '<span class="leaf-title"></span><span class="art-frame"></span><small class="leaf-number"></small>';
    leaf.querySelector('.leaf-title').textContent = active().pages[number];
    leaf.querySelector('.leaf-number').textContent = String(number + 1).padStart(2, '0');
    showArt(leaf.querySelector('.art-frame'), number);
  }

  function render() {
    const step = active().phone ? 1 : 2;
    paintLeaf(left, page);
    paintLeaf(right, page + step - 1);
    prev.disabled = page === 0;
    next.disabled = page + step >= active().pages.length;
    find('#page-number').textContent = (step === 1 ? page + 1 : (page + 1) + '–' + (page + 2))
      + ' / ' + active().pages.length;
  }

  function sound(paper = false) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audio) audio = new Audio();
    audio.resume().catch(() => {});
    const gain = audio.createGain();
    const time = audio.currentTime;
    gain.connect(audio.destination);
    if (paper) {
      const length = Math.round(audio.sampleRate * .64);
      const buffer = audio.createBuffer(1, length, audio.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / length) ** 2;
      }
      const noise = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      noise.buffer = buffer;
      filter.type = 'bandpass';
      filter.frequency.value = 1300;
      gain.gain.value = .27;
      noise.connect(filter);
      filter.connect(gain);
      noise.onended = () => { noise.disconnect(); filter.disconnect(); gain.disconnect(); };
      noise.start();
    } else {
      const tone = audio.createOscillator();
      tone.frequency.setValueAtTime(575, time);
      tone.frequency.exponentialRampToValueAtTime(270, time + .12);
      gain.gain.setValueAtTime(.17, time);
      gain.gain.exponentialRampToValueAtTime(.001, time + .12);
      tone.connect(gain);
      tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      tone.start();
      tone.stop(time + .13);
    }
  }

  function shelfPose() {
    const start = source.getBoundingClientRect();
    const end = book.getBoundingClientRect();
    const y = start.top + start.height / 2 - end.top - end.height / 2;
    return 'translate(' + (start.left - end.left) + 'px,' + y + 'px) scale(' + start.width / width() + ')';
  }

  function readerPose() {
    return 'translate(' + (active().phone ? -width() / 2 : 0) + 'px,0px) scale(1)';
  }

  function fold(closing) {
    const motion = (node, start, end) => play(node, closing ? [end, start] : [start, end], 580);
    if (active().phone) return [motion(jacket, { opacity: 1 }, { opacity: 0 })];
    return [
      motion(lid, { transform: 'rotateY(180deg)' }, { transform: 'rotateY(12deg)' }),
      motion(right, { transform: 'rotateY(0deg)' }, { transform: 'rotateY(-12deg)' }),
      motion(spine, { opacity: 0 }, { opacity: .56 })
    ];
  }

  async function openBook(button) {
    if (busy || reader.open) return;
    busy = true;
    sound();
    source = button;
    page = 0;
    reader.classList.toggle('phone-mode', Boolean(active().phone));
    find('#album-title').textContent = active().name;
    paintColors(book, active());
    render();
    jacket = makeCover(active(), false);
    lid.append(jacket);
    lid.style.transform = 'rotateY(180deg)';
    spine.style.opacity = '0';
    book.style.transform = '';
    reader.showModal();
    source.style.visibility = 'hidden';

    const end = readerPose();
    const fly = [
      play(book, [{ transform: shelfPose() }, { transform: end }], 410),
      play(veil, [{ opacity: 0 }, { opacity: 1 }], 410)
    ];
    try {
      await finish(fly);
      book.style.transform = end;
      cancel(fly);
      openMotions = fold(false);
      await finish(openMotions);
      reader.classList.add('ready');
      close.focus({ preventScroll: true });
    } finally {
      busy = false;
    }
  }

  async function closeBook() {
    if (busy || !reader.open) return;
    busy = true;
    sound();
    reader.classList.remove('ready');
    const shut = fold(true);
    cancel(openMotions);
    openMotions = [];
    let fly = [];
    try {
      await finish(shut);
      book.style.transform = '';
      fly = [
        play(book, [{ transform: readerPose() }, { transform: shelfPose() }], 410),
        play(veil, [{ opacity: 1 }, { opacity: 0 }], 410)
      ];
      await finish(fly);
    } finally {
      reader.close();
      cancel([...shut, ...fly]);
      jacket.remove();
      source.style.visibility = '';
      source.focus({ preventScroll: true });
      busy = false;
    }
  }

  async function turn(direction) {
    const step = active().phone ? 1 : 2;
    const target = page + step * direction;
    if (busy || !reader.open || detail.open || target < 0 || target >= active().pages.length) return;
    if (!active().phone) sound(true);
    if (active().phone || reduced.matches) {
      page = target;
      render();
      return;
    }

    busy = true;
    const forward = direction > 0;
    const sheet = document.createElement('div');
    sheet.className = 'paper-turn';
    sheet.setAttribute('aria-hidden', 'true');
    sheet.style[forward ? 'left' : 'right'] = '0';
    sheet.style.transformOrigin = forward ? 'left center' : 'right center';
    const front = document.createElement('div');
    front.className = 'album-leaf';
    const back = document.createElement('div');
    back.className = 'album-leaf back';
    paintLeaf(front, page + (forward ? 1 : 0));
    paintLeaf(back, target + (forward ? 0 : 1));
    sheet.append(front, back);
    book.append(sheet);
    paintLeaf(forward ? right : left, target + (forward ? 1 : 0));

    const pageWidth = width();
    const frames = Array.from({ length: 41 }, (_, i) => {
      const progress = i / 40;
      const angle = 12 + 156 * progress;
      const lift = Math.sin(Math.PI * progress);
      const drift = direction * pageWidth * Math.cos(angle * Math.PI / 180) * lift;
      // 最後一幀兩道投影都已淡到零，才移除翻動中的紙。
      const fade = i === 40 ? 0 : lift ** 1.6;
      return { angle, drift, fade };
    });
    const motions = [
      play(sheet, frames.map(({ angle, fade }) => ({
        transform: 'rotateY(' + (-direction * angle) + 'deg)',
        '--paper-shade': String(.72 * fade)
      })), 1120),
      play(shadow, frames.map(({ drift, fade }) => ({
        transform: 'translateX(' + drift * .58 + 'px)', opacity: .88 * fade
      })), 1120),
      play(spine, frames.map(({ drift, fade }) => ({
        transform: 'translateX(' + drift * .18 + 'px)', opacity: .56 + .25 * fade
      })), 1120)
    ];
    try {
      await finish(motions);
    } finally {
      page = target;
      render();
      sheet.remove();
      cancel(motions);
      busy = false;
    }
  }

  function swipe(node, callback) {
    let start;
    node.addEventListener('touchstart', event => {
      const touch = event.touches[0];
      start = [touch.clientX, touch.clientY];
    }, { passive: true });
    node.addEventListener('touchcancel', () => { start = null; });
    node.addEventListener('touchend', event => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const x = touch.clientX - start[0];
      const y = touch.clientY - start[1];
      start = null;
      if (Math.abs(x) > 32 && Math.abs(x) > Math.abs(y)) callback(x < 0 ? 1 : -1);
    });
  }

  function showDetail(leaf, offset) {
    leaf.addEventListener('click', () => {
      if (busy) return;
      const number = page + offset();
      find('#detail-title').textContent = active().pages[number];
      showArt(detail.querySelector('.art-frame'), number);
      detail.showModal();
    });
  }

  let lastWheel = -Infinity;
  track.addEventListener('wheel', event => {
    if (event.ctrlKey) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    const now = performance.now();
    if (now - lastWheel < 420) return;
    event.preventDefault();
    lastWheel = now;
    select(index + Math.sign(delta), Math.sign(delta));
  }, { passive: false });

  track.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    select(index + direction, direction);
    track.focus({ preventScroll: true });
  });

  swipe(track, direction => select(index + direction, direction));
  swipe(book, turn);
  showDetail(left, () => 0);
  showDetail(right, () => active().phone ? 0 : 1);
  reader.addEventListener('cancel', event => { event.preventDefault(); closeBook(); });
  close.addEventListener('click', closeBook);
  prev.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  select(0);
})();
