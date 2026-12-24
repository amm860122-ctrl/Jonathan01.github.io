window.teamDrive = (() => {
  const slot = 'Jonathan01.drive.v1';
  const endpoint = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  const sleeves = document.documentElement.dataset.module === 'sleeves';
  const marker = sleeves ? 'B3F-MEP:v4:' : 'EB07:v4:';
  const item = sleeves ? 'B3F 機電套管' : 'EB07 鋼筋抽查';
  const inspection = row => (row[2] === 'EB07 鋼筋抽查' && row[3].startsWith('EB07:v4:')) ||
    (row[2] === 'B3F 機電套管' && row[3].startsWith('B3F-MEP:v4:'));
  function cached() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(slot) || localStorage.getItem(slot));
      if (saved?.key && endpoint.test(saved.url)) return saved;
    } catch {}
  }
  function clear() {
    sessionStorage.removeItem(slot);
    localStorage.removeItem(slot);
  }
  function remember(auth, persist) {
    clear();
    localStorage.setItem(slot+'.url', auth.url);
    (persist ? localStorage : sessionStorage).setItem(slot, JSON.stringify(auth));
  }
  async function request(auth, action, data = {}) {
    if (action !== 'list' && (cached()?.key !== auth.key || cached()?.url !== auth.url))
      throw Error('連線已變更，請重新登入');
    if (!endpoint.test(auth.url)) throw Error('請核對 Apps Script /exec 網址');
    const response = await fetch(auth.url, {
      method:'POST', credentials:'omit', referrerPolicy:'no-referrer',
      body:JSON.stringify({action, key:auth.key, ...data}),
      signal:AbortSignal.timeout(90000)
    });
    if (!response.ok) throw Error('無法連線，請核對部署網址及存取權');
    const result = await response.json();
    if (result.error) throw Error(result.error);
    return result;
  }
  function prepare(form, connect) {
    const [url, key] = form.elements;
    const label = document.createElement('label');
    const persist = document.createElement('input');
    persist.type = 'checkbox';
    persist.style.cssText = 'display:inline;width:auto;min-height:auto;margin-right:6px';
    label.append(persist,'私人裝置記住通行碼（儲存在瀏覽器）');
    form.append(label);
    form.onsubmit = event => {
      event.preventDefault();
      const auth = {url:url.value.trim(),key:key.value.trim()};
      key.value = '';
      connect(auth,persist.checked);
    };
    try {
      url.value = localStorage.getItem(slot+'.url') || '';
      persist.checked = !!localStorage.getItem(slot);
    } catch {}
    const auth = cached();
    if (auth) {
      url.value = auth.url;
      connect(auth,persist.checked,true);
    }
  }
  window.addEventListener('storage', e => {
    if (e.key === slot && !e.newValue) sessionStorage.removeItem(slot);
  });
  return {request,prepare,remember,clear,cached,inspection,marker,item,sleeves};
})();
