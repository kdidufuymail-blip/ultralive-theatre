(() => {
  const page = document.querySelector('#catalog-page');
  const listView = document.querySelector('#catalog-list-view');
  const list = document.querySelector('#catalog-list');
  const detail = document.querySelector('#catalog-detail');
  const filters = document.querySelector('#catalog-filters');
  const reset = document.querySelector('#catalog-reset');
  const query = document.querySelector('#catalog-query');
  const empty = document.querySelector('#catalog-empty');
  const viewToggle = document.querySelector('#catalog-view-toggle');
  const shows = window.theatreShows || [];
  if (!page || !shows.length) return;
  const asset = show => 'assets/figma-catalog/' + show.image;
  const title = show => show.title.replace(/\s+/g, ' ');
  let listScroll = 0;
  let detailShow = null;
  const account = window.theatreAccount;

  for (const field of ['genre','director','actor']) {
    const values = [...new Set(shows.map(show => show[field]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
    for (const value of values) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value;
      filters.elements[field].append(option);
    }
  }

  const el = (tag, className, value) => {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (value !== undefined) result.textContent = value;
    return result;
  };
  const btn = (className, value) => {
    const b = el('button',className,value);
    b.type = 'button';
    return b;
  };
  function bookmark(show) {
    const b = btn('catalog-bookmark');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 4h12v17l-6-4.5L6 21z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    b.setAttribute('aria-label','Сохранить ' + title(show));
    b.setAttribute('aria-pressed',String(account?.hasFavorite(show.id) || false));
    b.addEventListener('click', () => {
      if (!account?.signedIn) {document.dispatchEvent(new CustomEvent('theatre:auth-open'));return;}
      account.toggleFavorite(show.id);
    });
    return b;
  }
  function createCard(show) {
    const card = el('article','catalog-card');
    const imageButton = btn('catalog-card__photo');
    imageButton.setAttribute('aria-label', 'Подробнее о спектакле ' + title(show));
    const image = el('img');
    image.src = asset(show);
    image.alt = 'Сцена из спектакля ' + title(show);
    image.loading = 'lazy';
    image.decoding = 'async';
    imageButton.append(image,el('span','catalog-card__more','Подробнее'));
    imageButton.addEventListener('click', () => showDetail(show));
    const info = el('div','catalog-card__info');
    const access = btn('catalog-button',account?.signedIn?'Смотреть спектакль':'Получить доступ');
    access.addEventListener('click', () => {
      if(account?.signedIn)account.preview(show.id);
      else document.dispatchEvent(new CustomEvent('theatre:auth-open'));
    });
    info.append(el('h2','',show.title),el('p','',show.description),access,el('p','catalog-price',show.price+' ₽'));
    card.append(imageButton,info,bookmark(show));
    return card;
  }
  function render() {
    const needle = query.value.trim().toLocaleLowerCase('ru').replace(/ё/g,'е');
    const result = shows.filter(show => {
      const search = (title(show)+' '+show.description).toLocaleLowerCase('ru').replace(/ё/g,'е');
      return search.includes(needle);
    });
    list.replaceChildren(...result.map(createCard));
    empty.hidden = result.length !== 0;
  }
  function showList(restore = false) {
    detail.hidden = true;
    listView.hidden = false;
    page.setAttribute('aria-labelledby','catalog-heading');
    if (restore) window.scrollTo({top:listScroll,behavior:'auto'});
  }
  function showDetail(show, fromHome = false) {
    if (!show) return;
    detailShow = show;
    listScroll = fromHome ? 0 : window.scrollY;
    const image = document.querySelector('#catalog-detail-image');
    image.src = asset(show);
    image.alt = 'Сцена из спектакля ' + title(show);
    document.querySelector('#catalog-detail-heading').textContent = show.title;
    document.querySelector('#catalog-detail-description').textContent = show.description;
    document.querySelector('#catalog-detail-price').textContent = show.price + ' ₽';
    listView.hidden = true;
    detail.hidden = false;
    page.setAttribute('aria-labelledby','catalog-detail-heading');
    syncAccess();
    window.scrollTo({top:0,behavior:'auto'});
  }

  // Filters are selectable UI placeholders; only the independent text search changes results.
  function syncReset() {
    reset.disabled = ![...filters.querySelectorAll('select')].some(select => select.value !== '');
  }
  filters.addEventListener('submit', event => { event.preventDefault(); syncReset(); });
  filters.addEventListener('change', syncReset);
  filters.addEventListener('reset', () => setTimeout(syncReset, 0));
  query.addEventListener('input', render);
  viewToggle.addEventListener('click', () => {
    const isGrid = list.classList.toggle('is-grid');
    viewToggle.setAttribute('aria-pressed',String(isGrid));
  });
  document.querySelector('#catalog-back').addEventListener('click', () => showList(true));
  detail.querySelectorAll('[data-access]').forEach(button => button.addEventListener('click', () => {
    if(account?.signedIn && detailShow) account.preview(detailShow.id);
    else document.dispatchEvent(new CustomEvent('theatre:auth-open'));
  }));
  function syncAccess() {
    detail.querySelectorAll('[data-access]').forEach(button => button.textContent = account?.signedIn?'Смотреть спектакль':'Получить доступ');
  }
  document.addEventListener('theatre:account-changed',()=>{render();syncAccess();});
  document.addEventListener('theatre:catalog-open', () => showList());
  document.addEventListener('theatre:open-show', event => {
    const show = shows.find(item => item.id === event.detail);
    if (!show) return;
    const fromHome = page.hidden;
    if (fromHome) document.querySelector('.site-header [data-page="catalog"]').click();
    showDetail(show,fromHome);
  });
  syncReset();
  render();
})();
