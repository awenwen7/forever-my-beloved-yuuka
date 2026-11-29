(() => {
  const OPEN_DURATION = 860;
  const PAGE_TURN_DURATION = 1050;

  const volumes = {
    spring: ['春の色', '小さな花', '春のスケッチ', 'ふたりの絵'],
    winter: ['冬の空', '冬のスケッチ', 'あたたかい日', '冬の思い出'],
    birthday: ['誕生日のイラスト', '誕生日のプレゼント', 'バースデーカード', '誕生日の記録'],
    anniversary: ['記念日のイラスト', '記念日の贈りもの', 'ふたりのカード', '記念日の記録'],
    phone: ['ふたりで描いた絵', 'スマホのお絵描き', '小さなスケッチ', 'ふたりの作品']
  };

  // 依序填入手機畫冊的四頁圖片路徑，留空會顯示白頁。
  const phoneImages = ['', '', '', ''];

  const shelf = document.querySelector('.shelf');
  const reader = document.querySelector('.reader');
  const reading = document.querySelector('.reading');
  const volumeTitle = document.getElementById('volume-title');
  const closeBook = document.getElementById('close-book');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const book = document.querySelector('.book');
  const leaves = [...book.querySelectorAll('.leaf')];
  const prev = document.getElementById('prev');
  const next = document.getElementById('next');
  const position = document.getElementById('position');
  let cover = null;
  let titles = [];
  let page = 0;
  let activeSheet = null;

  function showArtwork(frame, title) {
    const path = cover?.dataset.volume === 'phone'
      ? phoneImages[volumes.phone.indexOf(title)]
      : '';

    frame.replaceChildren();
    if (!path) return;

    const image = document.createElement('img');
    image.src = path;
    image.alt = '';
    frame.append(image);
  }

  function setTitle(leaf, title) {
    leaf.querySelector('.caption').textContent = title ?? '';
    showArtwork(leaf.querySelector('.artwork'), title);
  }

  function render() {
    leaves.forEach((leaf, offset) => setTitle(leaf, titles[page + offset]));
    prev.disabled = page === 0;
    next.disabled = page + 2 >= titles.length;
    position.textContent =
      (page + 1) + '–' + Math.min(page + 2, titles.length) + ' / ' + titles.length;
  }

  function turn(direction) {
    const target = page + 2 * direction;
    if (activeSheet || target < 0 || target >= titles.length) return;

    if (reducedMotion.matches) {
      page = target;
      render();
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
      strip.style.width = step + .35 + 'px';

      const frontOffset = direction > 0 ? index * step : width - (index + 1) * step;
      const backOffset = width - frontOffset - step;

      for (const [reverse, offset] of [[false, frontOffset], [true, backOffset]]) {
        const face = document.createElement('div');
        face.className = reverse ? 'paper-face reverse' : 'paper-face';

        const leaf = leaves[reverse ? incoming : outgoing].cloneNode(true);
        leaf.tabIndex = -1;
        leaf.style.width = width + 'px';
        leaf.style.left = -offset + 'px';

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

      const t = Math.min(1, (now - start) / PAGE_TURN_DURATION);
      const progress = t * t * (3 - 2 * t);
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

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        sheet.remove();
        shadow.remove();
        activeSheet = null;
        page = target;
        render();
      }
    }

    animate(start);
  }

  const carousel = shelf.querySelector('.volumes');
  const covers = [...carousel.querySelectorAll('.cover')];
  const dots = [...shelf.querySelectorAll('.album-dot')];
  const previousAlbum = document.getElementById('previous-album');
  const nextAlbum = document.getElementById('next-album');
  let selectedAlbum = 0;
  let swipeStart;
  let ignoreCoverClickUntil = 0;

  function slideTo(index) {
    if (index < 0 || index >= covers.length) return;

    selectedAlbum = index;
    covers.forEach((button, i) => {
      button.parentElement.hidden = i !== index;
    });
    dots.forEach((dot, i) => {
      dot.setAttribute('aria-current', String(i === index));
    });

    previousAlbum.disabled = index === 0;
    nextAlbum.disabled = index === covers.length - 1;
  }

  previousAlbum.addEventListener('click', () => slideTo(selectedAlbum - 1));
  nextAlbum.addEventListener('click', () => slideTo(selectedAlbum + 1));
  dots.forEach((dot, index) => dot.addEventListener('click', () => slideTo(index)));

  carousel.addEventListener('touchstart', event => {
    swipeStart = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });

  carousel.addEventListener('touchend', event => {
    if (!swipeStart) return;

    const end = event.changedTouches[0];
    const dx = end.clientX - swipeStart.clientX;
    const dy = end.clientY - swipeStart.clientY;
    swipeStart = null;

    if (Math.abs(dx) < 45 || Math.abs(dx) <= Math.abs(dy)) return;

    ignoreCoverClickUntil = performance.now() + 350;
    slideTo(selectedAlbum + (dx < 0 ? 1 : -1));
  }, { passive: true });

  carousel.addEventListener('touchcancel', () => {
    swipeStart = null;
  });

  slideTo(0);

  function openBook(button) {
    const origin = button.getBoundingClientRect();
    const padding = getComputedStyle(button).padding;

    cover = button;
    titles = volumes[button.dataset.volume];
    volumeTitle.textContent = button.textContent.trim();
    book.style.setProperty('--cover', button.style.getPropertyValue('--cover'));
    page = 0;
    render();
    shelf.hidden = true;
    reader.hidden = false;

    if (reducedMotion.matches || !button.animate) {
      volumeTitle.focus({ preventScroll: true });
      return;
    }

    const target = leaves[1].getBoundingClientRect();
    const movingCover = button.cloneNode(true);
    movingCover.classList.add('opening-cover');
    movingCover.setAttribute('aria-hidden', 'true');
    movingCover.tabIndex = -1;

    Object.assign(movingCover.style, {
      left: origin.left + 'px',
      top: origin.top + 'px',
      width: origin.width + 'px',
      height: origin.height + 'px',
      padding
    });

    document.body.append(movingCover);
    reader.inert = true;

    const travel = `translate(${target.left - origin.left}px, ${target.top - origin.top}px)`;
    const opening = movingCover.animate([
      { transform: 'translate(0, 0)', opacity: 1, offset: 0 },
      { transform: travel, opacity: 1, offset: .4 },
      { transform: travel + ' perspective(800px) rotateY(-80deg)', opacity: 1, offset: .75 },
      { transform: travel + ' perspective(800px) rotateY(-150deg)', opacity: 0, offset: 1 }
    ], { duration: OPEN_DURATION, easing: 'cubic-bezier(.23,.65,.29,1)' });

    book.animate([
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: .22 },
      { opacity: 1, offset: .69 },
      { opacity: 1, offset: 1 }
    ], { duration: OPEN_DURATION });

    opening.finished.catch(() => {}).finally(() => {
      movingCover.remove();
      reader.inert = false;
      volumeTitle.focus({ preventScroll: true });
    });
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
      button.style.setProperty('--cover-image', 'url(' + JSON.stringify(image.src) + ')');
      button.classList.add('has-cover-image');
    }, { once: true });

    image.src = path;
  });

  closeBook.addEventListener('click', () => {
    activeSheet?.remove();
    activeSheet = null;
    reader.hidden = true;
    shelf.hidden = false;
    slideTo(covers.indexOf(cover));
    cover.focus({ preventScroll: true });
  });

  leaves.forEach((leaf, offset) => {
    leaf.addEventListener('click', () => {
      if (activeSheet) return;

      const title = titles[page + offset];
      reading.querySelector('h2').textContent = title;
      showArtwork(reading.querySelector('.artwork'), title);

      const from = leaf.getBoundingClientRect();
      reading.showModal();

      if (!reducedMotion.matches) {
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

  prev.addEventListener('click', () => turn(-1));
  next.addEventListener('click', () => turn(1));
})();
