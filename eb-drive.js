(async () => {
  await ebReady;
  const drive = window.teamDrive;
  const login = $('ebLogin'), actions = $('ebActions'), state = $('ebState');
  const auto = $('ebAuto'), now = $('ebNow');
  const preference = drive.sleeves ? 'Jonathan01.b3f.auto' : 'Jonathan01.eb07.auto';
  let auth, busy = false, again = false, retryLogin = false;
  const enabled = () => auth && localStorage.getItem(preference) === auth.url;
  const call = (action, body) => drive.request(auth, action, body);
  function status(message, color = '#15516a') {
    state.textContent = message;
    state.style.color = color;
  }
  function controls() {
    login.hidden = !!auth;
    actions.hidden = !auth;
    auto.textContent = enabled() ? '暫停自動同步' : '啟用自動同步';
    for (const el of $('ebDrive').querySelectorAll('button,input')) el.disabled = busy;
  }

  // 使用既有的日誌 API，每次儲存一份獨立版本，索引可比對時間而不必下載照片。
  const tag = r => drive.marker + JSON.stringify([r.id,r.savedAt]);
  async function list(credentials) {
    const result = await drive.request(credentials,'list');
    const latest = new Map(), known = new Set();
    for (const row of result.rows.filter(drive.inspection)) {
      if (!row[3].startsWith(drive.marker)) continue;
      known.add(row[3]);
      const [id,time] = JSON.parse(row[3].slice(drive.marker.length));
      if (!latest.has(id) || latest.get(id).time < time)
        latest.set(id,{time,version:row[0],tag:row[3]});
    }
    return {latest,known};
  }

  async function jpeg(src) {
    const img = new Image();
    img.src = src;
    await img.decode();
    const scale = Math.min(1,1600 / Math.max(img.width,img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1,Math.round(img.width*scale));
    canvas.height = Math.max(1,Math.round(img.height*scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',0.84);
  }

  async function send(r) {
    const note = JSON.stringify({...r,photos:r.photos.map(({caption}) => ({caption}))});
    if (note.length > 10000 || r.photos.length > 20) throw Error('單筆資料過大，請分筆儲存');
    const record = {item:drive.item || 'EB07 鋼筋抽查',date:r.date,location:tag(r),note,photos:[]};
    for (const ph of r.photos) record.photos.push(await jpeg(ph.data));
    if (JSON.stringify(record).length > 12000000) throw Error('照片超過上限，請分筆儲存');
    const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(record.location));
    const id = 'v' + Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    if (!(await call('save',{id,record})).saved) throw Error('未收到上傳確認');
  }

  async function readVersion(v) {
      const record = await call('read',{id:v.version});
      const r = JSON.parse(record.note);
      if (tag(r)!==v.tag || r.photos.length!==record.photos.length) throw Error('版本或照片不符');
      r.photos.forEach((ph,i)=>ph.data=record.photos[i]);
      validBackup({...initData(),records:[r]});
      if (!/^[-a-zA-Z0-9_.]+$/.test(r.id) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
          new Date(r.savedAt).toISOString()!==r.savedAt) throw Error('查驗紀錄格式錯誤');
      return r;
  }

  async function reconcile({latest,known}) {
    if (!db || locked) throw Error('本機資料庫未就緒');
    const base = data.records.slice();
    const local = new Map(base.map(r => [r.id,r]));
    const hidden = new Map(data.hiddenVersions || []);
    const pending = new Map(latest);
    const failures = [];
    let copies = 0, changed = false;
    async function preserve(r) {
      const copy = {...r,id:r.id+'-copy-'+Date.parse(r.savedAt),location:r.location+'（另存副本）'};
      if (!latest.has(copy.id)) {
        await send(copy);
        local.set(copy.id,copy);
        copies++;
      }
      changed = true;
    }
    for (const r of base) {
      const remote = latest.get(r.id);
      if (known.has(tag(r))) {
        if (remote.time === r.savedAt) pending.delete(r.id);
        continue;
      }
      try {
        status('同步中 · 上傳 '+r.location);
        if (remote && (!(r.previousVersions || []).includes(remote.time) || remote.time >= r.savedAt)) {
          // 離線時兩端各自修改，另存本機分支後再取回雲端版本。
          await preserve(r);
        } else {
          await send(r);
          pending.delete(r.id);
        }
      } catch (err) {
        pending.delete(r.id);
        failures.push(err.message);
      }
    }
    for (const [id,v] of pending) {
      if (!local.has(id) && hidden.get(id) === v.time) continue;
      if (dirty || ed || editingMap) {
        status('待同步 · 完成編輯後再下載','#925400');
        return;
      }
      try {
        status('同步中 · 下載查驗紀錄與照片');
        const incoming = await readVersion(v);
        const current = local.get(id);
        // 同時上傳的兩個分支都可能已在索引中，不能只按時間覆蓋。
        if (current && known.has(tag(current)) && Array.isArray(incoming.previousVersions)
            && !incoming.previousVersions.includes(current.savedAt)) await preserve(current);
        local.set(id,incoming);
        changed = true;
      } catch (err) { failures.push(err.message); }
    }
    if (changed) {
      if (dirty || ed || editingMap || locked || base.length !== data.records.length ||
          base.some((r,i)=>r !== data.records[i])) {
        status('本機編輯中 · 稍後重試','#925400');
        return;
      }
      const old = data.records;
      data.records = [...local.values()];
      if (!await save()) {
        data.records = old;
        throw Error('請檢查本機容量');
      }
      if (!dirty && !ed && !editingMap) {
        if (local.has(draft.id)) draft = clone(local.get(draft.id));
        render();
      }
    }
    if (failures.length) throw Error(failures.length+' 筆未完成 · '+failures[0]);
    status('已同步 · 本機 '+data.records.length+' 筆 · '+new Date().toLocaleTimeString('zh-TW')
      +(copies ? ' · 修改衝突，已保留 '+copies+' 筆副本' : '')+(enabled()?'':' · 自動同步已暫停'),'#126641');
  }

  async function run(credentials, persist, automatic = false) {
    if (busy) { again = true; return; }
    busy = true;
    controls();
    try {
      if (!navigator.onLine) throw Error('離線，已儲存的紀錄留在本機');
      if (!credentials && (drive.cached()?.key !== auth.key || drive.cached()?.url !== auth.url)) {
        auth = null;
        throw Error('請重新連線');
      }
      status('同步中 · 核對雲端版本');
      const cloud = await list(credentials || auth);
      if (credentials && automatic && drive.cached()?.key !== credentials.key)
        throw Error('請重新連線');
      if (credentials) {
        if (!automatic) drive.remember(credentials,persist);
        auth = credentials;
        retryLogin = false;
      }
      if (credentials && !enabled()) {
        status('已連線 · 雲端 '+cloud.latest.size+' 筆，請啟用自動同步');
        return;
      }
      await reconcile(cloud);
    } catch (err) {
      status('尚未同步 · '+err.message,'#a52d28');
    } finally {
      busy = false;
      controls();
      if (again) { again = false; setTimeout(trigger,300); }
    }
  }
  function trigger() {
    if (enabled()) run();
    else if (!auth && retryLogin && drive.cached()) run(drive.cached(),false,true);
  }
  auto.onclick = () => {
    if (enabled()) {
      localStorage.removeItem(preference);
      controls();
      status('已暫停自動同步 · 僅儲存在本機');
    } else if (confirm('本裝置將自動分享所有本頁查驗紀錄和照片給此團隊，並下載團隊資料。確定啟用？')) {
      localStorage.setItem(preference,auth.url);
      trigger();
    }
  };
  now.onclick = () => {
    if (enabled() || confirm('立即與團隊雙向同步所有本頁查驗紀錄與照片？')) run();
  };
  $('ebOut').onclick = () => {
    drive.clear();
    auth = null;
    retryLogin = false;
    controls();
    status('已中斷 · 本機模式');
  };
  window.ebUpload = trigger;
  window.addEventListener('online',trigger);
  window.addEventListener('offline',()=> {
    if (enabled()) status('離線 · 恢復連線後自動重試','#925400');
  });
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) trigger(); });
  setInterval(()=>{ if (!document.hidden && !busy) trigger(); },60000);
  drive.prepare(login,(credentials,persist,automatic) => {
    retryLogin = !!automatic;
    run(credentials,persist,automatic);
  });
})();
