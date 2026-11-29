(() => {
  const OPEN_DURATION = 860;
  const PAGE_TURN_DURATION = 1050;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const compactAlbumView = matchMedia('(max-width: 799px)');

  const volumes = {
    spring: ['春の色', '小さな花', '春のスケッチ', 'ふたりの絵'],
    birthday: ['誕生日のイラスト', '誕生日のプレゼント', 'バースデーカード', '誕生日の記録'],
    winter: ['冬の空', '冬のスケッチ', 'あたたかい日', '冬の思い出'],
    anniversary: ['記念日のイラスト', '記念日の贈りもの', 'ふたりのカード', '記念日の記録'],
    phone: ['ふたりで描いた絵', 'スマホのお絵描き', '小さなスケッチ', 'ふたりの作品']
  };

  // 把手機插圖的路徑依序填進這四格。
  const phoneImages = ['', '', '', ''];

  const albumThemes = {
    spring: ['#f4f6ed', '#e7ecdd', '#465b42'],
    birthday: ['#fff8e8', '#f3e6bd', '#654e32'],
    winter: ['#eef5f8', '#dce8f0', '#3e5769'],
    anniversary: ['#fff3ed', '#f1dfd6', '#6b4d44'],
    phone: ['#f5f0fa', '#e6ddf2', '#584a6d']
  };

  const shelf = document.querySelector('.shelf');
  const carousel = shelf.querySelector('.volumes');
  const covers = [...carousel.querySelectorAll('.cover')];
  const dots = [...shelf.querySelectorAll('.album-dot')];
  const previousAlbum = document.getElementById('previous-album');
  const nextAlbum = document.getElementById('next-album');

  const reader = document.querySelector('.reader');
  const reading = document.querySelector('.reading');
  const book = reader.querySelector('.book');
  const leaves = [...book.querySelectorAll('.leaf')];
  const volumeTitle = document.getElementById('volume-title');
  const closeBook = document.getElementById('close-book');
  const prev = document.getElementById('prev');
  const next = document.getElementById('next');
  const position = document.getElementById('position');

  let selectedAlbum = 0;
  let ignoreTapUntil = 0;
  let cover = null;
  let titles = [];
  let page = 0;
  let activeTurn = null;
  let openingAnimations = [];
  let audioContext;

  // 點擊音效。想要更小聲，可以降低 CLICK_VOLUME。
  const CLICK_VOLUME = .055;

  function playClick(opening) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass || CLICK_VOLUME <= 0) return;

    function playNote(start, frequency, duration, volume) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * .57, start + duration);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume, start + .009);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);

      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(start);
      oscillator.stop(start + duration);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    }

    function play() {
      const start = audioContext.currentTime + .006;
      playNote(start, opening ? 540 : 470, .105, CLICK_VOLUME);
      if (opening) {
        playNote(start + .055, 740, .12, CLICK_VOLUME * .6);
      }
    }

    try {
      audioContext ??= new AudioContextClass();
      if (audioContext.state === 'running') {
        play();
      } else {
        audioContext.resume().then(play).catch(() => {});
      }
    } catch {
      // 音效無法播放時，按鈕仍可操作。
    }
  }

  function isSwipeClick(event) {
    return event.detail !== 0 && performance.now() < ignoreTapUntil;
  }

  document.addEventListener('click', event => {
    const control = event.target.closest?.('button, a[href], summary');
    if (!control || control.disabled || isSwipeClick(event)) return;

    const opening = covers[selectedAlbum] === control;
    playClick(opening);
  }, true);

  function springBack(element, offset) {
    if (reducedMotion.matches || !element.animate) return;

    element.getAnimations().forEach(animation => animation.cancel());
    element.animate([
      { transform: `translateX(${offset}px)`, offset: 0 },
      { transform: `translateX(${-offset * .27}px)`, offset: .55 },
      { transform: `translateX(${offset * .09}px)`, offset: .78 },
      { transform: 'translateX(0)', offset: 1 }
    ], {
      duration: 460,
      easing: 'cubic-bezier(.22,.7,.3,1)'
    });
  }

  function bindSwipe(element, onSwipe) {
    let start = null;

    element.addEventListener('touchstart', event => {
      const touch = event.touches[0];
      start = event.touches.length === 1
        ? { x: touch.clientX, y: touch.clientY }
        : null;
    }, { passive: true });

    element.addEventListener('touchend', event => {
      const touch = event.changedTouches[0];
      if (!start || !touch) return;

      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      start = null;

      if (Math.abs(dx) < 35 || Math.abs(dx) <= Math.abs(dy)) return;

      ignoreTapUntil = performance.now() + 350;
      onSwipe(dx < 0 ? 1 : -1);
    }, { passive: true });

    element.addEventListener('touchcancel', () => {
      start = null;
    });
  }

  function slideTo(index) {
    const count = covers.length;
    if (!count) return;

    const direction = Math.sign(index - selectedAlbum);
    selectedAlbum = ((index % count) + count) % count;
    const half = Math.floor(count / 2);

    covers.forEach((button, i) => {
      const item = button.parentElement;
      const offset = ((i - selectedAlbum + half + count) % count) - half;

      item.hidden = false;
      item.dataset.position = String(offset);
      item.inert = compactAlbumView.matches ? offset !== 0 : Math.abs(offset) > 1;
    });

    dots.forEach((dot, i) => {
      dot.setAttribute('aria-current', String(i === selectedAlbum));
    });

    const theme = albumThemes[covers[selectedAlbum].dataset.volume];
    if (theme) {
      const [background, navigation, ink] = theme;
      document.body.style.setProperty('--album-bg', background);
      document.body.style.setProperty('--album-nav', navigation);
      document.body.style.setProperty('--album-ink', ink);
    }

    if (compactAlbumView.matches && direction) {
      springBack(carousel, 18 * direction);
    }
  }

  previousAlbum.disabled = false;
  nextAlbum.disabled = false;
  previousAlbum.addEventListener('click', () => slideTo(selectedAlbum - 1));
  nextAlbum.addEventListener('click', () => slideTo(selectedAlbum + 1));

  dots.forEach((dot, index) => {
    dot.addEventListener('click', () => slideTo(index));
  });

  bindSwipe(carousel, direction => slideTo(selectedAlbum + direction));
  compactAlbumView.addEventListener('change', () => slideTo(selectedAlbum));
  slideTo(0);

  function showArtwork(frame, title) {
    const path = cover?.dataset.volume === 'phone'
      ? phoneImages[volumes.phone.indexOf(title)]
      : '';

    frame.replaceChildren();
    if (!path) return;

    const image = document.createElement('img');
    image.src = path;
    image.alt = title ?? '';
    frame.append(image);
  }

  function setTitle(leaf, title) {
    leaf.querySelector('.caption').textContent = title ?? '';
    showArtwork(leaf.querySelector('.artwork'), title);
  }

  function render() {
    const count = cover?.dataset.volume === 'phone' ? 1 : 2;

    leaves.forEach((leaf, index) => {
      setTitle(leaf, index < count ? titles[page + index] : undefined);
    });

    prev.disabled = page === 0;
    next.disabled = page + count >= titles.length;

    const first = page + 1;
    const last = Math.min(page + count, titles.length);
    position.textContent = `${first === last ? first : `${first}–${last}`} / ${titles.length}`;
  }

  function turn(direction) {
    const isPhone = cover?.dataset.volume === 'phone';
    const target = page + (isPhone ? 1 : 2) * direction;

    if (activeTurn || target < 0 || target >= titles.length) return;

    if (isPhone || reducedMotion.matches) {
      page = target;
      render();
      if (isPhone) springBack(leaves[0], 16 * direction);
      return;
    }

    const outgoing = direction > 0 ? 1 : 0;
    const incoming = 1 - outgoing;
    const width = leaves[outgoing].offsetWidth;
    const hinge = leaves[0].offsetWidth;
    const bookWidth = hinge + leaves[1].offsetWidth;
    const shadowWidth = bookWidth * .18;
    const tilt = parseFloat(getComputedStyle(book).getPropertyValue('--tilt')) || 14;
    const pieces = 26;
    const step = width / pieces;

    const sheet = document.createElement('div');
    sheet.className = 'turn-sheet';
    sheet.setAttribute('aria-hidden', 'true');

    const shadow = document.createElement('div');
    shadow.className = 'turn-shadow';
    shadow.style.left = '0';
    shadow.style.opacity = '0';

    const strips = Array.from({ length: pieces }, (_, index) => {
      const strip = document.createElement('div');
      strip.className = 'paper-strip';
      strip.style.width = `${step + .35}px`;

      const frontOffset = direction > 0
        ? index * step
        : width - (index + 1) * step;
      const backOffset = width - frontOffset - step;

      for (const [reverse, offset] of [[false, frontOffset], [true, backOffset]]) {
        const face = document.createElement('div');
        face.className = reverse ? 'paper-face reverse' : 'paper-face';

        const leaf = leaves[reverse ? incoming : outgoing].cloneNode(true);
        leaf.tabIndex = -1;
        leaf.style.width = `${width}px`;
        leaf.style.left = `${-offset}px`;

        if (reverse) setTitle(leaf, titles[target + incoming]);

        face.append(leaf);
        strip.append(face);
      }

      sheet.append(strip);
      return strip;
    });

    const currentTurn = { sheet, shadow };
    activeTurn = currentTurn;
    book.append(shadow, sheet);
    setTitle(leaves[outgoing], titles[target + outgoing]);

    const start = performance.now();

    function animate(now) {
      if (activeTurn !== currentTurn) return;

      const time = Math.min(1, (now - start) / PAGE_TURN_DURATION);
      const progress = time * time * (3 - 2 * time);
      const bend = Math.sin(Math.PI * progress);
      let x = hinge;
      let z = 0;

      strips.forEach((strip, index) => {
        const angle = (
          tilt + (180 - 2 * tilt) * progress + 74 * bend * (index / pieces - .26)
        ) * Math.PI / 180;

        const dx = direction * step * Math.cos(angle);
        const dz = step * Math.sin(angle);
        const left = direction > 0 ? x : x + dx;
        const depth = direction > 0 ? z : z + dz;

        strip.style.transform =
          `translate3d(${left}px, 0, ${depth}px) rotateY(${-direction * angle}rad)`;
        strip.style.setProperty('--shade', .18 * bend * (index / pieces));

        x += dx;
        z += dz;
      });

      const shadowLeft = Math.max(
        0,
        Math.min(x - shadowWidth / 2, bookWidth - shadowWidth)
      );

      shadow.style.transform = `translateX(${shadowLeft}px)`;
      shadow.style.opacity = String(.82 * bend);

      if (time < 1) {
        requestAnimationFrame(animate);
        return;
      }

      sheet.remove();
      shadow.remove();
      activeTurn = null;
      page = target;
      render();
    }

    animate(start);
  }

  function openBook(button) {
    const album = volumes[button.dataset.volume];
    if (!album) return;

    const isPhone = button.dataset.volume === 'phone';
    cover = button;
    titles = album;
    page = 0;

    reader.classList.toggle('phone-reader', isPhone);
    volumeTitle.textContent = button.textContent.trim();
    book.style.setProperty('--cover', button.style.getPropertyValue('--cover'));

    render();
    shelf.hidden = true;
    reader.hidden = false;

    if (isPhone || reducedMotion.matches || !book.animate) {
      if (isPhone) springBack(book, 18);
      volumeTitle.focus({ preventScroll: true });
      return;
    }

    const tilt = parseFloat(getComputedStyle(book).getPropertyValue('--tilt')) || 14;
    const timing = {
      duration: OPEN_DURATION,
      easing: 'cubic-bezier(.25,.72,.24,1)'
    };

    reader.inert = true;

    const animations = leaves.map((leaf, index) => {
      const side = index === 0 ? 1 : -1;

      return leaf.animate([
        { transform: `rotateY(${side * 82}deg)`, opacity: .35 },
        { transform: `rotateY(${side * tilt}deg)`, opacity: 1 }
      ], timing);
    });

    animations.push(book.animate([
      { transform: 'scale(.94)', opacity: .6 },
      { transform: 'scale(1)', opacity: 1 }
    ], timing));

    openingAnimations = animations;

    Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (openingAnimations !== animations) return;

      openingAnimations = [];
      reader.inert = false;
      volumeTitle.focus({ preventScroll: true });
    });
  }

  function returnToShelf(restoreFocus = true) {
    openingAnimations.forEach(animation => animation.cancel());
    openingAnimations = [];
    reader.inert = false;

    activeTurn?.sheet.remove();
    activeTurn?.shadow.remove();
    activeTurn = null;

    reader.hidden = true;
    shelf.hidden = false;

    if (!cover) return;

    slideTo(covers.indexOf(cover));
    if (restoreFocus) cover.focus({ preventScroll: true });
  }

  covers.forEach((button, index) => {
    button.addEventListener('click', event => {
      if (isSwipeClick(event)) return;

      if (index !== selectedAlbum) {
        slideTo(index);
        return;
      }

      openBook(button);
    });

    const path = button.dataset.coverImage?.trim();
    if (!path) return;

    const image = new Image();
    image.addEventListener('load', () => {
      button.style.setProperty('--cover-image', `url(${JSON.stringify(image.src)})`);
      button.classList.add('has-cover-image');
    }, { once: true });
    image.src = path;
  });

  closeBook.addEventListener('click', () => returnToShelf());
  prev.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
  bindSwipe(book, turn);

  leaves.forEach((leaf, index) => {
    leaf.addEventListener('click', event => {
      if (activeTurn || isSwipeClick(event)) return;

      const title = titles[page + index];
      if (!title) return;

      reading.querySelector('h2').textContent = title;
      showArtwork(reading.querySelector('.artwork'), title);

      const from = leaf.getBoundingClientRect();
      reading.showModal();

      if (reducedMotion.matches || !reading.animate) return;

      const to = reading.getBoundingClientRect();
      const x = from.x + from.width / 2 - to.x - to.width / 2;
      const y = from.y + from.height / 2 - to.y - to.height / 2;

      reading.animate([
        {
          transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})`,
          opacity: .7
        },
        { transform: 'none', opacity: 1 }
      ], { duration: 300, easing: 'ease-out' });
    });
  });

  // 插畫、禮物及兩個送禮方向。
  const illustrationsButton = document.getElementById('show-illustrations');
  const giftsButton = document.getElementById('show-gifts');
  const giftCollection = document.getElementById('gift-collection');
  const giftSwipe = giftCollection?.querySelector('.gift-swipe');

  if (!illustrationsButton || !giftsButton || !giftSwipe) return;

  const giftTabs = [...giftCollection.querySelectorAll('.gift-tab')];
  const giftPanels = giftTabs.map(tab =>
    document.getElementById(tab.getAttribute('aria-controls'))
  );
  let selectedGift = 0;

  function showCollection(showGifts) {
    if (showGifts && !reader.hidden) returnToShelf(false);

    giftCollection.hidden = !showGifts;
    shelf.hidden = showGifts || !reader.hidden;
    illustrationsButton.setAttribute('aria-pressed', String(!showGifts));
    giftsButton.setAttribute('aria-pressed', String(showGifts));

    if (showGifts) {
      springBack(giftSwipe, 19);
    } else if (reader.hidden) {
      springBack(carousel, -19);
    }
  }

  function showGift(index) {
    const direction = Math.sign(index - selectedGift);

    if (index < 0 || index >= giftTabs.length) {
      springBack(giftSwipe, -18 * direction);
      return;
    }

    selectedGift = index;

    giftTabs.forEach((tab, i) => {
      tab.setAttribute('aria-pressed', String(i === index));
      if (giftPanels[i]) giftPanels[i].hidden = i !== index;
    });

    if (direction) springBack(giftSwipe, 24 * direction);
  }

  illustrationsButton.addEventListener('click', () => showCollection(false));
  giftsButton.addEventListener('click', () => showCollection(true));

  giftTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => showGift(index));
  });

  bindSwipe(giftSwipe, direction => showGift(selectedGift + direction));
})();
