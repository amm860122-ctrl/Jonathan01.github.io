// 在私人獨立 Apps Script 專案執行一次。請勿分享指令碼或試算表。
function setup() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('folder')) throw Error('已設定');
  const folder = DriveApp.createFolder('監造管理平台／團隊紀錄');
  const book = SpreadsheetApp.create('工程紀錄索引');
  DriveApp.getFileById(book.getId()).moveTo(folder);
  book.getSheets()[0].appendRow(['版本','日期','項目','位置','上傳者','照片數','資料檔']);
  p.setProperties({folder:folder.getId(), book:book.getId()});
  addMember();
}

// 每執行一次新增一組獨立通行碼，可在專案設定刪除該屬性來停權。
function addMember() {
  const key = Utilities.getUuid();
  const name = '成員-' + Utilities.getUuid().slice(0,8);
  PropertiesService.getScriptProperties().setProperty('member.' + key, name);
  console.log(name + ' 通行碼 ' + key);
}

function doPost(e) {
  let result;
  try {
    const req = JSON.parse(e.postData.contents);
    const p = PropertiesService.getScriptProperties();
    const member = p.getProperty('member.' + req.key);
    if (!member) throw Error('denied');
    const sheet = SpreadsheetApp.openById(p.getProperty('book')).getSheets()[0];
    result = handle_(req, member, sheet, p.getProperty('folder'));
  } catch (err) {
    result = {error:err.message === 'denied' ? '通行碼無效或已停用' : '處理失敗，請檢查容量、部署與資料格式'};
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req, member, sheet, folderId) {
  if (req.action === 'list') {
    return {rows:sheet.getDataRange().getDisplayValues().slice(1).reverse().map(row => row.slice(0,6))};
  }
  if (!/^v[a-f0-9]{64}$/.test(req.id)) throw Error();
  const find = () => sheet.getRange(1,1,sheet.getLastRow(),1).createTextFinder(req.id)
    .matchEntireCell(true).matchCase(true).findNext();
  if (req.action === 'read') {
    const row = find().getRow();
    const data = JSON.parse(DriveApp.getFileById(sheet.getRange(row,7).getValue()).getBlob().getDataAsString());
    data.photos = data.photos.map(id => 'data:image/jpeg;base64,' +
      Utilities.base64Encode(DriveApp.getFileById(id).getBlob().getBytes()));
    return data;
  }
  if (req.action !== 'save') throw Error();
  const {date,item,location,note,photos} = req.record;
  if (![date,item,location,note].every(v => typeof v === 'string' && v.length <= 10000)
      || !Array.isArray(photos) || photos.length > 20 || JSON.stringify(req.record).length > 12000000
      || !photos.every(src => /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(src))) throw Error();
  const lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    if (find()) return {saved:true};
    const folder = DriveApp.getFolderById(folderId).createFolder(date.slice(0,20)+' '+item.slice(0,40)+' '+req.id.slice(1,9));
    try {
      const ids = photos.map((src,i) => folder.createFile(Utilities.newBlob(
        Utilities.base64Decode(src.split(',')[1]), 'image/jpeg', (i+1)+'.jpg')).getId());
      const file = folder.createFile('record.json',JSON.stringify({date,item,location,note,photos:ids}));
      sheet.appendRow([req.id,"'"+date,"'"+item,"'"+location,"'"+member,ids.length,file.getId()]);
      SpreadsheetApp.flush();
    } catch (err) {
      // 保留未完成的資料夾供擁有者核對，避免刪除已寫入索引的檔案。
      throw err;
    }
    return {saved:true};
  } finally { lock.releaseLock(); }
}
