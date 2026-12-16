/**
 * アプリ金庫 保管用スクリプト（Google スプレッドシートの「拡張機能 → Apps Script」に貼り付け）
 * 1. 下の KEY を好きな合言葉に変える（アプリ金庫の設定にも同じ合言葉を入れます）
 * 2. デプロイ → 新しいデプロイ → 種類「ウェブアプリ」
 *    実行するユーザー：自分　／　アクセスできるユーザー：全員
 * 3. 表示された「ウェブアプリのURL」（…/exec）をアプリ金庫の設定に入れる
 */
const KEY = 'ここに合言葉';
const FOLDER = 'アプリ金庫';   // スプレッドシートと同じ場所に作られます

function doGet(e) { return handle_(e.parameter || {}); }
function doPost(e) {
  var p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) {}
  return handle_(p);
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function handle_(p) {
  if (!p.key || p.key !== KEY) return out_({ ok: false, error: '合言葉が違います' });
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    switch (p.action) {
      case 'ping':  return out_({ ok: true });
      case 'index': return out_({ ok: true, index: readJson_('index.json') || {} });
      case 'put':   put_(p.name, p.data, p.meta); return out_({ ok: true });
      case 'get':   return out_({ ok: true, data: readText_(safe_(p.name) + (p.prev ? '.prev' : '') + '.json') });
    }
    return out_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
function safe_(n) { return String(n || '').replace(/[^a-zA-Z0-9_.-]/g, '_'); }
function folder_() {
  var ss = SpreadsheetApp.getActive();
  var ps = DriveApp.getFileById(ss.getId()).getParents();
  var base = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  var it = base.getFoldersByName(FOLDER);
  return it.hasNext() ? it.next() : base.createFolder(FOLDER);
}
function file_(name) {
  var it = folder_().getFilesByName(name);
  return it.hasNext() ? it.next() : null;
}
function readText_(name) { var f = file_(name); return f ? f.getBlob().getDataAsString('UTF-8') : null; }
function readJson_(name) { var t = readText_(name); return t ? JSON.parse(t) : null; }
function writeText_(name, text) {
  var f = file_(name);
  if (f) f.setContent(text); else folder_().createFile(name, text, MimeType.PLAIN_TEXT);
}
function put_(name, data, meta) {
  var n = safe_(name);
  // 前回分を1世代残す
  var cur = readText_(n + '.json');
  if (cur) writeText_(n + '.prev.json', cur);
  writeText_(n + '.json', data);
  var idx = readJson_('index.json') || {};
  if (idx[n]) idx[n].prev = { at: idx[n].at, count: idx[n].count };
  idx[n] = Object.assign({}, idx[n] || {}, meta || {}, { at: Date.now(), size: data.length });
  writeText_('index.json', JSON.stringify(idx));
  writeSheet_(idx);
}
function writeSheet_(idx) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName('保管一覧') || ss.insertSheet('保管一覧');
  var rows = [['アプリ', '件数', '最終保管', '大きさ(KB)', '前回の件数', '前回の保管']];
  Object.keys(idx).sort().forEach(function (k) {
    var m = idx[k];
    rows.push([m.label || k, m.count || 0, m.at ? new Date(m.at) : '', Math.round((m.size || 0) / 1024),
      m.prev ? m.prev.count : '', m.prev && m.prev.at ? new Date(m.prev.at) : '']);
  });
  sh.clear();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground('#fde9c9');
}
