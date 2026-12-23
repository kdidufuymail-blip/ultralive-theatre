// Theatre pages A4-71 — A4-78, imported from Figma / Page 4.
(() => {
  const page = document.querySelector('#theaters-page');
  const asset = 'assets/figma-theaters/';
  const theaters = [
    { key:'tyuz', name:'Пермский театр юного зрителя', description:'Государственное краевое бюджетное учреждение культуры', titleBox:[754,166,244], descriptionWidth:689, shows:[['baba-yaga','«Как Баба-Яга сына женила»']] },
    { key:'opera', name:'Театр оперы и балета', description:'Пермский театр оперы и балета имени П. И. Чайковского', titleBox:[632,166,244], descriptionWidth:519, shows:[['handel','«Гендель-гала»']] },
    { key:'teatr-teatr', name:'Театр-Театр', description:'Пермский академический театр драмы', titleBox:[514,83,319], descriptionWidth:454, shows:[['little','«Когда я снова стану маленьким»'],['tipa-ya','«Типа я (твой молодежный театр)»']] },
    { key:'puppets', name:'Пермский театр кукол', description:'репертуарный стационарный театр', titleBox:[572,166,244], descriptionWidth:552, shows:[] },
    { key:'u-mosta', name:'Театр «У Моста»', description:'Пермский мистический театр', titleBox:[724,83,326], descriptionWidth:472, shows:[['tevye','«Тевье-молочник»']] },
    { key:'panfilov', name:'Балет Евгения Панфилова', description:'авторский театр современной хореографии', titleBox:[666,166,244], descriptionWidth:477, shows:[['romeo','«Ромео и Джульетта»']] },
    { key:'actor-house', name:'Дом актёра', description:'резиденция театрального сообщества Пермского края', titleBox:[517,83,328], descriptionWidth:435, shows:[['station','«Станционный смотритель»']] },
    { key:'karabaska', name:'Карабаска', description:'частный кукольный театр, гастролирующая труппа', titleBox:[521,83,340], descriptionWidth:505, shows:[['christmas','«Ночь перед Рождеством»']] }
  ];
  const el = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value) node.textContent = value;
    return node;
  };
  function img(file, alt, lazy = true) {
    const node = el('img');
    node.src = asset + file;
    node.alt = alt;
    node.decoding = 'async';
    if (lazy) node.loading = 'lazy';
    return node;
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const svgNS = 'http://www.w3.org/2000/svg';
  function arrow(direction, trackId) {
    const button = el('button','home-news__arrow home-news__arrow--'+(direction < 0 ? 'prev' : 'next'));
    button.type = 'button';
    button.setAttribute('aria-label', direction < 0 ? 'Предыдущий спектакль' : 'Следующий спектакль');
    button.setAttribute('aria-controls',trackId);
    const svg = document.createElementNS(svgNS,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('fill','none');
    svg.setAttribute('aria-hidden','true');
    const path = document.createElementNS(svgNS,'path');
    path.setAttribute('d',direction < 0 ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7');
    path.setAttribute('stroke','currentColor');
    path.setAttribute('stroke-width','2');
    path.setAttribute('stroke-linecap','round');
    path.setAttribute('stroke-linejoin','round');
    svg.append(path);
    button.append(svg);
    return button;
  }
  function createCarousel(theater) {
    const carousel = el('div','theater-panel__carousel');
    carousel.setAttribute('role','region');
    carousel.setAttribute('aria-label','Спектакли: '+theater.name);
    const row = el('div','theater-panel__shows');
    row.id = 'theater-shows-'+theater.key;
    const rail = el('div','theater-panel__rail');
    row.append(rail);
    const prev = arrow(-1,row.id);
    const next = arrow(1,row.id);
    const slotCount = Math.max(5,theater.shows.length);
    const cards = Array.from({length:slotCount},(_,i) => {
      const show = theater.shows[i];
      if (!show) {
        const placeholder = el('div','theater-show theater-show--placeholder');
        placeholder.append(el('span','theater-show__visual','Здесь будет спектакль'));
        return placeholder;
      }
      const card = el('button','theater-show');
      card.type = 'button';
      const visual = el('span','theater-show__visual');
      const photo = el('img');
      // Use the clean, high-resolution catalog photo, not the framed Figma thumbnail.
      photo.src = 'assets/figma-catalog/'+show[0]+'.png';
      photo.alt = '';
      photo.loading = 'lazy';
      photo.decoding = 'async';
      photo.draggable = false;
      visual.append(photo);
      card.append(visual,el('span','theater-show__name',show[1]));
      card.addEventListener('click',() => {
        if (performance.now() >= suppressClickUntil) document.dispatchEvent(new CustomEvent('theatre:open-show',{detail:show[0]}));
      });
      return card;
    });
    let active = 0, moving = false, pending = 0, inView = false, timer = 0, gesture = null, suppressClickUntil = 0;
    const wrap = index => (index % slotCount + slotCount) % slotCount;
    function render() {
      rail.replaceChildren(...Array.from({length:5},(_,i) => cards[wrap(active+i)]));
    }
    async function step(direction) {
      if (page.hidden) return;
      if (moving) { pending = direction; return; }
      const focusedCard = rail.contains(document.activeElement) ? document.activeElement : null;
      const update = () => {
        active = wrap(active + direction);
        render();
        if (focusedCard?.isConnected) focusedCard.focus({preventScroll:true});
        else if (focusedCard) (direction < 0 ? prev : next).focus({preventScroll:true});
      };
      if (reducedMotion.matches || typeof rail.animate !== 'function') { update(); return; }
      const slot = rail.firstElementChild.getBoundingClientRect().width + parseFloat(getComputedStyle(rail).columnGap || '0');
      if (!slot) { update(); return; }
      moving = true;
      // Move one continuous six-card strip rather than instantly swapping cards.
      // The extra card travels into view while the outgoing card remains visible.
      const incoming = cards[wrap(active + (direction > 0 ? 5 : -1))].cloneNode(true);
      incoming.inert = true;
      incoming.setAttribute('aria-hidden','true');
      incoming.querySelectorAll('img').forEach(image => {image.loading = 'eager';});
      if (direction > 0) rail.append(incoming);
      else rail.prepend(incoming);
      const animation = rail.animate([
        {transform:`translate3d(${direction > 0 ? 0 : -slot}px,0,0)`},
        {transform:`translate3d(${direction > 0 ? -slot : 0}px,0,0)`}
      ],{duration:1000,easing:'cubic-bezier(.32,.08,.2,1)',fill:'both'});
      let timeout;
      await Promise.race([
        animation.finished.catch(() => {}),
        new Promise(resolve => {timeout = setTimeout(resolve,1150);})
      ]);
      clearTimeout(timeout);
      // Rebase at the exact same visible position after the slide finishes.
      update();
      animation.cancel();
      moving = false;
      const queued = pending;
      pending = 0;
      if (queued) step(queued);
    }
    function scheduleAuto() {
      clearTimeout(timer);
      if (!inView || page.hidden || document.hidden || reducedMotion.matches || carousel.matches(':hover') || carousel.querySelector(':focus-visible')) return;
      timer = setTimeout(() => { if (!moving) step(1); scheduleAuto(); },3000);
    }
    const manual = direction => { step(direction); scheduleAuto(); };
    prev.addEventListener('click',() => manual(-1));
    next.addEventListener('click',() => manual(1));
    carousel.addEventListener('keydown',event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      manual(event.key === 'ArrowLeft' ? -1 : 1);
    });
    row.addEventListener('pointerdown',event => {
      if (event.isPrimary && event.button === 0) gesture = {id:event.pointerId,x:event.clientX,y:event.clientY};
    });
    window.addEventListener('pointerup',event => {
      if (!gesture || event.pointerId !== gesture.id) return;
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      gesture = null;
      if (Math.abs(dx)<48 || Math.abs(dx)<Math.abs(dy)*1.3) return;
      suppressClickUntil = performance.now()+350;
      manual(dx < 0 ? 1 : -1);
    });
    row.addEventListener('pointercancel',() => {gesture = null;});
    row.addEventListener('dragstart',event => event.preventDefault());
    carousel.addEventListener('pointerenter',() => clearTimeout(timer));
    carousel.addEventListener('pointerleave',scheduleAuto);
    carousel.addEventListener('focusin',scheduleAuto);
    carousel.addEventListener('focusout',() => setTimeout(scheduleAuto,0));
    document.addEventListener('visibilitychange',scheduleAuto);
    reducedMotion.addEventListener?.('change',scheduleAuto);
    carousel.append(row,prev,next);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {inView = entries[0].intersectionRatio >= .35; scheduleAuto();},{threshold:.35}).observe(carousel);
    } else {inView = true; scheduleAuto();}
    render();
    return carousel;
  }
  function createPanel(theater, index) {
    const panel = el('section','theater-panel');
    panel.id = 'theater-' + theater.key;
    panel.dataset.theater = theater.key;
    panel.setAttribute('aria-labelledby',panel.id+'-title');
    const [width,height,y] = theater.titleBox;
    panel.style.setProperty('--title-width',width);
    panel.style.setProperty('--title-height',height);
    panel.style.setProperty('--title-top',y-85);
    panel.style.setProperty('--description-width',theater.descriptionWidth);
    const photo = el('div','theater-panel__photo');
    photo.append(img(theater.key+'.png',theater.name,index !== 0));
    const title = el('h2','theater-panel__title');
    title.id = panel.id+'-title';
    title.append(img(theater.key+'-title.png',theater.name,index !== 0));
    const description = el('p','theater-panel__description',theater.description);
    panel.append(photo,title,description,createCarousel(theater));
    return panel;
  }
  page.append(...theaters.map(createPanel));
})();
