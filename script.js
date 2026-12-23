(() => {
  const track = document.querySelector('#stage-track');
  const stage = document.querySelector('.stage');
  const video = document.querySelector('#intro-video');
  const header = document.querySelector('#site-header');
  const homePage = document.querySelector('#home-page');
  const catalogPage = document.querySelector('#catalog-page');
  const theatersPage = document.querySelector('#theaters-page');
  const accountPage = document.querySelector('#account-page');
  let currentPage = 'home';
  let resumeVideoOnHome = false;
  let videoStarted = false;
  const profileTrigger = header.querySelector('#profile-trigger');
  const profileMenu = header.querySelector('#profile-menu');
  const profile = profileTrigger.closest('.profile');
  let profileCloseTimer = 0;
  const headerItems = [...header.querySelectorAll('[data-page]')];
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
  const RESPONSE_MS = 128;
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
  let motionBlur = 0;
  let shutter = 0;
  // Match the source movie's cadence (intro.mp4 is 25fps). The scroll and
  // spring solver run at display rate, but the photographed cloth is exposed
  // with the movie, using a 40ms clock when frame callbacks are unavailable.
  const FILM_FRAME_MS = 40;
  let lastPaintTime = null, paintedProgress = -1, tasselsMoving = false;
  let videoFrameSerial = 0, paintedVideoFrame = -1, pendingVideoFrame = false;
  function watchFilmFrame() {
    if (!video || pendingVideoFrame || video.paused || !video.requestVideoFrameCallback) return;
    pendingVideoFrame = true;
    video.requestVideoFrameCallback(() => { pendingVideoFrame = false; videoFrameSerial++; });
  }
  function stageExposure(p, blur) {
    // Smoothly expand the light pool with the *rendered* opening, not wheel
    // events. Reverse scrolling therefore darkens the scene proportionally.
    const opening = clamp(p,0,1);
    const strength = reducedMotion.matches || opening===1 ? 0
      : clamp(.73*Math.pow(1-opening,.92) + blur*.065*(1-opening),0,.8);
    stage.style.setProperty('--stage-aperture-x', (11+opening*59).toFixed(2)+'%');
    stage.style.setProperty('--stage-aperture-y', (67+opening*38).toFixed(2)+'%');
    stage.style.setProperty('--stage-exposure', strength.toFixed(3));
    stage.style.setProperty('--stage-spill', (strength*.30).toFixed(3));
  }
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
      body.hemSpeed += impulse * (body.side < 0 ? .60 : .52);
      body.waveSpeed += impulse * (body.side < 0 ? .58 : .65);
      for (let i=0; i<steps; i++) {
        body.hemSpeed += (-omega*omega*body.hem - 4.9*body.hemSpeed)*step;
        body.hem = clamp(body.hem+body.hemSpeed*step, -.082, .082);
        body.waveSpeed += (-waveOmega*waveOmega*body.wave - 6.9*body.waveSpeed)*step;
        body.wave = clamp(body.wave+body.waveSpeed*step, -.068, .068);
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
  if(video) video.muted = true;
  if(video) video.volume = lastAudibleVolume;

  function updateSound() {
    if(!video)return;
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
    if(!video)return;
    const token = ++playToken;
    videoStarted = true;
    replay.hidden = progress !== 1;
    video.play().then(() => {
      if (currentPage !== 'home' || (token !== playToken && progress === 0)) video.pause();
    }).catch(() => {
      if (token !== playToken || progress === 0 || currentPage !== 'home') return;
      replay.hidden = false;
      setReplayLabel('Воспроизвести видео');
    });
  }
  function closeVideo() {
    if(!video)return;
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
    trackTop = Math.max(0, window.scrollY + track.getBoundingClientRect().top - header.getBoundingClientRect().height);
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
  function leaveHome() {
    if (currentPage === 'home') {
      resumeVideoOnHome = Boolean(video && !video.paused && !video.ended);
      ++playToken;
      video?.pause();
      cancelAnimationFrame(renderFrame);
      renderFrame = 0;
      lastFrameTime = null;
    }
  }
  function showCatalog() {
    leaveHome();
    currentPage = 'catalog';
    homePage.hidden = true;
    theatersPage.hidden = true;
    accountPage.hidden = true;
    catalogPage.hidden = false;
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.dispatchEvent(new CustomEvent('theatre:catalog-open'));
  }
  function showTheaters() {
    leaveHome();
    currentPage = 'theaters';
    homePage.hidden = true;
    catalogPage.hidden = true;
    accountPage.hidden = true;
    theatersPage.hidden = false;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function showAccount(tab = 'profile') {
    if (!window.theatreAccount?.signedIn) { openAuth(); return; }
    leaveHome();
    currentPage = 'account';
    homePage.hidden = catalogPage.hidden = theatersPage.hidden = true;
    accountPage.hidden = false;
    window.theatreAccount.showTab(tab);
    headerItems.forEach(item => item.removeAttribute('aria-current'));
    setProfileOpen(false);
    window.scrollTo({top:0,behavior:'auto'});
  }
  document.addEventListener('theatre:account-open', event => showAccount(event.detail));
  document.addEventListener('theatre:account-logout', () => {
    headerItems.find(item => item.dataset.page === 'home')?.click();
  });
  document.addEventListener('theatre:account-changed', () => {
    const signedIn = window.theatreAccount?.signedIn;
    header.querySelectorAll('[data-auth-only]').forEach(item => item.hidden = !signedIn);
    profileTrigger.setAttribute('aria-label',signedIn?'Личный кабинет':'Профиль');
    if(signedIn) profileTrigger.removeAttribute('aria-haspopup'); else profileTrigger.setAttribute('aria-haspopup','dialog');
  });
  function showHome(section = null) {
    const fromOther = currentPage !== 'home';
    if (fromOther) {
      catalogPage.hidden = true;
      theatersPage.hidden = true;
      accountPage.hidden = true;
      homePage.hidden = false;
      currentPage = 'home';
    }
    if (!section) {
      cancelAnimationFrame(renderFrame);renderFrame=0;lastFrameTime=null;
      progress=targetProgress=hemProgress=foldsProgress=0;
      lastVelocity=railKick=motionBlur=shutter=0; lastPaintTime=null; paintedProgress=-1; tasselsMoving=false; stageExposure(0,0);
      for (const body of fabric) body.hem=body.hemSpeed=body.wave=body.waveSpeed=0;
      stage.classList.add('is-closed');stage.classList.remove('is-open');
      stage.style.setProperty('--curtain-progress','0');stage.style.setProperty('--curtain-motion-blur','0px');
      controls.hidden=true;cue.disabled=false;closeVideo();resumeVideoOnHome=false;
      window.scrollTo({top:0,behavior:'auto'});measureTrack();
      renderVelvet(0,0,0,[[0,0],[0,0]],0);renderTassels(0,0,1/60,true,[[0,0],[0,0]]);
      return;
    }
    if (fromOther) {
      progress = targetProgress = hemProgress = foldsProgress = 1;
      stage.classList.remove('is-closed');
      stage.classList.add('is-open');
      stage.style.setProperty('--curtain-progress', '1'); stageExposure(1,0);
      controls.hidden = !video;
      measureTrack();
      if (video && (resumeVideoOnHome || !videoStarted) && !video.ended) playVideo();
      resumeVideoOnHome = false;
    }
    const top = window.scrollY + section.getBoundingClientRect().top - header.getBoundingClientRect().height;
    window.scrollTo({ top, behavior: fromOther || reducedMotion.matches ? 'auto' : 'smooth' });
    if (fromOther) requestScrollRender();
  }
  profileTrigger.addEventListener('click', () => {
    if (window.theatreAccount?.signedIn) showAccount(); else openAuth();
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
    if (['profile','favorites','recordings'].includes(item.dataset.page)) {
      profileTrigger.focus();
      if(window.theatreAccount?.signedIn) showAccount(item.dataset.page); else openAuth();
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
    } else if (item.dataset.page === 'news') {
      showHome(document.getElementById('news-section'));
    } else if (item.dataset.page === 'theaters') {
      showTheaters();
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
  function renderScroll(now) {
    renderFrame = 0;
    if (currentPage !== 'home') return;
    const previous = progress;
    const dt = lastFrameTime === null ? 1000 / 60 : clamp(now - lastFrameTime, 1, 120);
    lastFrameTime = now;
    // Frame-rate-independent easing: heavy fabric starts promptly, then softly settles.
    // No overshoot or autoplay: a new scroll target replaces the former one immediately.
    const weight = reducedMotion.matches ? 1 : 1 - Math.exp(-dt / RESPONSE_MS);
    progress += (targetProgress - progress) * weight;
    if (Math.abs(targetProgress - progress) <= SETTLE_EPSILON) progress = targetProgress;
    stage.classList.toggle('is-closed', progress === 0);
    stage.classList.toggle('is-open', progress === 1);
    controls.hidden = !video || progress !== 1;
    if(video && progress===1) replay.hidden=false;
    cue.disabled = progress !== 0;
    if (video && previous === 0 && progress > 0 && !video.ended) playVideo();
    if (previous > 0 && progress === 0) closeVideo();
    // Keep the displacement bounded on fast jumps to either end of the track.
    hemProgress += (progress - hemProgress) * (reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 175));
    // The compressed pleats settle more slowly than the leading hem.
    foldsProgress += (progress - foldsProgress) * (reducedMotion.matches ? 1 : 1 - Math.exp(-dt / 285));
    if (progress === 0 || progress === 1 || Math.abs(hemProgress - progress) < SETTLE_EPSILON) hemProgress = progress;
    if (progress === 0 || progress === 1 || Math.abs(foldsProgress - progress) < SETTLE_EPSILON) foldsProgress = progress;
    const lagLimit = Math.min(.065, progress * .30, (1 - progress) * .38);
    const foldLimit = Math.min(.075, progress * .28, (1 - progress) * .34);
    const lag = clamp((progress - hemProgress) * .70, -lagLimit, lagLimit);
    const folds = clamp((progress - foldsProgress) * .62, -foldLimit, foldLimit);
    const kickMagnitude = Math.abs(railKick);
    const {motion, active} = fabricMotion(dt, previous);
    // Film shutter: signed distance travelled during half a movie frame.
    const velocity = (progress-previous)/(dt/1000);
    const exposed = reducedMotion.matches || progress===0 || progress===1 ? 0 : clamp(velocity*.025,-.065,.065);
    shutter += (exposed-shutter)*(1-Math.exp(-dt/36));
    if (Math.abs(shutter)<.00025 || progress===0 || progress===1) shutter=0;
    const blurTarget = reducedMotion.matches || progress===0 || progress===1 ? 0 : clamp(Math.abs(velocity)*.86+kickMagnitude*.18,0,1);
    motionBlur += (blurTarget-motionBlur)*(1-Math.exp(-dt/56));
    if((blurTarget===0 && motionBlur<.008) || progress===0 || progress===1) motionBlur=0;
    const solving = active || motionBlur>0 || shutter!==0 || progress!==targetProgress || progress!==hemProgress || progress!==foldsProgress;
    watchFilmFrame();
    const elapsed = lastPaintTime===null ? FILM_FRAME_MS : now-lastPaintTime;
    const movieFrame = paintedVideoFrame!==videoFrameSerial && elapsed>=24;
    const clockFrame = elapsed>=FILM_FRAME_MS-3 && (!video || video.paused || !video.requestVideoFrameCallback || elapsed>=FILM_FRAME_MS*1.45);
    const endpoint = (progress===0 || progress===1) && paintedProgress!==progress;
    if(lastPaintTime===null || movieFrame || clockFrame || endpoint || reducedMotion.matches || (!solving && !tasselsMoving)) {
      stage.style.setProperty('--curtain-progress',String(progress));
      stage.style.setProperty('--curtain-motion-blur',`${(motionBlur*4.4).toFixed(2)}px`);
      stageExposure(progress,motionBlur);
      renderVelvet(progress,lag,folds,motion,motionBlur,shutter);
      tasselsMoving=renderTassels(progress,lag,Math.min(.10,Math.max(.001,elapsed/1000)),reducedMotion.matches,motion,folds);
      lastPaintTime=now; paintedProgress=progress; paintedVideoFrame=videoFrameSerial;
    }
    if(solving || tasselsMoving || paintedProgress!==progress) renderFrame=requestAnimationFrame(renderScroll);
    else { lastFrameTime=null; lastPaintTime=null; }
  }
  function requestScrollRender(force = false) {
    if (currentPage !== 'home') return;
    // Leave a short pinned interval after the reveal so the last folds can settle.
    const nextTarget = window.scrollY <= 1 ? 0 : clamp((window.scrollY - trackTop) / measuredOpening, 0, 1);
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
  if(video) { 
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


