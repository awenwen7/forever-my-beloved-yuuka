(() => {
  const OPEN_DURATION = 860;
  const PAGE_TURN_DURATION = 1050;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const desktop = matchMedia('(min-width: 800px)');

  const volumes = {
    spring: ['春の色', '小さな花', '春のスケッチ', 'ふたりの絵'],
    winter: ['冬の空', '冬のスケッチ', 'あたたかい日', '冬の思い出'],
    birthday: ['誕生日のイラスト', '誕生日のプレゼント', 'バースデーカード', '誕生日の記録'],
    anniversary: ['記念日のイラスト', '記念日の贈りもの', 'ふたりのカード', '記念日の記録'],
    phone: ['ふたりで描いた絵', 'スマホのお絵描き', '小さなスケッチ', 'ふたりの作品']
  };

  // 依序填入手機畫冊的圖片路徑，留空會顯示白頁。
  const phoneImages = ['', '', '', ''];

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
  let ignoreCoverClickUntil = 0;
  let cover = null;
  let titles = [];
  let page = 0;
  let activeSheet = null;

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
      onSwipe(dx < 0 ? 1 : -1);
    }, { passive: true });

    element.addEventListener('touchcancel', () => {
      start = null;
    });
  }

  function slideTo(index, animate = true) {
    const direction = Math.sign(index - selectedAlbum);

    if (index < 0 || index >= covers.length) {
      if (animate) springBack(carousel, -18 * direction);
      return;
    }

    selectedAlbum = index;

    const count = desktop.matches ? 3 : 1;
    const first = Math.max(
      0,
      Math.min(index - Math.floor(count / 2), covers.length - count)
    );

    covers.forEach((button, i) => {
      button.parentElement.hidden = i < first || i >= first + count;
    });

    dots.forEach((dot, i) => {
      dot.setAttribute('aria-current', String(i === index));
    });

    if (animate && direction) {
      springBack(carousel, 24 * direction);
    }
  }

  previousAlbum.disabled = false;
  nextAlbum.disabled = false;

  previousAlbum.addEventListener('click', () => slideTo(selectedAlbum - 1));
  nextAlbum.addEventListener('click', () => slideTo(selectedAlbum + 1));

  dots.forEach((dot, index) => {
    dot.addEventListener('click', () => slideTo(index));
  });

  bindSwipe(carousel, direction => {
    ignoreCoverClickUntil = performance.now() + 350;
    slideTo(selectedAlbum + direction);
  });

  desktop.addEventListener('change', () => slideTo(selectedAlbum, false));
  slideTo(0, false);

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

    leaves.forEach((leaf, offset) => {
      setTitle(leaf, offset < count ? titles[page + offset] : undefined);
    });

    prev.disabled = page === 0;
    next.disabled = page + count >= titles.length;

    const first = page + 1;
    const last = Math.min(page + count, titles.length);
    const range = first === last ? String(first) : `${first}–${last}`;
    position.textContent = `${range} / ${titles.length}`;
  }

  function turn(direction) {
    const isPhone = cover?.dataset.volume === 'phone';
    const target = page + (isPhone ? 1 : 2) * direction;

    if (activeSheet || target < 0 || target >= titles.length) return;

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
    const pieces = 26;
    const tilt = Number(getComputedStyle(book).getPropertyValue('--tilt'));
    const step = width / pieces;

    const sheet = document.createElement('div');
    sheet.className = 'turn-sheet';
    sheet.setAttribute('aria-hidden', 'true');

    const shadow = document.createElement('div');
    shadow.className = 'turn-shadow';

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

    book.append(shadow, sheet);
    activeSheet = sheet;
    setTitle(leaves[outgoing], titles[target + outgoing]);

    const start = performance.now();

    function animate(now) {
      if (activeSheet !== sheet) {
        shadow.remove();
        return;
      }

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

      shadow.style.left = `calc(${x}px - 8%)`;
      shadow.style.opacity = bend;

      if (time < 1) {
        requestAnimationFrame(animate);
        return;
      }

      sheet.remove();
      shadow.remove();
      activeSheet = null;
      page = target;
      render();
    }

    animate(start);
  }

  function openBook(button) {
    const album = volumes[button.dataset.volume];
    if (!album) return;

    const origin = button.getBoundingClientRect();
    const padding = getComputedStyle(button).padding;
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

    if (isPhone || reducedMotion.matches || !button.animate) {
      if (isPhone) springBack(book, 18);
      volumeTitle.focus({ preventScroll: true });
      return;
    }

    const target = leaves[1].getBoundingClientRect();
    const movingCover = button.cloneNode(true);

    movingCover.classList.add('opening-cover');
    movingCover.setAttribute('aria-hidden', 'true');
    movingCover.tabIndex = -1;

    Object.assign(movingCover.style, {
      left: `${origin.left}px`,
      top: `${origin.top}px`,
      width: `${origin.width}px`,
      height: `${origin.height}px`,
      padding
    });

    document.body.append(movingCover);
    reader.inert = true;

    const travel = `translate(${target.left - origin.left}px, ${target.top - origin.top}px)`;

    const opening = movingCover.animate([
      { transform: 'translate(0, 0)', opacity: 1, offset: 0 },
      { transform: travel, opacity: 1, offset: .4 },
      { transform: `${travel} perspective(800px) rotateY(-80deg)`, opacity: 1, offset: .75 },
      { transform: `${travel} perspective(800px) rotateY(-150deg)`, opacity: 0, offset: 1 }
    ], {
      duration: OPEN_DURATION,
      easing: 'cubic-bezier(.23,.65,.29,1)'
    });

    const reveal = book.animate([
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: .22 },
      { opacity: 1, offset: .69 },
      { opacity: 1, offset: 1 }
    ], { duration: OPEN_DURATION });

    opening.finished.catch(() => {}).finally(() => {
      movingCover.remove();
      reveal.cancel();
      reader.inert = false;

      if (!reader.hidden) {
        volumeTitle.focus({ preventScroll: true });
      }
    });
  }

  function returnToShelf(restoreFocus = true) {
    activeSheet?.remove();
    activeSheet = null;
    reader.hidden = true;
    shelf.hidden = false;

    if (!cover) return;

    slideTo(covers.indexOf(cover), false);
    if (restoreFocus) cover.focus({ preventScroll: true });
  }

  covers.forEach(button => {
    button.addEventListener('click', event => {
      if (event.detail === 0 || performance.now() >= ignoreCoverClickUntil) {
        openBook(button);
      }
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

  bindSwipe(book, direction => {
    ignoreCoverClickUntil = performance.now() + 350;
    turn(direction);
  });

  leaves.forEach((leaf, offset) => {
    leaf.addEventListener('click', event => {
      if (activeSheet) return;
      if (event.detail !== 0 && performance.now() < ignoreCoverClickUntil) return;

      const title = titles[page + offset];
      if (!title) return;

      reading.querySelector('h2').textContent = title;
      showArtwork(reading.querySelector('.artwork'), title);

      const from = leaf.getBoundingClientRect();
      reading.showModal();

      if (!reducedMotion.matches && reading.animate) {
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
      }
    });
  });

  // 主分類和兩個送禮方向。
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
      giftPanels[i].hidden = i !== index;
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
