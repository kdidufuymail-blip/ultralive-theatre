(() => {
  const dialog = document.querySelector('#auth-dialog');
  const closeButton = dialog.querySelector('.auth-close');
  const views = [...dialog.querySelectorAll('[data-auth-view]')];
  const forms = [...dialog.querySelectorAll('form')];
  const confirmationTitle = dialog.querySelector('#auth-confirmation-title');
  const loginError = dialog.querySelector('#auth-login-error');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let returnFocus = null;
  let closing = false;
  let closeTimer = 0;
  let pointerStartedOutside = false;

  function showView(name, focus = false) {
    loginError.hidden = true;
    views.forEach(view => { view.hidden = view.dataset.authView !== name; });
    const active = views.find(view => !view.hidden);
    if (name === 'login') dialog.setAttribute('aria-label', 'Вход в ULTRALIVE.PRO Театр');
    else if (name === 'register') dialog.setAttribute('aria-label', 'Регистрация в ULTRALIVE.PRO Театр');
    else if (name === 'recovery') dialog.setAttribute('aria-label', 'Восстановление пароля');
    else if (name === 'confirm-email') dialog.setAttribute('aria-label', 'Подтверждение электронной почты');
    else dialog.setAttribute('aria-label', 'Подтверждение');
    if (focus) active?.querySelector('input, h2')?.focus({ preventScroll: true });
  }
  function open(event) {
    if (window.theatreAccount?.signedIn) { document.dispatchEvent(new CustomEvent('theatre:account-open',{detail:'profile'})); return; }
    if (dialog.open) return;
    returnFocus = document.activeElement;
    forms.forEach(form => form.reset());
    showView('login');
    document.documentElement.classList.add('auth-open');
    dialog.showModal();
    closing = false;
    // Establish the transparent starting state before transitioning the backdrop.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (dialog.open && !closing) dialog.classList.add('is-visible');
    }));
  }
  function close() {
    if (!dialog.open || closing) return;
    closing = true;
    dialog.classList.remove('is-visible');
    if (reduceMotion.matches) dialog.close();
    else closeTimer = setTimeout(() => dialog.close(), 350);
  }
  document.addEventListener('theatre:auth-open', open);
  closeButton.addEventListener('click', close);
  document.querySelector('#auth-account-continue').addEventListener('click',close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('pointerdown', event => { pointerStartedOutside = event.target === dialog; });
  dialog.addEventListener('click', event => {
    if (pointerStartedOutside && event.target === dialog) close();
    pointerStartedOutside = false;
  });
  dialog.addEventListener('close', () => {
    clearTimeout(closeTimer);
    closing = false;
    dialog.classList.remove('is-visible');
    document.documentElement.classList.remove('auth-open');
    forms.forEach(form => form.reset());
    if (returnFocus?.isConnected && !returnFocus.closest('[inert]')) returnFocus.focus({ preventScroll: true });
    returnFocus = null;
  });
  dialog.querySelectorAll('[data-auth-switch]').forEach(button => button.addEventListener('click', () => {
    forms.forEach(form => form.reset());
    showView(button.dataset.authSwitch, true);
  }));
  dialog.querySelector('[data-auth-view="login"]').addEventListener('input',()=>{loginError.hidden=true;});
  forms.forEach(form => form.addEventListener('submit', async event => {
    event.preventDefault();
    // Local visual prototype: never transmit, store or claim to authenticate credentials.
    if (!form.reportValidity()) return;
    const isRegistration = form.dataset.authView === 'register';
    if (!isRegistration) {
      const submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      let success = false;
      try { success = await window.theatreAccount?.signIn(form.elements.email.value,form.elements.password.value); } catch {}
      finally { submit.disabled = false; }
      if (!success) {
        loginError.textContent = 'Неверная почта или пароль';
        loginError.hidden = false;
        return;
      }
      confirmationTitle.textContent = 'СПАСИБО ЗА РЕГИСТРАЦИЮ!';
    }
    forms.forEach(current => current.reset());
    showView(isRegistration ? 'confirm-email' : 'confirmation', true);
  }));
})();
