/*
 * Surgery audit log – encrypted Google Drive sync with PG sign-in
 *
 * The app locks (encrypts) every unit's data on the phone with the department
 * passphrase before sending it. This script only stores those locked files in a
 * Drive folder. It never sees the passphrase and cannot read patient data.
 *
 * Sign-in: a PG types their email in the app, gets a 6-digit code by email,
 * and enters it. Only emails listed in the "Approved PGs" sheet can sign in.
 * The only personal detail kept is the email address (in the sheet you fill
 * and in the sign-in log).
 *
 * Setup (once): see cloud/SETUP.md on GitHub. In short:
 *   1. Run setup() and allow access when Google asks.
 *   2. Copy the access key from the Execution log.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. Add the PGs' emails to the "Approved PGs" sheet in the Drive folder.
 */

var FOLDER_NAME = 'Surgery audit log sync';
var UNITS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
var KEEP_DAYS = 180;          // history copies older than this go to the bin
var SESSION_DAYS = 180;       // a phone stays signed in this long

function setup() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KEY')) p.setProperty('KEY', rnd_());
  var f = folder_(), sh = sheet_();
  var me = Session.getEffectiveUser().getEmail();
  if (me && !roleOf_(me)) sh.getSheetByName('Approved PGs').appendRow([me, 'all', 'Set up the sync']);
  Logger.log('Drive folder: ' + f.getName());
  Logger.log('Approved PGs sheet: ' + sh.getUrl());
  Logger.log('Access key: ' + p.getProperty('KEY'));
}

/* Replace the access key (if a setup link leaks). Every phone then needs the new link. */
function newKey() { PropertiesService.getScriptProperties().deleteProperty('KEY'); setup(); }

/* Sign every phone out. */
function signOutEveryone() {
  var p = PropertiesService.getScriptProperties(), all = p.getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf('T_') === 0) p.deleteProperty(k); });
}

function doGet() {
  return out_({ ok: true, app: 'surgery-audit-sync', note: 'This address is used by the Surgery audit log app.' });
}

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    var P = PropertiesService.getScriptProperties();
    if (!P.getProperty('KEY')) return out_({ ok: false, error: 'The script is not set up yet: run setup() first.' });
    if (b.key !== P.getProperty('KEY')) return out_({ ok: false, auth: 'key', error: 'Wrong access key.' });
    if (b.action === 'ping') return out_({ ok: true, app: 'surgery-audit-sync', v: 2 });

    /* ----- sign-in ----- */
    if (b.action === 'login') {
      var em = clean_(b.email);
      if (!roleOf_(em)) return out_({ ok: false, error: 'This email is not on the approved list. Ask the PG who manages the audit to add it.' });
      var c = CacheService.getScriptCache(), sent = +(c.get('N_' + em) || 0);
      if (sent >= 5) return out_({ ok: false, error: 'Too many codes asked for. Try again in an hour.' });
      var code = String(Math.floor(100000 + Math.random() * 900000));
      c.put('C_' + em, JSON.stringify({ code: code, tries: 0 }), 600);
      c.put('N_' + em, String(sent + 1), 3600);
      MailApp.sendEmail(em, 'Audit log sign-in code: ' + code,
        'Your sign-in code for the Surgery audit log is ' + code + '.\n\nIt works for 10 minutes. If you did not ask for it, ignore this email.');
      log_(em, 'code sent', '');
      return out_({ ok: true });
    }
    if (b.action === 'verify') {
      var ev = clean_(b.email), cache = CacheService.getScriptCache(), s = cache.get('C_' + ev);
      if (!s) return out_({ ok: false, error: 'The code has expired. Ask for a new one.' });
      s = JSON.parse(s);
      if (String(b.code).trim() !== s.code) {
        s.tries++;
        if (s.tries >= 5) cache.remove('C_' + ev); else cache.put('C_' + ev, JSON.stringify(s), 600);
        return out_({ ok: false, error: s.tries >= 5 ? 'Too many wrong codes. Ask for a new one.' : 'That code is not right.' });
      }
      cache.remove('C_' + ev);
      var tok = rnd_();
      P.setProperty('T_' + hash_(tok), JSON.stringify({ email: ev, at: Date.now() }));
      log_(ev, 'signed in', '');
      return out_({ ok: true, token: tok, email: ev, role: roleOf_(ev) });
    }

    /* ----- everything else needs a signed-in phone ----- */
    var t = P.getProperty('T_' + hash_(String(b.token || '')));
    t = t && JSON.parse(t);
    if (!t || Date.now() - t.at > SESSION_DAYS * 864e5) return out_({ ok: false, auth: 'login', error: 'Please sign in again.' });
    var who = t.email, role = roleOf_(who);
    if (!role) return out_({ ok: false, auth: 'login', error: 'Your email has been removed from the approved list.' });
    var canAll = /\ball\b/.test(role), canRead = function (u) { return canAll || /presenter/.test(role) || has_(role, u) || u === '_check'; };
    var canWrite = function (u) { return canAll || has_(role, u) || u === '_check'; };

    var root = folder_();

    if (b.action === 'whoami') return out_({ ok: true, email: who, role: role });

    if (b.action === 'list') {
      if (!canAll && !/presenter/.test(role)) return out_({ ok: false, error: 'Only the presenter can load all units. Ask for "presenter" to be added next to your email in the sheet.' });
      var it = root.getFiles(), units = [];
      while (it.hasNext()) {
        var f = it.next(), m = /^unit_(I|II|III|IV|V|VI)\.json$/.exec(f.getName());
        if (m) { var d0 = JSON.parse(f.getBlob().getDataAsString()); units.push({ unit: m[1], updated: d0.updated, by: d0.by || '' }); }
      }
      log_(who, 'loaded all units', '');
      return out_({ ok: true, units: units });
    }

    var unit = String(b.unit);
    if (UNITS.indexOf(unit) < 0 && unit !== '_check') return out_({ ok: false, error: 'Unknown unit.' });
    var name = 'unit_' + unit + '.json';

    if (b.action === 'get') {
      if (!canRead(unit)) return out_({ ok: false, error: 'Your email is not approved for Unit ' + unit + '.' });
      var g = file_(root, name);
      if (!g) return out_({ ok: true, missing: true });
      var d = JSON.parse(g.getBlob().getDataAsString());
      if (unit !== '_check' && !b.why) log_(who, 'downloaded', unit);
      return out_({ ok: true, updated: d.updated, by: d.by || '', data: d.data });
    }

    if (b.action === 'put') {
      if (!canWrite(unit)) return out_({ ok: false, error: 'Your email is approved for Unit ' + role + ', not Unit ' + unit + '. Check the unit at the top of the app.' });
      if (!b.data || typeof b.data.ct !== 'string' || typeof b.data.iv !== 'string') return out_({ ok: false, error: 'Only locked (encrypted) data is accepted.' });
      var lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try {
        var cur = file_(root, name), old = cur ? cur.getBlob().getDataAsString() : null, oj = old ? JSON.parse(old) : null;
        if (cur && !b.force && oj.updated !== b.base) return out_({ ok: false, conflict: true, updated: oj.updated, by: oj.by || '' });
        var now = new Date().toISOString();
        var txt = JSON.stringify({ unit: unit, updated: now, by: who, data: b.data });
        if (unit !== '_check') {
          var h = sub_(root, 'history');
          if (cur && b.force) { h.createFile('unit_' + unit + '_replaced_' + oj.updated.replace(/[:.]/g, '-') + '.json', old, 'application/json'); log_(who, 'replaced the Drive copy', unit); }
          put_(h, 'unit_' + unit + '_' + now.slice(0, 10) + '.json', txt);
          prune_(h);
          var dk = 'L_' + hash_(who + unit + now.slice(0, 10)), cc = CacheService.getScriptCache();
          if (!cc.get(dk)) { cc.put(dk, '1', 21600); log_(who, 'synced', unit); }
        }
        put_(root, name, txt);
        return out_({ ok: true, updated: now });
      } finally { lock.releaseLock(); }
    }

    return out_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  }
}

/* ---------- approved list and log (a Google Sheet in the folder) ---------- */
function sheet_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('SHEET');
  if (id) { try { var s0 = SpreadsheetApp.openById(id); if (!DriveApp.getFileById(id).isTrashed()) return s0; } catch (e) {} }
  var s = SpreadsheetApp.create('Audit sync – approved PGs and sign-in log');
  var a = s.getSheets()[0];
  a.setName('Approved PGs');
  a.appendRow(['Email', 'Access (a unit such as III, or "presenter", or "all")', 'Note']);
  a.setFrozenRows(1);
  var l = s.insertSheet('Log');
  l.appendRow(['Time', 'Email', 'What', 'Unit']);
  l.setFrozenRows(1);
  DriveApp.getFileById(s.getId()).moveTo(folder_());
  p.setProperty('SHEET', s.getId());
  return s;
}
function roleOf_(email) {
  if (!email) return '';
  var v = sheet_().getSheetByName('Approved PGs').getDataRange().getValues();
  var roles = [];
  for (var i = 1; i < v.length; i++) if (clean_(v[i][0]) === email && String(v[i][1]).trim()) roles.push(String(v[i][1]).trim());
  return roles.join(', ');
}
function has_(role, u) { return role.split(/[\s,;]+/).indexOf(u) >= 0; }
function log_(email, what, unit) {
  try { sheet_().getSheetByName('Log').appendRow([new Date(), email, what, unit]); } catch (e) {}
}

/* ---------- helpers ---------- */
function folder_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('FOLDER');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  var n = DriveApp.createFolder(FOLDER_NAME);
  p.setProperty('FOLDER', n.getId());
  return n;
}
function sub_(parent, name) { var it = parent.getFoldersByName(name); return it.hasNext() ? it.next() : parent.createFolder(name); }
function file_(folder, name) { var it = folder.getFilesByName(name); return it.hasNext() ? it.next() : null; }
function put_(folder, name, txt) { var f = file_(folder, name); if (f) f.setContent(txt); else folder.createFile(name, txt, 'application/json'); }
function prune_(h) {
  var cut = Date.now() - KEEP_DAYS * 864e5, it = h.getFiles();
  while (it.hasNext()) { var f = it.next(); if (f.getDateCreated().getTime() < cut) f.setTrashed(true); }
}
function clean_(s) { return String(s || '').trim().toLowerCase(); }
function rnd_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }
function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
