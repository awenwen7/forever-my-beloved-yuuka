(() => {
  const bgm = document.getElementById('bgm');
  const bgmToggle = document.getElementById('bgm-toggle');

  if (bgm && bgmToggle) {
    const syncBgm = () => {
      bgmToggle.setAttribute('aria-pressed', String(!bgm.paused && !bgm.error));
    };

    ['play', 'pause', 'ended', 'error'].forEach(event => {
      bgm.addEventListener(event, syncBgm);
    });

    bgmToggle.addEventListener('click', async () => {
      if (bgm.paused) {
        try {
          await bgm.play();
        } catch {
          syncBgm();
        }
      } else {
        bgm.pause();
      }
    });

    syncBgm();
  }

  const albums = [
    {
      name: '春のスケッチ',
      label: 'Spring',
      cover: 'images/illustrations/notebook01.webp',
      colors: ['#c5d4dc', '#c6d7e1', '#d9875f', '#e5eee3', '#8b5136'],
      pages: ['春の色', '小さな花', '春のスケッチ', 'ふたりの絵']
    },
    {
      name: '誕生日',
      label: 'Birthday',
      cover: 'images/illustrations/notebook02.webp',
      colors: ['#e4a273', '#9b6446', '#6c8c76', '#f5e5d4', '#366e68'],
      pages: ['誕生日のイラスト', '誕生日のプレゼント', 'バースデーカード', '誕生日の記録']
    },
    {
      name: '冬のスケッチ',
      label: 'Winter',
      cover: 'images/illustrations/notebook03.webp',
      colors: ['#96b9b9', '#5c7d7b', '#bb795b', '#e1eeee', '#8e513d'],
      pages: ['冬の空', '冬のスケッチ', 'あたたかい日', '冬の思い出']
    },
    {
      name: '記念日',
      label: 'Anniversary',
      cover: 'images/illustrations/notebook04.webp',
      colors: ['#c3a77f', '#6a7176', '#78979a', '#f0e8d7', '#536e61'],
      pages: ['記念日のイラスト', '記念日の贈りもの', 'ふたりのカード', '記念日の記録']
    },
    {
      name: 'スマホの絵',
      label: 'Our drawings',
      phone: true,
      colors: ['#96b9b9', '#39524d', '#c3a77f', '#e1efeb', '#367673'],
      pages: ['ふたりで描いた絵', 'スマホのお絵描き', '小さなスケッチ', 'ふたりの作品']
    }
  ];

  // 可在各本畫冊的資料中加入 cover: 'images/cover.webp'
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
  const compactShelf = matchMedia('(max-width: 620px)');

  let index = 0;
  let page = 0;
  let busy = false;
  let source;
  let jacket;
  let openMotions = [];
  let audio;

  const active = () => albums[index];
  const width = () => right.offsetWidth;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const wrapped = value => ((value % albums.length) + albums.length) % albums.length;

  const play = (node, frames, duration, easing = 'cubic-bezier(.36,0,.26,1)') =>
    node.animate(frames, {
      duration: reduced.matches ? 0 : duration,
      easing,
      fill: 'both'
    });

  const finish = motions => Promise.all(motions.map(motion => motion.finished));
  const cancel = motions => motions.forEach(motion => motion.cancel());

  function paintColors(node, item) {
    ['cloth', 'edge', 'ribbon', 'wash', 'accent'].forEach((name, i) => {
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

        if (!item.phone) {
      const filenames = [
        'notebook01.webp',
        'notebook02.webp',
        'notebook03.webp',
        'notebook04.webp'
      ];

      const filename = filenames[albums.indexOf(item)];

      if (filename) {
        const image = document.createElement('img');
        image.alt = '';
        image.draggable = false;
        image.style.cssText = `
          position: absolute;
          inset: 0;
          z-index: 1;
          width: 100%;
          height: 100%;
          object-fit: cover;
          border-radius: inherit;
          pointer-events: none;
        `;

        image.addEventListener('load', () => {
          cover.append(image);
          label.style.visibility = 'hidden';
        }, { once: true });

        image.src = 'images/illustrations/' + filename;
      }
    }

    return cover;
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
    leaf.innerHTML = `
      <span class="leaf-title"></span>
      <span class="art-frame"></span>
      <small class="leaf-number"></small>
    `;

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

    const visiblePages = step === 1 ? page + 1 : `${page + 1}–${page + 2}`;
    find('#page-number').textContent = `${visiblePages} / ${active().pages.length}`;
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

      noise.onended = () => {
        noise.disconnect();
        filter.disconnect();
        gain.disconnect();
      };

      noise.start();
    } else {
      const tone = audio.createOscillator();
      tone.frequency.setValueAtTime(575, time);
      tone.frequency.exponentialRampToValueAtTime(270, time + .12);
      gain.gain.setValueAtTime(.17, time);
      gain.gain.exponentialRampToValueAtTime(.001, time + .12);
      tone.connect(gain);

      tone.onended = () => {
        tone.disconnect();
        gain.disconnect();
      };

      tone.start();
      tone.stop(time + .13);
    }
  }

  function shelfPose() {
    const start = source.getBoundingClientRect();
    const end = book.getBoundingClientRect();
    const x = start.left - end.left;
    const y = start.top + start.height / 2 - end.top - end.height / 2;
    return `translate(${x}px, ${y}px) scale(${start.width / width()})`;
  }

  function readerPose() {
    const x = active().phone ? -width() / 2 : 0;
    return `translate(${x}px, 0px) scale(1)`;
  }

  function fold(closing) {
    const motion = (node, start, end) =>
      play(node, closing ? [end, start] : [start, end], 580);

    if (active().phone) {
      return [motion(jacket, { opacity: 1 }, { opacity: 0 })];
    }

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

    if (busy || !reader.open || detail.open || target < 0 || target >= active().pages.length) {
      return;
    }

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

      // 紙面陰影和投影先淡到透明，再移除翻動中的紙。
      const fade = i === 40 ? 0 : lift ** 1.6;
      return { angle, drift, fade };
    });

    const motions = [
      play(sheet, frames.map(({ angle, fade }) => ({
        transform: `rotateY(${-direction * angle}deg)`,
        '--paper-shade': String(.72 * fade)
      })), 1120),

      play(shadow, frames.map(({ drift, fade }) => ({
        transform: `translateX(${drift * .58}px)`,
        opacity: .88 * fade
      })), 1120),

      play(spine, frames.map(({ drift, fade }) => ({
        transform: `translateX(${drift * .18}px)`,
        opacity: .56 + .25 * fade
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

    node.addEventListener('touchcancel', () => {
      start = null;
    });

    node.addEventListener('touchend', event => {
      if (!start) return;

      const touch = event.changedTouches[0];
      const x = touch.clientX - start[0];
      const y = touch.clientY - start[1];
      start = null;

      if (Math.abs(x) > 32 && Math.abs(x) > Math.abs(y)) {
        callback(x < 0 ? 1 : -1);
      }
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

  let offset = 0;
  let spring = 0;
  let wheelTimer = 0;
  let wheelStart = 0;
  let themedIndex = -1;
  let drag;
  let ignoreClickUntil = 0;

  const slots = albums.map((item, id) => {
    const slot = document.createElement('figure');
    slot.className = 'album-slot';

    const cover = makeCover(item, true);
    const caption = document.createElement('figcaption');
    caption.textContent = item.name;

    cover.addEventListener('click', () => {
      if (performance.now() < ignoreClickUntil || spring || wheelTimer) return;

      const distance = relativeIndex(id);
      if (!distance) openBook(cover);
      else if (Math.abs(distance) === 1) settleShelf(-distance);
    });

    slot.append(cover, caption);
    track.append(slot);
    return { slot, cover };
  });

  function relativeIndex(id, movement = 0) {
    const half = albums.length / 2;
    return wrapped(id - index + movement + half) - half;
  }

  function stepWidth() {
    return Math.max(1, track.clientWidth * (compactShelf.matches ? .335 : .32));
  }

  function paintShelf() {
    const step = stepWidth();
    const nearest = wrapped(index - Math.round(offset));

    if (nearest !== themedIndex) {
      themedIndex = nearest;
      paintColors(document.body, albums[nearest]);
    }

    slots.forEach(({ slot }, id) => {
      const position = relativeIndex(id, offset);
      const distance = Math.abs(position);
      const focus = clamp(1 - distance, 0, 1);
      const sideScale = compactShelf.matches ? .66 : .79;
      const scale = sideScale + (1 - sideScale) * focus;
      const visible = clamp((1.72 - distance) / .42, 0, 1);

      slot.style.transform =
        `translate3d(calc(-50% + ${position * step}px), 0, 0) scale(${scale})`;
      slot.style.opacity = String((.86 + .14 * focus) * visible);
      slot.style.zIndex = String(Math.round(focus * 10));
      slot.style.pointerEvents = visible > .55 ? '' : 'none';
    });
  }

  function syncShelf() {
    slots.forEach(({ slot, cover }, id) => {
      const visible = Math.abs(relativeIndex(id)) <= 1;

      if (!visible && document.activeElement === cover) {
        track.focus({ preventScroll: true });
      }

      slot.setAttribute('aria-hidden', String(!visible));
      cover.tabIndex = visible ? 0 : -1;

      if (id === index) cover.setAttribute('aria-current', 'true');
      else cover.removeAttribute('aria-current');
    });

    paintShelf();
  }

  function settleShelf(target, releaseSpeed = 0) {
    cancelAnimationFrame(spring);
    spring = 0;

    const finishSettling = () => {
      index = wrapped(index - target);
      offset = 0;
      spring = 0;
      syncShelf();
    };

    if (reduced.matches) {
      finishSettling();
      return;
    }

    let velocity = clamp(releaseSpeed, -7, 7);
    let last = performance.now();

    function tick(now) {
      const dt = clamp((now - last) / 1000, .001, .025);
      last = now;

      velocity += ((target - offset) * 170 - velocity * 21) * dt;
      offset += velocity * dt;

      if (Math.abs(target - offset) < .002 && Math.abs(velocity) < .025) {
        finishSettling();
        return;
      }

      paintShelf();
      spring = requestAnimationFrame(tick);
    }

    spring = requestAnimationFrame(tick);
  }

  track.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || reader.open) return;

    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      speed: 0,
      moving: false
    };
  });

  track.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;

    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;

    if (!drag.moving) {
      if (Math.abs(y) > 9 && Math.abs(y) > Math.abs(x)) {
        drag = null;
        return;
      }

      if (Math.abs(x) < 8 || Math.abs(x) <= Math.abs(y)) return;

      cancelAnimationFrame(spring);
      spring = 0;
      clearTimeout(wheelTimer);
      wheelTimer = 0;

      drag.startOffset = offset;
      drag.moving = true;
      track.setPointerCapture(event.pointerId);
      track.classList.add('is-dragging');
    }

    const step = stepWidth();
    const dt = Math.max(8, event.timeStamp - drag.lastTime);
    const currentSpeed = (event.clientX - drag.lastX) * 1000 / (step * dt);

    drag.speed = .35 * drag.speed + .65 * currentSpeed;
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    offset = drag.startOffset + x / step;

    if (!reduced.matches) paintShelf();
  });

  function releaseDrag(event) {
    if (drag?.id !== event.pointerId) return;

    const { moving, speed, lastTime, startOffset } = drag;
    drag = null;
    if (!moving) return;

    track.classList.remove('is-dragging');
    ignoreClickUntil = performance.now() + 320;

    const velocity = event.timeStamp - lastTime > 85 ? 0 : speed;
    const projected = offset + clamp(velocity * .17, -1.4, 1.4);
    const base = Math.round(startOffset);
    const travel = projected - base;
    const steps = Math.abs(travel) < .33
      ? 0
      : Math.sign(travel) * Math.max(1, Math.round(Math.abs(travel)));

    const target = event.type === 'pointercancel'
      ? Math.round(offset)
      : base + steps;

    settleShelf(target, velocity);
  }

  track.addEventListener('pointerup', releaseDrag);
  track.addEventListener('pointercancel', releaseDrag);
  track.addEventListener('lostpointercapture', releaseDrag);

  track.addEventListener('wheel', event => {
    if (event.ctrlKey || drag?.moving || reader.open) return;

    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    if (!horizontal && !event.target.closest('.album-cover')) return;

    const delta = horizontal ? event.deltaX : event.deltaY;
    if (!delta) return;

    event.preventDefault();
    cancelAnimationFrame(spring);
    spring = 0;

    const step = stepWidth();
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? step : 1;

    if (!wheelTimer) wheelStart = offset;
    offset -= delta * unit / step * .86;
    if (!reduced.matches) paintShelf();

    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => {
      const distance = offset - wheelStart;
      const target = Math.round(offset);
      wheelTimer = 0;

      settleShelf(target === Math.round(wheelStart) && Math.abs(distance) > .18
        ? target + Math.sign(distance)
        : target);
    }, 110);
  }, { passive: false });

  track.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;

    event.preventDefault();
    if (drag?.moving || wheelTimer) return;

    const step = event.key === 'ArrowRight' ? -1 : 1;
    settleShelf(Math.round(offset) + step);
    track.focus({ preventScroll: true });
  });

  new ResizeObserver(syncShelf).observe(track);
  compactShelf.addEventListener('change', syncShelf);

  swipe(book, turn);
  showDetail(left, () => 0);
  showDetail(right, () => active().phone ? 0 : 1);

  reader.addEventListener('cancel', event => {
    event.preventDefault();
    closeBook();
  });

  close.addEventListener('click', closeBook);
  prev.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));

  syncShelf();
})();
