/* ===== Google Apps Script backend (paste into Code.gs of the Sheet's Apps Script project) =====
 * 1. Run setup() once from the editor.  2. Deploy > New deployment > Web app (Execute as: Me, Access: Anyone).
 */
var SAMPARK_CACHE = {};

function samparkSheet_(name) {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    var headers = SAMPARK_TABLES[name];
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e8eef3');
    sh.setFrozenRows(1);
  }
  return sh;
}

function samparkCell_(v) {
  if (v instanceof Date) {
    var tz = Session.getScriptTimeZone();
    var hms = Utilities.formatDate(v, tz, 'HH:mm:ss');
    return hms === '00:00:00' ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : v.toISOString();
  }
  if (v === true) return 'TRUE';
  if (v === false) return 'FALSE';
  return v;
}

var SamparkGasStore = {
  keyOf: function (t) { return t === 'Settings' ? 'key' : 'id'; },
  all: function (t) {
    if (SAMPARK_CACHE[t]) return SAMPARK_CACHE[t];
    var sh = samparkSheet_(t);
    var headers = SAMPARK_TABLES[t];
    var last = sh.getLastRow();
    var rows = [];
    if (last > 1) {
      var vals = sh.getRange(2, 1, last - 1, headers.length).getValues();
      vals.forEach(function (r, i) {
        if (r.join('') === '') return;
        var o = { _row: i + 2 };
        headers.forEach(function (h, j) { o[h] = samparkCell_(r[j]); });
        rows.push(o);
      });
    }
    SAMPARK_CACHE[t] = rows;
    return rows;
  },
  toValues_: function (t, row) {
    return SAMPARK_TABLES[t].map(function (h) {
      var v = row[h];
      if (v === undefined || v === null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      return String(v);
    });
  },
  append: function (t, row) {
    var sh = samparkSheet_(t);
    var next = sh.getLastRow() + 1;
    var vals = this.toValues_(t, row);
    var rng = sh.getRange(next, 1, 1, vals.length);
    rng.setNumberFormat('@');
    rng.setValues([vals]);
    row._row = next;
    if (SAMPARK_CACHE[t]) SAMPARK_CACHE[t].push(row);
  },
  appendMany: function (t, rows) {
    if (!rows.length) return;
    var sh = samparkSheet_(t);
    var next = sh.getLastRow() + 1;
    var self = this;
    var vals = rows.map(function (r) { return self.toValues_(t, r); });
    var rng = sh.getRange(next, 1, vals.length, vals[0].length);
    rng.setNumberFormat('@');
    rng.setValues(vals);
    delete SAMPARK_CACHE[t];
  },
  upsert: function (t, row) {
    var key = this.keyOf(t);
    var rows = this.all(t);
    var found = rows.filter(function (r) { return String(r[key]) === String(row[key]); })[0];
    if (!found) return this.append(t, row);
    var sh = samparkSheet_(t);
    var vals = this.toValues_(t, row);
    sh.getRange(found._row, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
    for (var k in row) found[k] = row[k];
  },
  remove: function (t, id) {
    var key = this.keyOf(t);
    var found = this.all(t).filter(function (r) { return String(r[key]) === String(id); })[0];
    if (found) samparkSheet_(t).deleteRow(found._row);
    delete SAMPARK_CACHE[t];
  },
  savePhoto: function (base64, mime, fileName, folderName) {
    var root = samparkPhotoFolder_();
    var it = root.getFoldersByName(folderName);
    var folder = it.hasNext() ? it.next() : root.createFolder(folderName);
    var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, fileName);
    var file = folder.createFile(blob);
    try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* sharing may be blocked by policy */ }
    return 'https://drive.google.com/file/d/' + file.getId() + '/view';
  },
  now: function () { return new Date(); }
};

function samparkPhotoFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = DriveApp.createFolder('Sampark visit photos');
  props.setProperty('PHOTO_FOLDER_ID', f.getId());
  return f;
}

function samparkRun_(req) {
  SAMPARK_CACHE = {};
  var write = ['submitVisit', 'followUpDone', 'saveRow', 'deleteRow', 'bulkCPs', 'bulkRows'].indexOf(req.action) >= 0;
  var lock = null;
  if (write) { lock = LockService.getScriptLock(); lock.waitLock(30000); }
  try { return SamparkCore(SamparkGasStore).handle(req); }
  finally { if (lock) lock.releaseLock(); }
}

/** Called from the page when it is served by Apps Script */
function api(reqJson) {
  return JSON.stringify(samparkRun_(JSON.parse(reqJson)));
}

/** Called by the page when it is hosted elsewhere (GitHub Pages, Netlify, your website) */
function doPost(e) {
  var req = {};
  try { req = JSON.parse(e.postData.contents); } catch (x) { }
  return ContentService.createTextOutput(JSON.stringify(samparkRun_(req))).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var page = (e && e.parameter && e.parameter.page) || 'sm';
  if (page === 'api') {
    return ContentService.createTextOutput(JSON.stringify({ ok: true, message: 'Sampark API is running' })).setMimeType(ContentService.MimeType.JSON);
  }
  var html = HtmlService.createHtmlOutputFromFile('index').getContent()
    .replace('__SAMPARK_PAGE__', page === 'admin' ? 'admin' : 'sm')
    .replace('__SAMPARK_BASE__', ScriptApp.getService().getUrl());
  var s = {};
  SamparkGasStore.all('Settings').forEach(function (r) { s[r.key] = r.value; });
  return HtmlService.createHtmlOutput(html)
    .setTitle((s.eventName || 'Sampark') + (page === 'admin' ? ' Dashboard' : ' Visit'))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Run this once from the Apps Script editor. Safe to run again: it only fills empty sheets. */
function setup() {
  var seed = samparkSeed();
  var ss = SpreadsheetApp.getActive();
  Object.keys(SAMPARK_TABLES).forEach(function (t) {
    var sh = samparkSheet_(t);
    var heads = SAMPARK_TABLES[t];
    var cur = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
    if (heads.some(function (x, i) { return cur[i] !== x; })) {
      sh.getRange(1, 1, 1, heads.length).setValues([heads]).setFontWeight('bold').setBackground('#f8ecee');
    }
    if (sh.getLastRow() <= 1 && seed[t] && seed[t].length) {
      if (t === 'Settings') {
        seed[t].forEach(function (r) {
          if (r.key === 'adminPin' || r.key === 'viewerPin') r.value = String(Math.floor(100000 + Math.random() * 900000));
        });
      }
      SamparkGasStore.appendMany(t, seed[t]);
    }
  });
  SAMPARK_CACHE = {};
  var have = {};
  SamparkGasStore.all('Settings').forEach(function (r) { have[r.key] = 1; });
  seed.Settings.forEach(function (r) { if (!have[r.key]) SamparkGasStore.append('Settings', r); });
  // Remove the nightly AI trigger left by an earlier version, if any
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'samparkAiNightly') ScriptApp.deleteTrigger(t); });
  var first = ss.getSheetByName('Sheet1');
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
  samparkPhotoFolder_();
  SAMPARK_CACHE = {};
  var s = {};
  SamparkGasStore.all('Settings').forEach(function (r) { s[r.key] = r.value; });
  Logger.log('Setup done. Admin PIN: ' + s.adminPin + '   Viewer PIN: ' + s.viewerPin + '   (also in the Settings sheet)');
}
