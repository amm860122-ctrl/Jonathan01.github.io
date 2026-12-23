(async () => {
  await ebReady;
  const drive = window.teamDrive;
  const login = $('ebLogin'), actions = $('ebActions'), state = $('ebState');
  let auth, busy = false;
  const call = (action, body) => drive.request(auth, action, body);

  async function run(job) {
    if (busy) return alert('同步進行中。剛儲存的本機紀錄請稍後按補傳。');
    busy = true;
    const controls = $('ebDrive').querySelectorAll('button,input');
    controls.forEach(el => el.disabled = true);
    try {
      if (auth && drive.cached()?.key !== auth.key) throw Error('請重新連線');
      await job();
    } catch (err) {
      state.textContent = '同步未完成 · ' + err.message;
    } finally {
      controls.forEach(el => el.disabled = false);
      busy = false;
    }
  }

  // 使用既有的日誌 API，每次儲存一份獨立版本，索引可比對時間而不必下載照片。
  const tag = r => drive.marker + JSON.stringify([r.id,r.savedAt]);
  async function list(credentials) {
    const result = await drive.request(credentials,'list');
    const latest = new Map();
    for (const row of result.rows.filter(drive.inspection)) {
      const [id,time] = JSON.parse(row[3].slice(drive.marker.length));
      if (!latest.has(id) || latest.get(id).time < time)
        latest.set(id,{time,version:row[0],tag:row[3]});
    }
    return latest;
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
    const record = {item:'EB07 鋼筋抽查',date:r.date,location:tag(r),note,photos:[]};
    for (const ph of r.photos) record.photos.push(await jpeg(ph.data));
    if (JSON.stringify(record).length > 12000000) throw Error('照片超過上限，請分筆儲存');
    const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(record.location));
    const id = 'v' + Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    if (!(await call('save',{id,record})).saved) throw Error('未收到上傳確認');
  }

  function upload(records) {
    run(async () => {
      state.textContent = '核對雲端版本…';
      const cloud = await list(auth);
      let sent = 0, skipped = 0, failed = 0, error = '';
      for (const [i,r] of records.entries()) {
        const remote = cloud.get(r.id);
        if (remote?.time === r.savedAt) continue;
        if (remote && remote.time > r.savedAt) { skipped++; continue; }
        state.textContent = '上傳中 '+(i+1)+' / '+records.length;
        try { await send(r); sent++; }
        catch (e) { failed++; error = e.message; }
      }
      state.textContent = '已上傳 '+sent+' 筆，已同步 '+(records.length-sent-skipped-failed)+' 筆'
        + (skipped ? '，雲端較新 '+skipped+' 筆，請下載' : '')
        + (failed ? '，失敗 '+failed+' 筆，請補傳 · '+error : '');
    });
  }

  async function receive() {
    if (locked || !db || dirty || ed) throw Error('請先確認本機可儲存並完成編輯');
    const base = data.records.slice();
    const local = new Map(base.map(r=>[r.id,r]));
    state.textContent = '檢查雲端紀錄…';
    const cloud = await list(auth);
    const pending = [...cloud].filter(([id,v])=>!local.has(id) || local.get(id).savedAt < v.time);
    const updates = pending.filter(([id])=>local.has(id)).length;
    if (!pending.length) {
      state.textContent = '雲端 '+cloud.size+' 筆，沒有較新的紀錄';
      return;
    }
    if (updates && !confirm('將以雲端較新版本更新 '+updates+' 筆同編號紀錄。若需保留本機版本請取消並先匯出備份。')) {
      state.textContent = '已取消下載';
      return;
    }
    const changed = () => dirty || ed || locked || base.length !== data.records.length ||
      base.some((r,i)=>r !== data.records[i]);
    let count = 0;
    for (const [,v] of pending) {
      state.textContent = '下載中 '+(++count)+' / '+pending.length;
      const record = await call('read',{id:v.version});
      const r = JSON.parse(record.note);
      if (tag(r)!==v.tag || r.photos.length!==record.photos.length) throw Error('版本或照片不符');
      r.photos.forEach((ph,i)=>ph.data=record.photos[i]);
      validBackup({...initData(),records:[r]});
      if (!/^[-a-zA-Z0-9_.]+$/.test(r.id) || !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
          new Date(r.savedAt).toISOString()!==r.savedAt) throw Error('查驗紀錄格式錯誤');
      local.set(r.id,r);
    }
    if (changed()) throw Error('本機資料已變更，請重新下載');
    const old = data.records;
    data.records = [...local.values()];
    if (!await save()) { data.records = old; throw Error('請檢查裝置容量'); }
    if (!dirty && !ed && local.has(draft.id)) draft = clone(local.get(draft.id));
    render();
    state.textContent = '已下載 '+count+' 筆，請查看下方「全部查驗紀錄」';
    $('recordCount').scrollIntoView({block:'center'});
  }

  $('ebGet').onclick = () => run(receive);
  $('ebSend').onclick = () => {
    if (!data.records.length) return alert('本機尚無已儲存的查驗紀錄');
    if (confirm('分享本機 '+data.records.length+' 筆 EB07 查驗紀錄與壓縮照片給整個團隊？')) upload(data.records.slice());
  };
  window.ebUpload = r => { if (auth) upload([r]); };
  $('ebOut').onclick = () => {
    drive.clear();
    auth = null;
    actions.hidden = true;
    login.hidden = false;
    state.textContent = '已中斷 · 本機模式';
  };
  drive.prepare(login,(credentials,persist,automatic) => run(async () => {
    state.textContent = '連線中…';
    const cloud = await list(credentials);
    if (!automatic) drive.remember(credentials,persist);
    auth = credentials;
    login.hidden = true;
    actions.hidden = false;
    state.textContent = '已連線 · 雲端 '+cloud.size+' 筆，本機 '+data.records.length+' 筆';
  }));
})();
