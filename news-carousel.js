(() => {
  const section = document.querySelector('#news-section');
  if (!section) return;

  const shows = window.theatreShows.filter(show => show.newsOrder).sort((a,b) => a.newsOrder-b.newsOrder);
  if (!shows.length) return;
  const asset = name => 'assets/figma-catalog/' + name;
  const cleanTitle = show => show.title.replace(/\s+/g, ' ');
  const featured = section.querySelector('.home-news__featured');
  const feature = section.querySelector('.home-news__feature');
  const access = section.querySelector('.home-news__access');
  const more = section.querySelector('.home-news__more');
  const description = section.querySelector('.home-news__description');
  const heading = description.querySelector('h3');
  const summary = description.querySelector('.home-news__summary');
  const price = description.querySelector('.home-news__price');
  const carousel = section.querySelector('.home-news__carousel');
  const track = carousel.querySelector('.home-news__shows');
  const prev = carousel.querySelector('.home-news__arrow--prev');
  const next = carousel.querySelector('.home-news__arrow--next');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = index => (index + shows.length) % shows.length;
  const visibleCount = Math.min(5, shows.length - 1);
  const easing = 'cubic-bezier(.32,.08,.2,1)';
  const flightDuration = 860;
  const slideDuration = 740;
  const imageCache = new Map();
  let active = 0;
  let moving = false;
  let movingTarget = null;
  let pending = null;
  let gesture = null;
  let suppressClickUntil = 0;
  let autoTimer = 0;
  let inView = false;
  let firstEntrance = true;

  function prepareImage(index) {
    const url = asset(shows[wrap(index)].image);
    if (!imageCache.has(url)) {
      const image = new Image();
      image.decoding = 'async';
      image.src = url;
      imageCache.set(url, { image, ready: image.decode ? image.decode().catch(() => {}) : Promise.resolve() });
    }
    return imageCache.get(url).ready;
  }

  const cards = shows.map((show, index) => {
    const card = document.createElement('div');
    card.className = 'home-news__card';
    card.dataset.index = String(index);
    const button = document.createElement('button');
    button.className = 'home-news__card-select';
    button.type = 'button';
    button.setAttribute('aria-label', 'Показать в новинках ' + cleanTitle(show));
    const image = document.createElement('img');
    image.src = show.thumbnail ? 'assets/figma-home/' + show.thumbnail : asset(show.image);
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.draggable = false;
    const title = document.createElement('span');
    title.textContent = cleanTitle(show);
    button.append(image, title);
    const moreButton=document.createElement('button');
    moreButton.type='button';moreButton.className='home-cta home-news__thumb-more';moreButton.textContent='Подробнее';
    moreButton.setAttribute('aria-label','Подробнее о спектакле '+cleanTitle(show));
    card.append(button,moreButton);
    return card;
  });

  function render() {
    const show = shows[active];
    featured.src = asset(show.image);
    featured.alt = 'Сцена из спектакля ' + cleanTitle(show);
    heading.textContent = show.title;
    summary.textContent = show.description || '';
    summary.hidden = !show.description;
    price.textContent = show.price ? show.price + ' ₽' : '';
    price.hidden = !show.price;
    track.replaceChildren(...Array.from({ length: visibleCount }, (_, i) => cards[wrap(active + i + 1)]));
    prev.hidden = next.hidden = shows.length < 2;
    // Keep the neighbours decoded so the moving photo never flashes white.
    if (shows.length > 1) { prepareImage(active + 1); prepareImage(active - 1); }
  }

  function ghost(source, rect, sectionRect, zIndex) {
    const photo = document.createElement('img');
    photo.className = 'home-news__flight';
    photo.src = source;
    photo.alt = '';
    photo.setAttribute('aria-hidden', 'true');
    Object.assign(photo.style, {
      left: (rect.left - sectionRect.left) + 'px',
      top: (rect.top - sectionRect.top) + 'px',
      width: rect.width + 'px',
      height: rect.height + 'px',
      borderRadius: getComputedStyle(featured).borderRadius,
      zIndex: String(zIndex),
    });
    section.append(photo);
    return photo;
  }

  async function select(index, direction = 1) {
    index = wrap(index);
    if (moving) {
      pending = { index, direction };
      return;
    }
    if (index === active) return;
    const focusWasInTrack = track.contains(document.activeElement);
    if (reducedMotion.matches || typeof featured.animate !== 'function') {
      active = index;
      render();
      if (focusWasInTrack) track.querySelector('.home-news__card-select')?.focus({ preventScroll: true });
      return;
    }

    moving = true;
    movingTarget = index;
    await prepareImage(index);
    const sectionRect = section.getBoundingClientRect();
    const target = featured.getBoundingClientRect();
    const oldImage = featured.currentSrc || featured.src;
    const chosen = cards[index].parentElement === track ? cards[index].querySelector('img') : null;
    const source = chosen?.getBoundingClientRect();
    const oldRects = new Map(Array.from(track.children, card => [card, card.getBoundingClientRect()]));
    const ghosts = [];
    const animations = [];
    try {
      const canFly = source?.width > 0 && target.width > 0;
      // Keep the old image beneath the flying card until the new one arrives.
      if (target.width > 0) {
        const outgoing = ghost(oldImage, target, sectionRect, 3);
        ghosts.push(outgoing);
        if (canFly) {
          animations.push(outgoing.animate([
            { filter: 'brightness(1)' },
            { filter: 'brightness(.88)' },
            { filter: 'brightness(.88)' }
          ], { duration: flightDuration, easing, fill: 'both' }));
        } else {
          animations.push(outgoing.animate([{ opacity: 1 }, { opacity: 0 }],
            { duration: 680, easing, fill: 'both' }));
        }
      }

      const oldDescription = description.cloneNode(true);
      oldDescription.querySelector('.home-cta')?.remove();
      oldDescription.removeAttribute('aria-live');
      oldDescription.setAttribute('aria-hidden', 'true');
      oldDescription.classList.add('home-news__description--outgoing');
      section.append(oldDescription);
      ghosts.push(oldDescription);
      animations.push(oldDescription.animate([
        { opacity: 1, transform: 'translateX(0)' },
        { opacity: 0, transform: `translateX(${-12 * direction}px)` }
      ], { duration: 300, easing, fill: 'both' }));
      active = index;
      render();

      if (canFly) {
        const incoming = ghost(asset(shows[active].image), target, sectionRect, 4);
        ghosts.push(incoming);
        featured.style.opacity = '0';
        const sx = source.width / target.width;
        const sy = source.height / target.height;
        const dx = source.left - target.left;
        const dy = source.top - target.top;
        const sourceRadius = parseFloat(getComputedStyle(chosen).borderRadius) || 0;
        const targetRadius = getComputedStyle(featured).borderRadius;
        animations.push(incoming.animate([
          { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, borderRadius: `${sourceRadius / sx}px / ${sourceRadius / sy}px` },
          { transform: 'translate(0,0) scale(1)', borderRadius: targetRadius }
        ], { duration: flightDuration, easing, fill: 'both' }));
      }

      for (const card of track.children) {
        const after = card.getBoundingClientRect();
        const before = oldRects.get(card);
        const slot = after.width + parseFloat(getComputedStyle(track).columnGap || '0');
        const delta = before ? before.left - after.left : slot * direction;
        // Nearby cards slide into their old neighbour's slot. Cards that
        // wrap around the end enter from the corresponding edge instead.
        const offset = Math.abs(delta) <= slot * 1.5 ? delta : slot * direction;
        animations.push(card.animate([
          { transform: `translateX(${offset}px)`, opacity: before && Math.abs(delta) <= slot * 1.5 ? 1 : 0 },
          { transform: 'translateX(0)', opacity: 1 }
        ], { duration: slideDuration, easing, fill: 'both' }));
      }
      // Stagger the new copy slightly; the catalog button remains stationary.
      [heading, summary, price].forEach((item, i) => {
        animations.push(item.animate([
          { opacity: 0, transform: `translateX(${16 * direction}px)` },
          { opacity: 1, transform: 'translateX(0)' }
        ], { duration: 540, delay: 150 + i * 55, easing, fill: 'both' }));
      });
      if (focusWasInTrack) track.querySelector('.home-news__card-select')?.focus({ preventScroll: true });
      let timeout;
      await Promise.race([Promise.allSettled(animations.map(animation => animation.finished)),new Promise(resolve=>{timeout=setTimeout(resolve,1100);})]);
      clearTimeout(timeout);
    } finally {
      featured.style.opacity = '';
      animations.forEach(animation => animation.cancel());
      ghosts.forEach(photo => photo.remove());
      moving = false;
      movingTarget = null;
      const queued = pending;
      pending = null;
      if (queued) select(queued.index, queued.direction);
    }
  }

  function step(direction) {
    const from = pending?.index ?? movingTarget ?? active;
    select(wrap(from + direction), direction);
  }

  function scheduleAuto() {
    clearTimeout(autoTimer);
    if (!inView || document.hidden || shows.length < 2 || reducedMotion.matches) return;
    if(firstEntrance){firstEntrance=false;step(1);}
    if (feature.matches(':hover') || carousel.matches(':hover') || feature.querySelector(':focus-visible') || carousel.querySelector(':focus-visible')) return;
    autoTimer = setTimeout(() => {
      if (!moving) step(1);
      scheduleAuto();
    }, 5000);
  }
  function manualStep(direction) { step(direction); scheduleAuto(); }
  prev.addEventListener('click', () => manualStep(-1));
  next.addEventListener('click', () => manualStep(1));
  track.addEventListener('click', event => {
    const card = event.target.closest('.home-news__card');
    if (!card || performance.now()<suppressClickUntil) return;
    if(event.target.closest('.home-news__thumb-more')){document.dispatchEvent(new CustomEvent('theatre:open-show',{detail:shows[Number(card.dataset.index)].id}));return;}
    select(Number(card.dataset.index)); scheduleAuto();
  });
  carousel.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    manualStep(event.key === 'ArrowLeft' ? -1 : 1);
  });

  track.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  window.addEventListener('pointerup', event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    gesture = null;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    suppressClickUntil = performance.now() + 350;
    manualStep(dx < 0 ? 1 : -1);
  });
  track.addEventListener('pointercancel', () => { gesture = null; });
  track.addEventListener('dragstart', event => event.preventDefault());
  more.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('theatre:open-show',{detail:shows[active].id})));
  access.addEventListener('click', () => {
    if(window.theatreAccount?.signedIn) window.theatreAccount.preview(shows[active].id);
    else document.dispatchEvent(new CustomEvent('theatre:auth-open'));
  });
  document.addEventListener('theatre:account-changed',()=>{access.textContent=window.theatreAccount?.signedIn?'Смотреть спектакль':'Получить доступ';});
  for (const target of [feature, carousel]) {
    target.addEventListener('pointerenter', () => clearTimeout(autoTimer));
    target.addEventListener('pointerleave', scheduleAuto);
    target.addEventListener('focusin', scheduleAuto);
    target.addEventListener('focusout', () => setTimeout(scheduleAuto, 0));
  }
  document.addEventListener('visibilitychange', scheduleAuto);
  reducedMotion.addEventListener?.('change', scheduleAuto);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      inView = entries[0].intersectionRatio >= .55;
      scheduleAuto();
    }, { threshold:.55 }).observe(section);
  } else { inView = true; scheduleAuto(); }
  render();
})();
