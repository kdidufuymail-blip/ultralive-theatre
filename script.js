(() => {
  const track = document.querySelector('#stage-track');
  const stage = document.querySelector('.stage');
  const video = document.querySelector('#intro-video');
  const header = document.querySelector('#site-header');
  const homePage = document.querySelector('#home-page');
  const catalogPage = document.querySelector('#catalog-page');
  let currentPage = 'home';
  let resumeVideoOnHome = false;
  let videoStarted = false;
  const profileTrigger = header.querySelector('#profile-trigger');
  const profileMenu = header.querySelector('#profile-menu');
  const profile = profileTrigger.closest('.profile');
  let profileCloseTimer = 0;
  const headerItems = [...header.querySelectorAll('[data-page]')];
  const curtainLayer = stage.querySelector('.curtains');
  const renderVelvet = createVelvet(stage);
  const renderTassels = createTassels(stage);
  const cue = document.querySelector('#open-cue');
  const controls = document.querySelector('#video-controls');
  const toggle = document.querySelector('#sound-toggle');
  const volume = document.querySelector('#volume-slider');
  const replay = document.querySelector('#replay');
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  // Rendered progress gently catches up to the native scroll position.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RESPONSE_MS = 115;
  const SETTLE_EPSILON = .00035;
  let progress = 0;
  let targetProgress = 0;
  let lastFrameTime = null;
  let hemProgress = 0;
  let foldsProgress = 0;
  let renderFrame = 0;
  let playToken = 0;
  let lastAudibleVolume = .65;
  let lastVelocity = 0;
  let railKick = 0;
  let measuredOpening = 1;
  let trackTop = 0;
  // Two damped modes for each leaf: a heavy hem and a quicker travelling fold.
  const fabric = [-1, 1].map(side => ({side, hem: 0, hemSpeed: 0, wave: 0, waveSpeed: 0}));

  function fabricMotion(dt, previous) {
    const seconds = dt / 1000;
    const velocity = clamp((progress - previous) / seconds, -2.4, 2.4);
    const impulse = velocity - lastVelocity + railKick;
    railKick = 0;
    lastVelocity = velocity;
    const envelope = Math.min(1, progress / .23, (1 - progress) / .21);
    const steps = Math.max(1, Math.ceil(seconds * 120));
    const step = seconds / steps;
    let active = false;
    const motion = fabric.map(body => {
      if (reducedMotion.matches || progress === 0 || progress === 1) {
        body.hem = body.hemSpeed = body.wave = body.waveSpeed = 0;
        return [0, 0];
      }
      // An accelerating rail pulls the upper fabric first; the weight below
      // briefly trails, crosses equilibrium, and settles without moving the rail.
      const omega = body.side < 0 ? 7.6 : 8.7;
      const waveOmega = body.side < 0 ? 12.6 : 14.4;
      body.hemSpeed += impulse * (body.side < 0 ? .44 : .38);
      body.waveSpeed += impulse * (body.side < 0 ? .42 : .48);
      for (let i=0; i<steps; i++) {
        body.hemSpeed += (-omega*omega*body.hem - 4.9*body.hemSpeed)*step;
        body.hem = clamp(body.hem+body.hemSpeed*step, -.065, .065);
        body.waveSpeed += (-waveOmega*waveOmega*body.wave - 6.9*body.waveSpeed)*step;
        body.wave = clamp(body.wave+body.waveSpeed*step, -.052, .052);
      }
      if (Math.abs(body.hem)+Math.abs(body.hemSpeed)/omega < .00024) body.hem = body.hemSpeed = 0;
      if (Math.abs(body.wave)+Math.abs(body.waveSpeed)/waveOmega < .00024) body.wave = body.waveSpeed = 0;
      active ||= Boolean(body.hem || body.hemSpeed || body.wave || body.waveSpeed);
      return [body.hem*envelope, body.wave*envelope];
    });
    return {motion, active};
  }

  history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  if (video) video.muted = true;
  if (video) video.volume = lastAudibleVolume;

  function updateSound() {
    if (!video) return;
    const level = video.muted ? 0 : video.volume;
    if (video.volume > 0) lastAudibleVolume = video.volume;
    volume.value = String(Math.round(level * 100));
    volume.style.setProperty('--volume-level', `${Math.round(level * 100)}%`);
    toggle.setAttribute('aria-pressed', String(!video.muted));
    const text = video.muted ? 'Включить звук' : 'Выключить звук';
    toggle.setAttribute('aria-label', text);
    toggle.title = text;
  }
  function setReplayLabel(text) {
    replay.setAttribute('aria-label', text);
    replay.title = text;
  }
  function playVideo() {
    if (!video) return;
    const token = ++playToken;
    videoStarted = true;
    replay.hidden = true;
    video.play().then(() => {
      if (currentPage !== 'home' || (token !== playToken && progress === 0)) video.pause();
    }).catch(() => {
      if (token !== playToken || progress === 0 || currentPage !== 'home') return;
      replay.hidden = false;
      setReplayLabel('Воспроизвести видео');
    });
  }
  function closeVideo() {
    if (!video) return;
    ++playToken;
    video.pause();
    // Keep the frame and playback position for the next opening.
    replay.hidden = !video.ended;
    if (video.ended) setReplayLabel('Повторить видео');
  }
  function scrollDistance() {
    return Math.max(1, track.offsetHeight - stage.offsetHeight);
  }
  function openingDistance() {
    const distance = scrollDistance();
    return Math.max(1, distance - Math.min(140, distance * .12));
  }
  function measureTrack() {
    if (currentPage !== 'home') return;
    trackTop = window.scrollY + track.getBoundingClientRect().top;
    measuredOpening = openingDistance();
  }
  function setProfileOpen(open, restoreFocus = false) {
    clearTimeout(profileCloseTimer);
    profileTrigger.setAttribute('aria-expanded', String(open));
    profileMenu.dataset.open = String(open);
    profileMenu.inert = !open;
    if (restoreFocus && !header.inert) profileTrigger.focus();
  }
  function openAuth() {
    setProfileOpen(false);
    profileTrigger.focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('theatre:auth-open'));
  }
  function showCatalog() {
    if (currentPage !== 'catalog') {
      currentPage = 'catalog';
      resumeVideoOnHome = Boolean(video && !video.paused && !video.ended);
      ++playToken;
      video?.pause();
      cancelAnimationFrame(renderFrame);
      renderFrame = 0;
      lastFrameTime = null;
      if (!header.classList.contains('is-fixed')) {
        document.body.prepend(header);
        header.classList.add('is-fixed');
      }
      header.inert = false;
      homePage.hidden = true;
      catalogPage.hidden = false;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function showHome(section = null) {
    const fromCatalog = currentPage === 'catalog';
    if (fromCatalog) {
      catalogPage.hidden = true;
      homePage.hidden = false;
      currentPage = 'home';
      progress = targetProgress = hemProgress = foldsProgress = 1;
      stage.classList.remove('is-closed');
      stage.classList.add('is-open');
      stage.style.setProperty('--curtain-progress', '1');
      controls.hidden = !video;
      measureTrack();
      if (resumeVideoOnHome && !video.ended) playVideo();
      resumeVideoOnHome = false;
    }
    const top = section
      ? window.scrollY + section.getBoundingClientRect().top - header.getBoundingClientRect().height
      : window.scrollY + track.getBoundingClientRect().top + Math.ceil(openingDistance());
    window.scrollTo({ top, behavior: fromCatalog || reducedMotion.matches ? 'auto' : 'smooth' });
    if (fromCatalog) requestScrollRender();
  }
  profileTrigger.addEventListener('click', () => {
    openAuth();
  });
  profile.addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && !header.inert && !document.querySelector('#auth-dialog').open) setProfileOpen(true);
  });
  profile.addEventListener('pointerleave', () => {
    profileCloseTimer = setTimeout(() => {
      if (!profileMenu.contains(document.activeElement)) setProfileOpen(false);
    }, 180);
  });
  profile.addEventListener('focusout', event => {
    if (!profile.contains(event.relatedTarget) && !profile.matches(':hover')) setProfileOpen(false);
  });
  profileTrigger.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setProfileOpen(true);
      profileMenu.querySelector('button').focus();
    }
  });
  headerItems.forEach(item => item.addEventListener('click', () => {
    if (item.dataset.page === 'profile') {
      profileTrigger.focus();
      openAuth();
      return;
    }
    headerItems.forEach(other => {
      if (other.dataset.page === item.dataset.page) other.setAttribute('aria-current', 'page');
      else other.removeAttribute('aria-current');
    });
    setProfileOpen(false, profileMenu.contains(item));
    if (item.dataset.page === 'home') {
      showHome();
    } else if (item.dataset.page === 'catalog') {
      showCatalog();
    } else if (item.dataset.page === 'about') {
      showHome(document.getElementById('about-section'));
    }
  }));
  document.querySelectorAll('[data-footer-page], [data-page-link]').forEach(button => button.addEventListener('click', () => {
    headerItems.find(item => item.dataset.page === (button.dataset.pageLink || button.dataset.footerPage))?.click();
  }));
  document.addEventListener('click', event => {
    if (!event.target.closest('.profile')) setProfileOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && profileTrigger.getAttribute('aria-expanded') === 'true') {
      setProfileOpen(false, true);
    }
  });
  function syncHeader() {
    // Keep the header under the curtain while it is moving, then move the same
    // element outside the sticky stage so it stays pinned on the entire page.
    const pastStage = targetProgress === 1 && window.scrollY - trackTop > measuredOpening + 140;
    const fixed = progress === 1 || pastStage;
    if (fixed !== header.classList.contains('is-fixed')) {
      if (fixed) document.body.prepend(header);
      else {
        setProfileOpen(false);
        stage.insertBefore(header, curtainLayer);
      }
      header.classList.toggle('is-fixed', fixed);
    }
    header.inert = !fixed;
  }
  function renderScroll(now) {
    renderFrame = 0;
    if (currentPage !== 'home') return;
    const previous = progress;
    const dt = lastFrameTime === null ? 1000 / 60 : clamp(now - lastFrameTime, 1, 64);
    lastFrameTime = now;
    // Frame-rate-independent easing: heavy fabric starts promptly, then softly settles.
    // No overshoot or autoplay: a new scroll target replaces the former one immediately.
    const weight = reducedMotion.matches ? 1 : 1 - Math.exp(-dt / RESPONSE_MS);
    progress += (targetProgress - progress) * weight;
    if (Math.abs(targetProgress - progress) <= SETTLE_EPSILON) progress = targetProgress;
    stage.style.setProperty('--curtain-progress', String(progress));
    stage.classList.toggle('is-closed', progress === 0);
    stage.classList.toggle('is-open', progress === 1);
    syncHeader();
    controls.hidden = !video || progress === 0;
    cue.disabled = progress !== 0;
    if (video && previous === 0 && progress > 0 && !video.ended) playVideo();
    if (previous > 0 && progress === 0) closeVideo();
    // Keep the displacement bounded on fast jumps to either end of the track.
    hemProgress += (progress - hemProgress) * (reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 125));
    // The compressed pleats settle more slowly than the leading hem.
    foldsProgress += (progress - foldsProgress) * (reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 245));
    if (progress === 0 || progress === 1 || Math.abs(hemProgress - progress) < SETTLE_EPSILON) hemProgress = progress;
    if (progress === 0 || progress === 1 || Math.abs(foldsProgress - progress) < SETTLE_EPSILON) foldsProgress = progress;
    const lagLimit = Math.min(.018, progress * .14, (1 - progress) * .20);
    const foldLimit = Math.min(.027, progress * .12, (1 - progress) * .20);
    const lag = clamp((progress - hemProgress) * .38, -lagLimit, lagLimit);
    const folds = clamp((progress - foldsProgress) * .34, -foldLimit, foldLimit);
    const {motion, active} = fabricMotion(dt, previous);
    renderVelvet(progress, lag, folds, motion);
    const swinging = renderTassels(progress, lag, dt / 1000, reducedMotion.matches, motion);
    if (active || swinging || progress !== targetProgress || progress !== hemProgress || progress !== foldsProgress) renderFrame = requestAnimationFrame(renderScroll);
    else lastFrameTime = null;
  }
  function requestScrollRender(force = false) {
    if (currentPage !== 'home') return;
    // Leave a short pinned interval after the reveal so the last folds can settle.
    const nextTarget = clamp((window.scrollY - trackTop) / measuredOpening, 0, 1);
    // Once the curtains have settled, scrolling through the rest of the site
    // must not start another animation frame or touch the curtain canvases.
    if (!force && nextTarget === targetProgress) return;
    // Let a sharp scroll gesture tug the fabric before the eased carrier catches up.
    if (!reducedMotion.matches) railKick = clamp(railKick + (nextTarget - targetProgress)*4.0, -1.15, 1.15);
    targetProgress = nextTarget;
    if (!renderFrame) renderFrame = requestAnimationFrame(renderScroll);
  }
  window.addEventListener('scroll', () => requestScrollRender(), { passive: true });
  window.addEventListener('resize', () => {
    measureTrack();
    requestScrollRender(true);
  }, { passive: true });
  // Some browsers suspend muted offscreen media. Resume the same video on
  // re-entry if that happened, but never restart a completed video.
  if (video && 'IntersectionObserver' in window) {
    const videoObserver = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && currentPage === 'home' &&
          progress > 0 && videoStarted && video.paused && !video.ended) playVideo();
    }, { threshold: .01 });
    videoObserver.observe(stage);
  }
  // Clicking the cue is equivalent to one short scroll, never a full automatic reveal.
  cue.addEventListener('click', () => window.scrollBy({ top: scrollDistance() * .12, behavior: 'auto' }));
  if (video) {
  toggle.addEventListener('click', () => {
    if (video.muted || video.volume === 0) {
      if (video.volume === 0) video.volume = lastAudibleVolume;
      video.muted = false;
    } else video.muted = true;
    updateSound();
    if (video.paused && !video.ended && progress > 0) playVideo();
  });
  volume.addEventListener('input', () => {
    const level = Number(volume.value) / 100;
    video.volume = level;
    video.muted = level === 0;
    updateSound();
    if (level > 0 && video.paused && !video.ended && progress > 0) playVideo();
  });
  video.addEventListener('volumechange', updateSound);
  video.addEventListener('ended', () => {
    setReplayLabel('Повторить видео');
    replay.hidden = false;
  });
  replay.addEventListener('click', () => {
    video.currentTime = 0;
    playVideo();
  });
  }
  updateSound();
  measureTrack();
  requestScrollRender(true);
})();


