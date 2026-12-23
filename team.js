(() => {
  const $ = selector => document.querySelector('#team ' + selector);
  const status = $('#team-status');
  const toggle = $('#team-toggle');
  const login = $('#team-login');
  const search = $('input[type=search]');
  const dialog = $('#team-detail');
  let session, rows = [], busy = false;

  function expand(open) {
    $('#team-body').hidden = !open;
    toggle.setAttribute('aria-expanded', open);
    toggle.textContent = open ? '收合' : session ? '查看團隊紀錄' : '連接 Google Drive';
  }
  toggle.onclick = () => expand($('#team-body').hidden);
  $('#team-new').onclick = () => document.querySelector('.quick-actions button.green').click();

  async function request(auth, action, data = {}) {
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

  async function run(message, job, failure = '操作失敗') {
    if (busy) {
      alert('團隊連線忙碌中，若已存入本機，請稍後補傳。');
      return;
    }
    busy = true;
    status.textContent = message;
    const controls = document.querySelectorAll('#team button:not(#team-toggle), #team input');
    controls.forEach(el => el.disabled = true);
    try {
      await job();
      status.textContent = '已連線 · ' + rows.length + ' 筆雲端紀錄';
    } catch (err) {
      status.textContent = failure + ' · ' + err.message;
      expand(true);
    } finally {
      busy = false;
      controls.forEach(el => el.disabled = false);
    }
  }

  function render() {
    const list = $('#team-list');
    list.replaceChildren();
    for (const [id,date,item,place,author,count] of rows) {
      if (![date,item,place,author].join(' ').includes(search.value.trim())) continue;
      const button = document.createElement('button');
      button.textContent = [date,item,place,author,count+' 張照片'].join('　');
      button.onclick = () => run('讀取照片中…', async () => {
        const record = await request(session,'read',{id});
        const article = $('article');
        article.textContent = [date,item,place,author,record.note].join('\n');
        for (const src of record.photos) {
          if (!src.startsWith('data:image/jpeg;base64,')) continue;
          const img = new Image();
          img.alt = item;
          img.src = src;
          article.append(img);
        }
        dialog.showModal();
      });
      list.append(button);
    }
    if (!list.childElementCount) list.textContent = rows.length ? '查無符合的紀錄' : '尚無雲端日誌，請新增或補傳。';
  }
  search.oninput = render;
  dialog.onclose = () => $('article').replaceChildren();

  async function refresh(auth) {
    rows = (await request(auth,'list')).rows;
    render();
  }
  login.onsubmit = event => {
    event.preventDefault();
    const url = login.elements[0].value.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
      status.textContent = '請輸入團隊提供的 Apps Script /exec 網址';
      return;
    }
    const auth = {url,key:login.elements[1].value.trim()};
    login.elements[1].value = '';
    run('連線中…', async () => {
      await refresh(auth);
      session = auth;
      login.hidden = true;
      $('#team-view').hidden = false;
    },'連線失敗，仍為本機模式');
  };
  $('#team-refresh').onclick = () => run('更新中…', () => refresh(session));
  $('#team-out').onclick = () => {
    session = null;
    rows = [];
    search.value = '';
    render();
    dialog.close();
    login.hidden = false;
    $('#team-view').hidden = true;
    status.textContent = '已中斷 · 本機資料仍保留';
  };

  async function save(record) {
    const bytes = new TextEncoder().encode(JSON.stringify(record));
    if (bytes.length > 12000000 || record.photos.length > 20)
      throw Error('單筆限 20 張、編碼後共 12 MB，請分筆上傳');
    const hash = await crypto.subtle.digest('SHA-256',bytes);
    const id = 'v' + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2,'0')).join('');
    if (!rows.some(row => row[0] === id)) {
      const result = await request(session,'save',{id,record});
      if (!result.saved) throw Error('未收到儲存確認');
    }
  }

  window.teamJournal = {
    connected: () => Boolean(session),
    upload: record => run('已存本機，正在上傳…', async () => {
      await save(record);
      await refresh(session);
      expand(true);
    },'已存本機，雲端未確認，請補傳')
  };
  $('#team-upload').onclick = () => run('檢查本機紀錄…', async () => {
    const records = await window.readTeamJournals();
    if (!records.length) return alert('本機沒有快速新增的日誌');
    if (!confirm('要將此瀏覽器的 '+records.length+' 筆快速新增日誌及照片分享給整個團隊嗎？已同步版本會跳過。')) return;
    let failed = 0;
    for (const [i,record] of records.entries()) {
      status.textContent = '補傳中 '+(i+1)+' / '+records.length;
      try { await save(record); } catch { failed++; }
    }
    await refresh(session);
    if (failed) throw Error(failed+' 筆未確認，請檢查大小與連線後再補傳');
  });
})();
