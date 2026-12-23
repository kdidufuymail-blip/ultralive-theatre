// Local design prototype only. This is not server-side authentication or payment.
(() => {
  const page = document.querySelector('#account-page');
  const form = document.querySelector('#account-form');
  const player = document.querySelector('#account-player');
  const avatar = document.querySelector('#account-avatar-image');
  const avatarFile = document.querySelector('#account-avatar-file');
  const defaultAvatar = 'assets/figma-auth/account-avatar.png';
  const shows = window.theatreShows || [];
  const localOnly = location.protocol === 'file:' || ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  // Public static demonstration only: neither account is secure authentication.
  const teamDigest='94ccf09834feac227b613fe24af8a1fee81006602a9ca5df402de88e2365ad38';
  const ownerDigest='f4d838a95f22ea2f0c9926b5ee8ddefa297f693eb60e0a393e7dea891335a5b3';
  const teamHost = location.protocol==='https:' && location.hostname==='kdidufuymail-blip.github.io';
  const profileKeys={private:'theatre-local-demo-profile-v1',team:'theatre-team-demo-profile-v1'};
  const blankData=()=>({name:'',newsletter:false,avatar:'',favorites:[],recordings:[],recordingStatuses:{}});
  let email=null, accountType=null, storageKey=null;
  let activeTab='profile';
  let recordingFilter='all';
  const recordingStates={active:'Активные',deferred:'Отложенные',completed:'Завершенные'};
  let data=blankData();
  const byId = id => shows.find(show => show.id === id);
  const cleanTitle = show => show.title.replace(/\s+/g,' ');
  const el = (tag, cls, value) => {const node=document.createElement(tag); if(cls)node.className=cls;if(value!==undefined)node.textContent=value;return node;};
  function button(text, fn, secondary=false) {
    const node=el('button',secondary?'account-action account-action--secondary':'account-action',text);node.type='button';node.addEventListener('click',fn);return node;
  }
  function load() {
    data=blankData();
    try {const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');data.name=typeof saved.name==='string'?saved.name.slice(0,60):'';data.newsletter=saved.newsletter===true;
      data.avatar=typeof saved.avatar==='string'&&/^data:image\/jpeg;base64,/.test(saved.avatar)?saved.avatar:'';
      for(const field of ['favorites','recordings'])data[field]=Array.isArray(saved[field])?[...new Set(saved[field].filter(id=>byId(id)))]:[];
      data.recordingStatuses={};for(const id of data.recordings){const state=saved.recordingStatuses?.[id];if(Object.hasOwn(recordingStates,state))data.recordingStatuses[id]=state;}
    } catch {}
  }
  function save() {if(email&&storageKey)try{localStorage.setItem(storageKey,JSON.stringify(data));return true;}catch{}return false;}
  function sync() {renderCollections();document.dispatchEvent(new CustomEvent('theatre:account-changed',{detail:{signedIn:!!email}}));}
  function toggle(field,id) {
    if(!email||!byId(id))return false;
    if(data[field].includes(id)){data[field]=data[field].filter(value=>value!==id);if(field==='recordings')delete data.recordingStatuses[id];}else data[field].push(id);
    save();sync();return data[field].includes(id);
  }
  function openShow(id) {document.dispatchEvent(new CustomEvent('theatre:open-show',{detail:id}));}
  const recordingState=id=>data.recordingStatuses[id]||'active';
  function setRecordingState(id,state){if(!email||!data.recordings.includes(id)||!Object.hasOwn(recordingStates,state))return;data.recordingStatuses[id]=state;save();renderCollections();}
  function preview(id) {
    if(!email)return false;
    const show=byId(id);if(!show)return false;
    if(!data.recordings.includes(id)){data.recordings.push(id);save();sync();}
    document.querySelector('#account-player-title').textContent=cleanTitle(show);
    const screen=document.querySelector('#account-player-screen');screen.replaceChildren();
    if(show.video){const video=el('video');video.src=show.video;video.controls=true;video.playsInline=true;video.addEventListener('ended',()=>setRecordingState(id,'completed'));screen.append(video);}
    else {const image=el('img');image.src='assets/figma-catalog/'+show.image;image.alt='';const status=el('p','','Запись спектакля пока не добавлена');screen.append(image,status);}
    if(!player.open)player.showModal();return true;
  }
  function renderCollections() {
    for(const field of ['favorites','recordings']) {
      const list=document.querySelector('#account-'+field);list.replaceChildren();
      if(!email)continue;
      const items=data[field].map(byId).filter(Boolean).filter(show=>field!=='recordings'||recordingFilter==='all'||recordingState(show.id)===recordingFilter);
      if(!items.length){const empty=el('div','account-empty');const text=field==='favorites'?'Пока нет избранных спектаклей':recordingFilter==='all'?'Здесь появятся ваши записи':`Нет ${recordingFilter==='active'?'активных':recordingFilter==='deferred'?'отложенных':'завершенных'} записей`;empty.append(el('p','',text));if(field==='favorites'||recordingFilter==='all')empty.append(button('Перейти в каталог',()=>document.querySelector('[data-page="catalog"]').click()));list.append(empty);continue;}
      for(const show of items) {
        const card=el('article','account-card'), image=el('img');image.src='assets/figma-catalog/'+show.image;image.alt='';image.loading='lazy';
        const info=el('div','account-card__info');info.append(el('h3','',cleanTitle(show)));
        if(field==='recordings') {
          const label=el('label','account-recording-status');label.append(el('span','','Статус'));
          const select=el('select');select.setAttribute('aria-label','Статус записи '+cleanTitle(show));
          for(const [key,value] of Object.entries(recordingStates)){const option=el('option','',value);option.value=key;select.append(option);}
          select.value=recordingState(show.id);select.addEventListener('change',()=>setRecordingState(show.id,select.value));label.append(select);info.append(label);
        }
        const actions=el('div','account-card__actions');
        actions.append(button(field==='recordings'?'Смотреть':'Подробнее',()=>field==='recordings'?preview(show.id):openShow(show.id)),button('Удалить',()=>toggle(field,show.id),true));
        info.append(actions);card.append(image,info);list.append(card);
      }
    }
  }
  function showTab(tab='profile') {
    if(!email)return false;
    if(!['profile','favorites','recordings'].includes(tab))tab='profile';activeTab=tab;
    page.querySelectorAll('[data-account-view]').forEach(view=>view.hidden=view.dataset.accountView!==tab);
    page.querySelectorAll('[data-account-tab]').forEach(node=>{if(node.dataset.accountTab===tab)node.setAttribute('aria-current','page');else node.removeAttribute('aria-current');});
    renderCollections();return true;
  }
  const filterBar=page.querySelector('.recordings-filters');
  [...filterBar.querySelectorAll('button')].forEach((node,index)=>node.addEventListener('click',()=>{
    recordingFilter=node.dataset.recordingFilter;filterBar.style.setProperty('--segment',index);
    filterBar.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button===node)));
    renderCollections();
  }));
  function resetFilter() { recordingFilter='all';filterBar.style.setProperty('--segment',0);filterBar.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recordingFilter==='all'))); }
  function populate() {form.elements.name.value=data.name;form.elements.email.value=email||'';form.elements.newsletter.checked=data.newsletter;avatar.src=email&&data.avatar?data.avatar:defaultAvatar;form.querySelector('.account-save').hidden=true;document.querySelector('#account-save-status').textContent='';}
  document.querySelector('#account-avatar-edit').addEventListener('click',()=>{if(email)avatarFile.click();});
  avatarFile.addEventListener('change',async()=>{
    const file=avatarFile.files?.[0];avatarFile.value='';if(!file||!email)return;
    const status=document.querySelector('#account-save-status');
    if(!['image/jpeg','image/png','image/webp','image/gif'].includes(file.type)||file.size>20*1024*1024){status.textContent='Выберите изображение до 20 МБ';return;}
    const url=URL.createObjectURL(file), image=new Image(), currentEmail=email;
    try {
      image.src=url;await image.decode();if(email!==currentEmail)return;
      const size=Math.min(image.naturalWidth,image.naturalHeight);if(!size)throw new Error('Empty image');
      const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
      const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,512,512);
      context.drawImage(image,(image.naturalWidth-size)/2,(image.naturalHeight-size)/2,size,size,0,0,512,512);
      data.avatar=canvas.toDataURL('image/jpeg',.86);avatar.src=data.avatar;
      status.textContent=save()?'Фото профиля обновлено':'Фото обновлено, но не удалось сохранить его в браузере';
    }catch{status.textContent='Не удалось открыть изображение';}finally{URL.revokeObjectURL(url);}
  });
  page.querySelectorAll('[data-account-tab]').forEach(node=>node.addEventListener('click',()=>showTab(node.dataset.accountTab)));
  form.addEventListener('input',()=>{form.querySelector('.account-save').hidden=form.elements.name.value.trim()===data.name&&form.elements.newsletter.checked===data.newsletter;document.querySelector('#account-save-status').textContent='';});
  form.addEventListener('submit',event=>{event.preventDefault();if(!email)return;data.name=form.elements.name.value.trim();data.newsletter=form.elements.newsletter.checked;save();populate();document.querySelector('#account-save-status').textContent='Изменения сохранены';});
  document.querySelector('#account-logout').addEventListener('click',()=>{email=null;accountType=null;storageKey=null;data=blankData();resetFilter();page.hidden=true;populate();if(player.open)player.close();sync();document.dispatchEvent(new CustomEvent('theatre:account-logout'));});
  document.querySelector('#account-player-close').addEventListener('click',()=>player.close());
  player.addEventListener('close',()=>document.querySelector('#account-player-screen').replaceChildren());
  window.theatreAccount = {
    get signedIn(){return !!email;},get localOnly(){return localOnly;},
    async signIn(login,password){
      if(!(localOnly||teamHost)||!window.crypto?.subtle)return false;
      const input=new TextEncoder().encode(login.trim().toLowerCase()+'\n'+password);
      const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',input))].map(n=>n.toString(16).padStart(2,'0')).join('');
      const type=digest===teamDigest?'team':digest===ownerDigest?'private':null;
      if(!type)return false;
      accountType=type;storageKey=profileKeys[accountType];resetFilter();
      email=login.trim().toLowerCase();load();populate();showTab('profile');sync();document.dispatchEvent(new CustomEvent('theatre:account-open',{detail:'profile'}));return true;
    },
    showTab,preview,
    hasFavorite:id=>!!email&&data.favorites.includes(id),toggleFavorite:id=>toggle('favorites',id)
  };
})();
