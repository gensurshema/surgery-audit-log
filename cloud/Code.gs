/*
 * Surgery audit log – unit PINs and encrypted storage in a Google Sheet
 *
 * Who can do what:
 *   Unit PIN (6 digits)   open one unit, add and update its entries. Many phones at once. OPD numbers are for PGs: the app keeps to that.
 *   Unit master key       for the unit's PGs: the same, and delete, restore from Trash, and change the PIN.
 *                         It works on two phones of the unit for each month of the audit. A place lasts until the end of
 *                         the next month, so that a month can be finished. For the new month the key is entered once more.
 *                         Only the app developer can free a place.
 *   Presenter key         read all six units for the presentation. Cannot change any entry; can change the Sunday roster and keep its own numbers from units' sheets.
 *   Access key            the app developer's own key: makes and resets the PINs and keys above. Each time it also
 *                         needs a 6-digit code, which this script emails to the Google account that owns it.
 *
 * Every patient, OPD day and scopy is one row in the sheet "Audit log data", locked (encrypted) on the
 * phone before it is sent. The sheet shows dates, times and units, never patient details or names.
 *   Unit I … Unit VI      the current entries
 *   Trash                 deleted entries, with the date and time. Nothing is ever removed from here.
 *   History               the earlier version each time an entry is changed
 *   Log                   phones joining, PIN changes, locked PINs
 *   Presenter             numbers the presenter took from a unit's sheet, one locked row for each unit and month
 * Not locked: which unit has which Sunday OPD (only the date and the unit), so that two units do not enter the same one,
 * and changes of the Sunday roster made by the presenter.
 * Each row also has the ID of the phone that saved it, so that a wrong entry can be traced to a phone. The ID is made
 * from a random secret that stays on that phone. It says nothing about the phone or its owner, and cannot be borrowed.
 * This script refuses a delete that does not come from a phone holding the unit's master key.
 *
 * PINs and keys are never stored here, only one-way fingerprints of them. The keys that open the data are
 * stored locked, in the script's own settings and not in the sheet. Whoever controls this Google account
 * controls the audit: protect it with 2-Step Verification.
 *
 * Feedback sent from the app goes to a separate sheet, "Audit log feedback", with no name or email.
 *
 * Setup (once): see cloud/SETUP.md on GitHub. In short:
 *   1. Run setup() and allow access when Google asks.
 *   2. Copy the access key from the Execution log.
 *   3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *   4. In the app, open the hidden App developer page and paste the access key.
 *
 * Updating this script: paste the new version over the old one, save, run setup() once and allow what Google
 * asks for (do this first: until it is allowed, the app cannot reach the deployed script), then
 * Deploy > Manage deployments > pencil > Version: New version > Deploy. The address stays the same.
 */

var FOLDER_NAME = 'Surgery audit log sync';
var UNITS = ['I', 'II', 'III', 'IV', 'V', 'VI'];
var KINDS = ['patients', 'opd', 'scopies', 'conflicts', 'signoffs'];
var KIND_NAMES = { patients: 'Patient', opd: 'OPD day', scopies: 'OPD scopy', conflicts: 'Edit to review', signoffs: 'Month sign-off' };
var SESSION_DAYS = 180;       // a phone not used for this long has to enter the PIN again
var MASTER_PHONES = 2;        // phones of one unit that can use the master key in one month
var TRIES = 5;                // wrong PINs in a row before a pause
var PAUSES = [15, 60, 360];   // minutes: first pause, second, every later one
var TRIES_PER_DAY = 30;       // wrong PINs a day for one unit
var CODE_MINUTES = 10;        // an emailed developer code works this long, once
var DEV_MINUTES = 15;         // and then opens the developer page for this long, on that phone only
var CODES_PER_HOUR = 5;
var ZONE = 'Asia/Kolkata';
var COLS = { unit: ['ID', 'What', 'Number', 'Saved', 'Status', 'Locked data', 'Phone'],
  Trash: ['Deleted', 'Unit', 'What', 'ID', 'Restored', 'Deleted by (locked)', 'Locked data', 'Phone that deleted it', 'Phone before'],
  History: ['Changed', 'Unit', 'What', 'ID', 'Locked earlier version', 'Phone', 'Saved'], Log: ['Time', 'What', 'Unit', 'Phone'],
  Presenter: ['Month and unit', 'Number', 'Saved', 'Locked data', 'Phone'] };

function setup() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KEY')) p.setProperty('KEY', rnd_());
  if (!p.getProperty('SALT')) p.setProperty('SALT', rnd_());
  folder_();
  UNITS.map(function (u) { return 'Unit ' + u; }).concat(['Trash', 'History', 'Log']).forEach(function (n) {   // headings added in later versions
    var h = COLS[n] || COLS.unit; data_().getSheetByName(n).getRange(1, 1, 1, h.length).setValues([h]); });
  data_().getSheetByName('History').getRange('G2:G').setNumberFormat('dd/MM/yyyy HH:mm:ss');
  Logger.log('Audit log data sheet: ' + data_().getUrl());
  Logger.log('Developer codes are emailed to: ' + owner_());
  Logger.log('Access key (only for the app developer): ' + p.getProperty('KEY'));
}

function doGet() {
  return out_({ ok: true, app: 'surgery-audit-sync', note: 'This address is used by the Surgery audit log app.' });
}

function doPost(e) {
  try {
    var b = JSON.parse(e.postData.contents);
    var P = PropertiesService.getScriptProperties();
    if (!P.getProperty('KEY') || !P.getProperty('SALT')) return out_({ ok: false, error: 'The script is not set up yet: run setup() first.' });
    if (b.action === 'feedback') return out_(feedback_(b));
    if (b.action === 'usage') return out_(usage_(b));
    if (b.action === 'ping') return out_({ ok: true, app: 'surgery-audit-sync', v: 12, salt: P.getProperty('SALT'),
      units: UNITS.filter(function (u) { var x = unit_(P, u); return x && x.pin; }) });
    if (b.action === 'join') return out_(join_(P, b));
    if (b.action === 'admin') {
      if (!b.key || hash_(String(b.key)) !== hash_(P.getProperty('KEY'))) return out_({ ok: false, auth: 'key', error: 'Wrong access key.' });
      if (b.do === 'hello') return out_({ ok: true });
      if (b.do === 'code') return out_(devCode_(P));
      if (b.do === 'verify') return out_(devVerify_(P, b));
      var D = JSON.parse(P.getProperty('DEVS') || '{}');
      if (!b.dev || D.h !== hash_(String(b.dev)) || !(D.until > Date.now())) return out_({ ok: false, auth: 'code', error: 'This page needs a code from your email. Ask for a new one.' });
      return out_(admin_(P, b));
    }

    /* ----- everything else needs a phone that has joined ----- */
    var th = 'T_' + hash_(String(b.token || '')), t = P.getProperty(th);
    t = t && JSON.parse(t);
    if (!t || Date.now() - t.at > SESSION_DAYS * 864e5) return out_({ ok: false, auth: 'login', error: 'This phone has to join again: enter the PIN.' });
    var pres = t.lvl === 'presenter', unit = pres ? String(b.unit) : t.unit, U = unit_(P, unit);
    var ep = pres ? (JSON.parse(P.getProperty('PRES') || '{}').ep || 0) : (U && U.ep && U.ep[t.lvl]) || 0;
    if (t.ep !== ep) return out_({ ok: false, auth: 'login', error: 'The PIN or key was changed. Join again with the new one.' });
    if (Date.now() - t.at > 7 * 864e5) { t.at = Date.now(); P.setProperty(th, JSON.stringify(t)); }
    if (!t.ph && ph_(b.ph)) { t.ph = phone_(P, b.ph); P.setProperty(th, JSON.stringify(t)); }   // joined before phones had an ID
    var ph = t.ph || '~' + phone_(P, th);
    if (!U) return out_({ ok: false, error: 'Unit ' + unit + ' has not been set up yet.' });
    if (!pres && b.unit && b.unit !== t.unit) return out_({ ok: false, error: 'This phone joined Unit ' + t.unit + ', not Unit ' + b.unit + '.' });

    var lvl = t.lvl === 'master' && !holds_(P, unit, ph) ? 'pin' : t.lvl;   // the master key has to be entered again each month

    if (b.action === 'pull') { var got = pull_(P, unit, +b.since || 0, pres ? null : seen_(unit, b.dev, ph), ph); if (!pres) { got.mon = month_(); got.mks = t.lvl === 'master' ? months_(P, unit, ph) : []; got.mk = got.mks.indexOf(got.mon) >= 0; got.sun = suns_(P); got.opd = 1; } got.ros = roster_(P); return out_(got); }
    if (pres && b.action === 'roster') return out_(setRoster_(P, b, ph));
    if (pres && b.action === 'psheets') return out_(sheets_(b));
    if (pres && b.action === 'psheet') return out_(sheetSave_(b, unit, ph));
    if (pres) return out_({ ok: false, error: 'The presenter key can only read.' });
    if (b.action === 'push') return out_(push_(P, unit, lvl, b, ph));
    if (b.action === 'sunday') return out_(sunday_(P, unit, b));

    /* ----- master key only ----- */
    if (t.lvl === 'master' && lvl !== 'master') return out_({ ok: false, auth: 'month', error: 'The master key has to be entered once for each month. Enter it again on this phone.' });
    if (lvl !== 'master') return out_({ ok: false, auth: 'master', error: 'Only the unit\'s master key can do this.' });
    if (b.action === 'trash') return out_(trash_(unit));
    if (b.action === 'restore') return out_(restore_(P, unit, String(b.id), ph));
    if (b.action === 'trace') return out_(trace_(unit));
    if (b.action === 'history') return out_(history_(unit, String(b.id)));
    if (b.action === 'setpin') return out_(setPin_(P, unit, b, 'master key holder'));
    if (b.action === 'unlock') { P.deleteProperty('X_' + unit); P.deleteProperty('X_ANY'); log_('PIN unlocked by the master key holder', unit, ph); return out_({ ok: true }); }
    return out_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  }
}

/* ---------- joining with a PIN, a master key or the presenter key ----------
   The phone never sends the PIN itself, only a fingerprint made from it. */
function join_(P, b) {
  return locked_(function () {
    var lvl = String(b.lvl), a = String(b.auth || ''), tok = rnd_(), me = ph_(b.ph) ? phone_(P, b.ph) : '';
    if (!b.auths && !/^[A-Za-z0-9+\/=]{40,100}$/.test(a)) return { ok: false, error: 'Enter the PIN.' };
    if (lvl === 'presenter') {
      var R = JSON.parse(P.getProperty('PRES') || '{}');
      if (!R.h) return { ok: false, error: 'The presenter key has not been made yet. Ask the app developer.' };
      if (R.h !== hash_(a)) return { ok: false, error: 'That presenter key is not right.' };
      var w = {};
      UNITS.forEach(function (u) { var x = unit_(P, u); if (x && x.pw) w[u] = x.pw; });
      clean_(P);
      P.setProperty('T_' + hash_(tok), JSON.stringify({ lvl: lvl, at: Date.now(), ep: R.ep || 0, ph: me }));
      log_('Presenter key used on a phone', '', me);
      return { ok: true, token: tok, lvl: lvl, w: w };
    }
    if (lvl !== 'master') lvl = 'pin';
    var unit = String(b.unit || ''), hits;
    if (b.auths) {
      /* no unit given: the PIN itself says which unit it is. The phone sends one fingerprint for each unit */
      var A = b.auths;
      hits = UNITS.filter(function (u) { var x = unit_(P, u); return x && x[lvl] && A[u] && x[lvl].h === hash_(String(A[u])); });
      if (hits.length > 1) return { ok: false, error: 'Two units have the same ' + (lvl === 'pin' ? 'PIN' : 'master key') + '. Ask the app developer for a new one.' };
      unit = hits[0] || '';
      if (lvl === 'master' && !unit) return { ok: false, error: 'That master key is not right.' };
      if (lvl === 'pin') { var no = guess_(P, 'ANY', !!unit); if (no) return no; }
    }
    var U = unit_(P, unit);
    if (!U || !U[lvl]) return { ok: false, error: 'Unit ' + unit + ' has no PIN yet. Ask the app developer.' };
    if (!b.auths) {
      if (lvl === 'master') { if (U.master.h !== hash_(a)) return { ok: false, error: 'That master key is not right for Unit ' + unit + '.' }; }
      else { var bad = guess_(P, unit, U.pin.h === hash_(a)); if (bad) return bad; }
    }
    if (lvl === 'master') { var mon = okMon_(b.mon), full = take_(P, unit, me, mon); if (full) return full; }
    clean_(P);
    P.setProperty('T_' + hash_(tok), JSON.stringify({ unit: unit, lvl: lvl, at: Date.now(), ep: (U.ep && U.ep[lvl]) || 0, ph: me }));
    log_(lvl === 'master' ? 'A phone joined with the master key' : 'A phone joined with the PIN', unit, me);
    return { ok: true, token: tok, unit: unit, lvl: lvl, w: U[lvl].w, mon: lvl === 'master' ? mon : month_(), mks: lvl === 'master' ? months_(P, unit, me) : [] };
  });
}

/* ---------- the master key works on two phones of a unit for each month of the audit ----------
   Only the phone's ID and the time are kept: { "2026-12": [{ ph, at }, ...], ... }.
   A place counts while its month is this one or the one before, or for as long after the key was entered for an older month. */
function places_(P, unit) {
  var h = JSON.parse(P.getProperty('M_' + unit) || '{}');
  if (h.mon) { var o = {}; o[h.mon] = h.L || []; return o; }              // saved by the version before this one
  return h;
}
function savePlaces_(P, unit, h) { Object.keys(h).sort().reverse().forEach(function (m, i) { if (i > 12 || !h[m].length) delete h[m]; }); P.setProperty('M_' + unit, JSON.stringify(h)); }
function before_() { var m = month_().split('-'), y = +m[0], n = +m[1] - 1; if (!n) { n = 12; y--; } return y + '-' + (n < 10 ? '0' : '') + n; }
function months_(P, unit, ph) {
  var h = places_(P, unit), cut = before_();
  return Object.keys(h).filter(function (m) { return h[m].some(function (x) { return x.ph === ph && (m >= cut || Utilities.formatDate(new Date(x.at), ZONE, 'yyyy-MM-dd').slice(0, 7) >= cut); }); });
}
function holds_(P, unit, ph) { return months_(P, unit, ph).length > 0; }
function okMon_(m) { return /^20\d\d-(0[1-9]|1[0-2])$/.test(String(m || '')) && m <= month_() ? String(m) : month_(); }
function take_(P, unit, me, mon) {
  if (!me) return { ok: false, error: 'Update the app first, then enter the master key.' };
  var h = places_(P, unit), L = h[mon] = h[mon] || [], mine = L.filter(function (x) { return x.ph === me; })[0], now = new Date().toISOString();
  if (mine) mine.at = now;
  else if (L.length >= MASTER_PHONES) {
    log_('Master key refused: already on ' + MASTER_PHONES + ' phones for ' + mon, unit, me);
    return { ok: false, full: 1, error: 'Unit ' + unit + '\'s master key is already in use on ' + MASTER_PHONES + ' phones for that month. If a PG has changed phones, contact the app developer to free a place.' };
  } else L.push({ ph: me, at: now });
  savePlaces_(P, unit, h);
  return null;
}

/* ---------- the presenter's own numbers for units that gave a sheet: one locked row for each unit and month ---------- */
function ptab_() {
  var s = data_(), t = s.getSheetByName('Presenter');
  if (!t) { t = s.insertSheet('Presenter'); t.appendRow(COLS.Presenter); t.setFrozenRows(1); t.getRange('C2:C').setNumberFormat('dd/MM/yyyy HH:mm:ss'); }
  return t;
}
function prows_(t) { var n = t.getLastRow() - 1; return n < 1 ? [] : t.getRange(2, 1, n, 4).getValues(); }
function sheets_(b) {
  var k = '#' + String(b.mon) + ' ';
  return locked_(function () {
    return { ok: true, rows: prows_(ptab_()).filter(function (r) { return String(r[0]).indexOf(k) === 0; }).map(function (r) { return { u: String(r[0]).slice(k.length), rev: +r[1], ct: String(r[3]).slice(2) }; }) };
  });
}
function sheetSave_(b, unit, ph) {
  if (!/^20\d\d-\d\d$/.test(String(b.mon))) return { ok: false, error: 'Bad month.' };
  if (!ct_(b.ct)) return { ok: false, error: 'Only locked (encrypted) entries are accepted.' };
  if (b.ct.length > 49000) return { ok: false, error: 'It is too long to save. Shorten its text.' };
  return locked_(function () {
    var t = ptab_(), L = prows_(t), id = '#' + b.mon + ' ' + unit, i;
    for (i = 0; i < L.length; i++) if (String(L[i][0]) === id) break;
    var has = i < L.length, rev = has ? +L[i][1] : 0;
    if (rev !== (+b.base || 0)) return has ? { ok: true, row: { rev: rev, ct: String(L[i][3]).slice(2) } } : { ok: true, row: null, rev: 0 };   // changed on another phone since: it joins the two and sends again
    var row = [id, rev + 1, new Date(), 'x:' + b.ct, ph];
    if (has) t.getRange(i + 2, 1, 1, 5).setValues([row]); else t.appendRow(row);
    return { ok: true, rev: rev + 1 };
  });
}

/* ---------- changes of the Sunday roster: [["2026-12-13", "V"], ...] = from that Sunday on, the order I to VI goes on from this unit ---------- */
function roster_(P) { return JSON.parse(P.getProperty('ROS') || '[]'); }
function setRoster_(P, b, ph) {
  return locked_(function () {
    var d = String(b.from || ''), u = String(b.u || '');
    if (!/^20\d\d-\d\d-\d\d$/.test(d) || d < '2026-10-04' || new Date(d + 'T00:00:00Z').getUTCDay() !== 0 || (u && UNITS.indexOf(u) < 0)) return { ok: false, error: 'Bad date.' };
    var L = roster_(P).filter(function (x) { return x[0] !== d; });
    if (u) L.push([d, u]);
    L.sort(function (a, c) { return a[0] < c[0] ? -1 : 1; });
    P.setProperty('ROS', JSON.stringify(L.slice(-40)));
    log_('Sunday roster ' + (u ? 'changed from ' + d + ': Unit ' + u : 'change of ' + d + ' taken back') + ', by the presenter', '', ph);
    return { ok: true, ros: L.slice(-40) };
  });
}

/* ---------- Sunday duties: { "2026-12-06": ["IV"], ... }. A date and a unit, nothing else ---------- */
function suns_(P) { return JSON.parse(P.getProperty('SUN') || '{}'); }
function sunday_(P, unit, b) {
  return locked_(function () {
    var mon = String(b.mon || ''), D = (b.dates || []).map(String);
    if (!/^20\d\d-\d\d$/.test(mon) || D.length > 5 || D.some(function (d) { return !/^20\d\d-\d\d-\d\d$/.test(d) || d.slice(0, 7) !== mon || new Date(d + 'T00:00:00Z').getUTCDay() !== 0; })) return { ok: false, error: 'Bad date.' };
    var S = suns_(P), was = JSON.stringify(S);
    Object.keys(S).forEach(function (d) { if (d.slice(0, 7) === mon) S[d] = S[d].filter(function (u) { return u !== unit; }); });
    D.forEach(function (d) { S[d] = (S[d] || []).concat(unit); });
    Object.keys(S).sort().reverse().forEach(function (d, i) { if (!S[d].length || i > 60) delete S[d]; });
    if (JSON.stringify(S) !== was) P.setProperty('SUN', JSON.stringify(S));
    return { ok: true, sun: S };
  });
}
function month_() { return day_().slice(0, 7); }

/* counts wrong PINs, for one unit or ('ANY') for joining without naming the unit. Returns the refusal, or nothing if all is well */
function guess_(P, who, right) {
  var k = 'X_' + who, X = JSON.parse(P.getProperty(k) || '{}'), now = Date.now(), day = day_(), any = who === 'ANY', of = any ? '' : ' for Unit ' + who;
  if (X.day !== day) { X.day = day; X.dn = 0; }
  if (X.until > now) return { ok: false, wait: Math.ceil((X.until - now) / 6e4), error: 'Too many wrong PINs' + of + '. Try again in ' + mins_(X.until - now) + (any ? '.' : ', or ask the master key holder to unlock it.') + ' Phones that have already joined keep working.' };
  if (right) { if (X.n || X.p) P.setProperty(k, JSON.stringify({ day: X.day, dn: X.dn })); return null; }
  X.n = (X.n || 0) + 1; X.dn = (X.dn || 0) + 1;
  var msg = 'That PIN is not right' + of + '.';
  if (X.n >= TRIES || X.dn >= TRIES_PER_DAY) {
    var m = X.dn >= TRIES_PER_DAY ? 1440 : PAUSES[Math.min(X.p || 0, PAUSES.length - 1)];
    X.until = now + m * 6e4; X.n = 0; X.p = (X.p || 0) + 1;
    msg += ' Too many tries: wait ' + mins_(m * 6e4) + '.';
    log_('PIN locked for ' + mins_(m * 6e4) + ' after wrong tries', any ? '' : who);
  } else msg += ' ' + (TRIES - X.n) + (TRIES - X.n === 1 ? ' try' : ' tries') + ' left.';
  P.setProperty(k, JSON.stringify(X));
  return { ok: false, error: msg };
}

/* ---------- the app developer's emailed code ----------
   The address is always the Google account that owns this script. It cannot be chosen by, and is never told to, the app. */
function owner_() { return Session.getEffectiveUser().getEmail(); }
function devCode_(P) {
  return locked_(function () {
    var now = Date.now(), sent = JSON.parse(P.getProperty('DEVR') || '[]').filter(function (t) { return now - t < 36e5; });
    if (sent.length >= CODES_PER_HOUR) return { ok: false, error: 'Too many codes were asked for. Try again in ' + mins_(36e5 - (now - sent[0])) + '.' };
    var id = rnd_(), code = String(parseInt(rnd_().slice(0, 12), 16) % 1000000);
    while (code.length < 6) code = '0' + code;
    MailApp.sendEmail(owner_(), 'Audit log developer code: ' + code,
      'Your code for the App developer page of the Surgery audit log is ' + code + '.\n\n' +
      'It works once, for ' + CODE_MINUTES + ' minutes, on the phone that asked for it.\n\n' +
      'If you did not ask for it, someone has your access key. Do not share this code. Open the page yourself and use "Replace the access key".');
    sent.push(now);
    P.setProperty('DEVR', JSON.stringify(sent));
    P.setProperty('DEVC', JSON.stringify({ id: hash_(id), h: hash_(id + '|' + code), until: now + CODE_MINUTES * 6e4, n: 0 }));
    return { ok: true, id: id };
  });
}
function devVerify_(P, b) {
  return locked_(function () {
    var c = JSON.parse(P.getProperty('DEVC') || '{}'), id = String(b.id || ''), now = Date.now();
    if (!c.h || c.id !== hash_(id) || !(c.until > now)) return { ok: false, again: 1, error: 'That code is no longer valid. Ask for a new one.' };
    if (c.h !== hash_(id + '|' + String(b.code || ''))) {
      c.n++;
      if (c.n >= TRIES) { P.deleteProperty('DEVC'); log_('Developer code cancelled after wrong tries', ''); return { ok: false, again: 1, error: 'Too many wrong tries. Ask for a new code.' }; }
      P.setProperty('DEVC', JSON.stringify(c));
      return { ok: false, error: 'That code is not right. ' + (TRIES - c.n) + (TRIES - c.n === 1 ? ' try' : ' tries') + ' left.' };
    }
    var dev = rnd_();
    P.deleteProperty('DEVC');
    P.setProperty('DEVS', JSON.stringify({ h: hash_(dev), until: now + DEV_MINUTES * 6e4 }));
    log_('App developer page opened with an emailed code', '');
    return { ok: true, dev: dev, mins: DEV_MINUTES, status: status_(P) };
  });
}

/* ---------- the app developer: make and reset PINs and keys ---------- */
function status_(P) {
  var st = {}, any = JSON.parse(P.getProperty('X_ANY') || '{}').until > Date.now();
  UNITS.forEach(function (u) {
    var x = unit_(P, u), X = JSON.parse(P.getProperty('X_' + u) || '{}'), D = JSON.parse(P.getProperty('D_' + u) || '{}'), last = {};
    Object.keys(D).forEach(function (k) { var d = D[k]; if (d.ph && d.t) last[d.ph] = new Date(d.t).toISOString(); });
    st[u] = { ready: !!(x && x.pin && x.master), pinAt: x && x.pin && x.pin.at, masterAt: x && x.master && x.master.at, own: (x && x.own) || null, mks: seats_(P, u, last), locked: any || X.until > Date.now() };
  });
  return { ok: true, max: MASTER_PHONES, mon: month_(), units: st, presAt: JSON.parse(P.getProperty('PRES') || '{}').at || null, sheet: 'https://docs.google.com/spreadsheets/d/' + P.getProperty('DATA') };
}
function seats_(P, u, last) {   // this month and the one before always; an older one while someone holds it
  var h = places_(P, u), M = [month_(), before_()];
  Object.keys(h).sort().reverse().forEach(function (m) { if (M.indexOf(m) < 0) M.push(m); });
  return M.map(function (m) { return { mon: m, L: (h[m] || []).map(function (x) { return { ph: x.ph, at: x.at, seen: last[x.ph] || null }; }) }; }).filter(function (x, i) { return i < 2 || x.L.length; });
}
function admin_(P, b) {
  if (b.do === 'status') return status_(P);
  if (b.do === 'usage') return { ok: true, rows: urows_(usageSheet_()).slice(-400) };
  return locked_(function () {
    var now = new Date().toISOString();
    if (b.do === 'unit') {
      if (UNITS.indexOf(b.unit) < 0) return { ok: false, error: 'Unknown unit.' };
      var U = unit_(P, b.unit) || { ep: {} };
      if (!U.own) { if (!wrap_(b.own)) return { ok: false, error: 'Missing unit key.' }; U.own = b.own; }
      else if (b.own && JSON.stringify(b.own) !== JSON.stringify(U.own)) return { ok: false, error: 'Unit ' + b.unit + ' was set up from another phone a moment ago. Open this page again.' };
      ['pin', 'master'].forEach(function (k) {
        var n = b[k]; if (!n) return;
        if (!n.auth || !wrap_(n.w)) throw new Error('Incomplete ' + k + '.');
        U[k] = { h: hash_(n.auth), w: n.w, at: now };
        if (n.out) U.ep[k] = (U.ep[k] || 0) + 1;
      });
      if (b.pw) { if (!wrap_(b.pw)) throw new Error('Incomplete presenter key.'); U.pw = b.pw; }
      P.setProperty('U_' + b.unit, JSON.stringify(U));
      P.deleteProperty('X_' + b.unit);
      if (b.master) P.deleteProperty('M_' + b.unit);   // a new key starts with both places free
      if (b.pin) log_('PIN set by the app developer', b.unit);
      if (b.master) log_('Master key set by the app developer', b.unit);
      return { ok: true };
    }
    if (b.do === 'presenter') {
      if (!b.auth) return { ok: false, error: 'Missing key.' };
      UNITS.forEach(function (u) { var x = unit_(P, u), w = (b.w || {})[u]; if (x && w) { if (!wrap_(w)) throw new Error('Incomplete presenter key.'); x.pw = w; P.setProperty('U_' + u, JSON.stringify(x)); } });
      var R = JSON.parse(P.getProperty('PRES') || '{}');
      P.setProperty('PRES', JSON.stringify({ h: hash_(b.auth), at: now, ep: (R.ep || 0) + 1 }));
      log_('Presenter key set by the app developer', '');
      return { ok: true };
    }
    if (b.do === 'unlock') { P.deleteProperty('X_' + b.unit); P.deleteProperty('X_ANY'); return { ok: true }; }
    if (b.do === 'mkfree') {
      if (UNITS.indexOf(b.unit) < 0) return { ok: false, error: 'Unknown unit.' };
      var h = places_(P, b.unit), fm = b.mon ? String(b.mon) : month_();
      if (h[fm]) { h[fm] = h[fm].filter(function (x) { return x.ph !== String(b.phone); }); savePlaces_(P, b.unit, h); }
      log_('Master key place freed by the app developer', b.unit, String(b.phone).slice(0, 12));
      return { ok: true };
    }
    if (b.do === 'signout') {
      var S = unit_(P, b.unit); if (!S) return { ok: false, error: 'Unknown unit.' };
      S.ep = { pin: ((S.ep || {}).pin || 0) + 1, master: ((S.ep || {}).master || 0) + 1 };
      P.setProperty('U_' + b.unit, JSON.stringify(S));
      log_('All phones signed out by the app developer', b.unit);
      return { ok: true };
    }
    if (b.do === 'newkey') {
      var nk = String(b.newKey || '');
      if (!/^[0-9a-f]{64}$/.test(nk)) return { ok: false, error: 'Bad new key.' };
      UNITS.forEach(function (u) { if (unit_(P, u) && !wrap_((b.own || {})[u])) throw new Error('Unit ' + u + ' is missing from the new key.'); });
      UNITS.forEach(function (u) { var x = unit_(P, u); if (x) { x.own = b.own[u]; P.setProperty('U_' + u, JSON.stringify(x)); } });
      P.setProperty('KEY', nk);
      log_('Access key replaced by the app developer', '');
      return { ok: true };
    }
    return { ok: false, error: 'Unknown action.' };
  });
}
function setPin_(P, unit, b, who) {
  return locked_(function () {
    var U = unit_(P, unit), n = b.pin;
    if (!n || !n.auth || !wrap_(n.w)) return { ok: false, error: 'Incomplete PIN.' };
    /* a PIN has to belong to one unit only, because the PIN alone says which unit a phone joins */
    if (UNITS.some(function (u) { var x = unit_(P, u); return u !== unit && x && x.pin && (b.all || {})[u] && x.pin.h === hash_(String(b.all[u])); })) return { ok: false, error: 'That PIN cannot be used. Choose another one.' };
    U.pin = { h: hash_(n.auth), w: n.w, at: new Date().toISOString() };
    if (n.out) U.ep.pin = (U.ep.pin || 0) + 1;
    P.setProperty('U_' + unit, JSON.stringify(U));
    P.deleteProperty('X_' + unit);
    log_('PIN changed by the ' + who + (n.out ? '; phones signed out' : ''), unit);
    return { ok: true };
  });
}

/* ---------- entries ----------
   Columns of a unit's tab: ID, What, Number, Saved, Status, Locked data. "Number" goes up by one with every
   change in the unit, so a phone only asks for what is newer than the last number it has. */
var COL = 7;
function pull_(P, unit, since, devs, ph) {
  var max = +P.getProperty('R_' + unit) || 0, r = { ok: true, unit: unit, max: max, rows: [] };
  if (devs) { r.devs = devs; r.phone = ph; }
  if (since >= max) { if (since > max) { r.reset = true; since = 0; } else return r; }
  return locked_(function () {
    var sh = tab_(unit), n = sh.getLastRow() - 1;
    r.max = +P.getProperty('R_' + unit) || 0;
    if (n < 1) return r;
    var meta = sh.getRange(2, 1, n, 5).getValues(), hit = [], i;
    for (i = 0; i < n; i++) if (+meta[i][2] > since) hit.push(i);
    if (!hit.length) return r;
    var a = hit[0], z = hit[hit.length - 1], ct = sh.getRange(a + 2, 6, z - a + 1, 1).getValues();
    hit.forEach(function (k) { r.rows.push(row_(meta[k], ct[k - a][0])); });
    return r;
  });
}
function row_(m, ct) {
  var o = { id: String(m[0]).slice(1), k: String(m[1]), rev: +m[2] };
  if (m[4] === 'Deleted') o.del = 1; else o.ct = String(ct).slice(2);
  return o;
}
function push_(P, unit, lvl, b, ph) {
  var ops = b.ops || [];
  if (!ops.length || ops.length > 400) return { ok: false, error: 'Nothing to save.' };
  /* an entry that cannot be taken is refused by itself, so that it never holds back the others */
  var bad = [];
  ops = ops.filter(function (o) {
    var why = !/^[\w-]{1,60}$/.test(o.id) || KINDS.indexOf(o.k) < 0 || (o.del && o.who && !ct_(o.who)) ? 'Bad entry.' :
      o.del ? '' : !ct_(o.ct) ? 'Only locked (encrypted) entries are accepted.' :
      o.ct.length > 49000 ? 'It is too long to save. Shorten its text.' : '';
    if (why) bad.push({ id: String(o.id).slice(0, 60), bad: why });
    return !why;
  });
  return locked_(function () {
    var sh = tab_(unit), n = sh.getLastRow() - 1, max = +P.getProperty('R_' + unit) || 0, now = new Date();
    var meta = n > 0 ? sh.getRange(2, 1, n, 5).getValues() : [], was = n > 0 ? sh.getRange(2, COL, n, 1).getValues() : [], at = {}, res = [], add = [], hist = [], bin = [], upd = [];
    meta.forEach(function (m, i) { at[String(m[0]).slice(1)] = i; });
    var done = {};
    ops.forEach(function (o) {
      if (done[o.id]) return; done[o.id] = 1;
      var i = at[o.id], has = i !== undefined, m = has ? meta[i] : null;
      if (o.del && lvl !== 'master') { res.push({ id: o.id, denied: 1 }); return; }
      if (!has) {
        if (o.del) { res.push({ id: o.id, rev: 0 }); return; }
        max++; add.push(['#' + o.id, o.k, max, now, '', 'x:' + o.ct, ph]); res.push({ id: o.id, rev: max }); return;
      }
      if (m[1] !== o.k) { res.push({ id: o.id, bad: 'Bad entry.' }); return; }
      if (m[4] === 'Deleted') { res.push(o.del ? { id: o.id, rev: +m[2] } : { id: o.id, conflict: 1, cur: row_(m) }); return; }
      var ct = String(sh.getRange(i + 2, 6, 1, 1).getValues()[0][0]);
      if (+m[2] !== +o.base) { res.push({ id: o.id, conflict: 1, cur: row_(m, ct) }); return; }
      max++;
      if (o.del) { bin.push([now, 'Unit ' + unit, KIND_NAMES[o.k], '#' + o.id, '', 'x:' + (o.who || ''), ct, ph, was[i][0]]); upd.push([i, [m[0], m[1], max, now, 'Deleted', '', ph]]); }
      else { hist.push([now, 'Unit ' + unit, KIND_NAMES[o.k], '#' + o.id, ct, was[i][0], m[3]]); upd.push([i, [m[0], m[1], max, now, '', 'x:' + o.ct, ph]]); }
      res.push({ id: o.id, rev: max });
    });
    /* the copy in Trash or History is written first: if Google stops half way, nothing is lost */
    addRows_(data_().getSheetByName('History'), hist);
    addRows_(data_().getSheetByName('Trash'), bin);
    if (max > (+P.getProperty('R_' + unit) || 0)) P.setProperty('R_' + unit, String(max));
    upd.forEach(function (x) { sh.getRange(x[0] + 2, 1, 1, COL).setValues([x[1]]); });
    addRows_(sh, add);
    if (bin.length) log_(bin.length + (bin.length === 1 ? ' entry' : ' entries') + ' moved to Trash with the master key', unit, ph);
    return { ok: true, res: res.concat(bad), max: max };
  });
}
function addRows_(sh, rows) {
  if (!rows.length) return;
  var last = sh.getLastRow(), short = last + rows.length - sh.getMaxRows();
  if (short > 0) sh.insertRowsAfter(sh.getMaxRows(), short + 200);
  sh.getRange(last + 1, 1, rows.length, rows[0].length).setValues(rows);
}

/* ---------- Trash and History (read in the app with the master key) ---------- */
function trash_(unit) {
  var sh = data_().getSheetByName('Trash'), n = sh.getLastRow() - 1, L = [];
  if (n > 0) sh.getRange(2, 1, n, 7).getValues().forEach(function (r) {
    if (r[1] === 'Unit ' + unit) L.push({ at: iso_(r[0]), kind: r[2], id: String(r[3]).slice(1), back: r[4] ? iso_(r[4]) : '', who: String(r[5]).slice(2), ct: String(r[6]).slice(2) });
  });
  return { ok: true, list: L.slice(-300).reverse() };
}
function restore_(P, unit, id, ph) {
  return locked_(function () {
    var T = data_().getSheetByName('Trash'), n = T.getLastRow() - 1, r = n > 0 ? T.getRange(2, 1, n, 7).getValues() : [], i;
    for (i = n - 1; i >= 0; i--) if (r[i][1] === 'Unit ' + unit && r[i][3] === '#' + id) break;
    if (i < 0) return { ok: false, error: 'That entry is not in the Trash.' };
    if (r[i][4]) return { ok: false, error: 'That entry has already been restored.' };
    var sh = tab_(unit), m = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues(), max = (+P.getProperty('R_' + unit) || 0) + 1, now = new Date();
    for (var k = 0; k < m.length; k++) if (m[k][0] === '#' + id) {
      P.setProperty('R_' + unit, String(max));
      sh.getRange(k + 2, 1, 1, COL).setValues([[m[k][0], m[k][1], max, now, '', r[i][6], ph]]);
      T.getRange(i + 2, 5, 1, 1).setValues([[now]]);
      log_('An entry was restored from Trash', unit, ph);
      return { ok: true };
    }
    return { ok: false, error: 'That entry could not be found.' };
  });
}
function history_(unit, id) {
  var sh = data_().getSheetByName('History'), n = sh.getLastRow() - 1, L = [], i;
  if (n > 0) {
    var m = sh.getRange(2, 1, n, 4).getValues();
    for (i = n - 1; i >= 0 && L.length < 30; i--) if (m[i][3] === '#' + id && m[i][1] === 'Unit ' + unit) {
      var x = sh.getRange(i + 2, 5, 1, 3).getValues()[0];
      L.push({ at: iso_(m[i][0]), ct: String(x[0]).slice(2), ph: String(x[1] || ''), saved: x[2] ? iso_(x[2]) : '' });
    }
  }
  var t = tab_(unit), k = t.getLastRow() - 1, c = k > 0 ? t.getRange(2, 1, k, COL).getValues() : [], now = null;
  for (i = 0; i < c.length; i++) if (c[i][0] === '#' + id) now = { ph: String(c[i][COL - 1] || ''), at: iso_(c[i][3]) };
  return { ok: true, list: L, now: now };
}
/* which phone saved which entry, and when: [entry, kind, time, phone, what]. No entry is sent, only these marks. The newest 3000 */
function trace_(unit) {
  var L = [], add = function (id, k, at, ph, w) { L.push([String(id).slice(1), k, at ? +new Date(at) : 0, String(ph || ''), w]); };
  var rows = function (name, w) { var sh = data_().getSheetByName(name), n = sh.getLastRow() - 1; return n > 0 ? sh.getRange(2, 1, n, w).getValues() : []; }, U = 'Unit ' + unit, back = {};
  Object.keys(KIND_NAMES).forEach(function (k) { back[KIND_NAMES[k]] = k; });
  rows(U, COL).forEach(function (r) { if (r[4] !== 'Deleted') add(r[0], r[1], r[3], r[6], 'now'); });
  rows('History', 7).forEach(function (r) { if (r[1] === U) add(r[3], back[r[2]], r[6], r[5], 'old'); });
  rows('Trash', 9).forEach(function (r) { if (r[1] === U) { add(r[3], back[r[2]], r[0], r[7], 'del'); } });
  L.sort(function (a, b) { return b[2] - a[2]; });
  return { ok: true, list: L.slice(0, 3000), more: L.length > 3000 };
}

/* ---------- which phones of a unit have synced, and when ----------
   The person's name and role arrive locked, like the entries: only the unit's own phones can read them. */
function seen_(unit, dev, ph) {
  if (!dev || !/^[\w-]{4,20}$/.test(dev.id) || !ct_(dev.ct) || dev.ct.length > 600) return [];
  var P = PropertiesService.getScriptProperties(), k = 'D_' + unit, lock = LockService.getScriptLock(), got = lock.tryLock(3000);
  try {
    var m = JSON.parse(P.getProperty(k) || '{}'), cut = Date.now() - 60 * 864e5, now = Date.now();
    Object.keys(m).forEach(function (x) { if (!m[x].t || m[x].t < cut) delete m[x]; });
    var ids = Object.keys(m).sort(function (a, b) { return m[a].t - m[b].t; });
    while (ids.length > 24) delete m[ids.shift()];                       // a setting holds 9 KB at most
    var old = m[dev.id];
    m[dev.id] = { ph: ph, ct: dev.ct, pend: Math.max(0, Math.min(99999, +dev.pend || 0)), t: now };
    if (got && (!old || old.ph !== ph || now - old.t > 5 * 6e4 || old.pend !== m[dev.id].pend)) P.setProperty(k, JSON.stringify(m));
    return Object.keys(m).map(function (x) { return { id: x, ph: m[x].ph || '', ct: m[x].ct, pend: m[x].pend, at: new Date(m[x].t).toISOString() }; });
  } finally { if (got) lock.releaseLock(); }
}

/* ---------- feedback from the app ----------
   Kept in its own sheet, "Audit log feedback", so it can be read or shared on its own.
   Opinions on beta changes go here too. The same random voter number twice for one change = a changed mind: the last row counts.
   No email or name is taken. It can only add rows: nothing can be read back through the web address. */
var FEEDBACK_PER_DAY = 100;
function feedback_(b) {
  var text = String(b.text || '').trim().slice(0, 1000);
  var isBeta = b.kind === 'Beta', vote = b.vote === 'Like' || b.vote === 'Dislike' ? b.vote : '', change = String(b.change || '');
  if (isBeta ? !vote || !/^[a-z0-9-]{1,40}$/.test(change) : text.length < 5) return { ok: false, error: 'The feedback is empty.' };
  text = text.replace(/\d(?:[\s-]*\d){7,}/g, '[number removed]');
  var kind = isBeta ? 'Beta' : ['Problem', 'Idea', 'Other'].indexOf(b.kind) >= 0 ? b.kind : 'Other';
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var P = PropertiesService.getScriptProperties(), c = CacheService.getScriptCache();
    var id = 'F_' + hash_(String(b.id || text + change + vote));
    if (c.get(id)) return { ok: true, feedback: true };                     // the phone sent it twice
    var day = new Date().toISOString().slice(0, 10), n = String(P.getProperty('FBN') || '').split('|');
    var count = n[0] === day ? +n[1] : 0;
    if (count >= FEEDBACK_PER_DAY) return { ok: false, error: 'The feedback box is full for today. Try again tomorrow.' };
    feedbackSheet_().appendRow([new Date(), kind, plain_(text), 'v' + String(b.ver || '').replace(/[^\w.]/g, '').slice(0, 12), plain_(String(b.device || '').slice(0, 20)), '',
      isBeta ? change : '', isBeta ? vote : '', isBeta ? String(b.voter || '').replace(/[^\w-]/g, '').slice(0, 40) : '']);
    P.setProperty('FBN', day + '|' + (count + 1));
    c.put(id, '1', 21600);
    return { ok: true, feedback: true };
  } finally { lock.releaseLock(); }
}
/* ---------- usage counts: how often each screen or button was used, all phones added together, one row for each week and thing.
   Nothing says which phone, unit or person it came from ---------- */
var USAGE_PER_DAY = 300;
function usageSheet_() {
  var s = feedbackSheet_().getParent(), t = s.getSheetByName('Usage');
  if (!t) { t = s.insertSheet('Usage'); t.appendRow(['Week from', 'What', 'Times', 'Phones']); t.setFrozenRows(1); }
  return t;
}
function urows_(t) {
  var n = t.getLastRow() - 1;
  return n < 1 ? [] : t.getRange(2, 1, n, 4).getValues().map(function (r) { return { w: String(r[0]).slice(1), k: String(r[1]), n: +r[2], p: +r[3] }; });
}
function usage_(b) {
  var K = /^[a-z][a-z-]{1,23}$/, wk = String(b.wk || ''), n = b.n && typeof b.n === 'object' ? b.n : {}, f = Array.isArray(b.f) ? b.f : [];
  var ks = Object.keys(n).filter(function (k) { return K.test(k) && n[k] > 0; }).slice(0, 60), age = Date.now() - new Date(wk + 'T00:00:00Z').getTime();
  if (!/^20\d\d-\d\d-\d\d$/.test(wk) || !(age > -2 * 864e5 && age < 60 * 864e5) || !ks.length) return { ok: true, usage: true };   // nothing to keep: the phone drops it
  return locked_(function () {
    var P = PropertiesService.getScriptProperties(), c = CacheService.getScriptCache(), id = 'G_' + hash_(String(b.id || ''));
    if (c.get(id)) return { ok: true, usage: true };                        // the phone sent it twice
    var day = new Date().toISOString().slice(0, 10), q = String(P.getProperty('USN') || '').split('|'), count = q[0] === day ? +q[1] : 0;
    if (count >= USAGE_PER_DAY) return { ok: false, error: 'Full for today.' };
    var t = usageSheet_(), L = urows_(t), room = 100 - L.filter(function (r) { return r.w === wk; }).length;
    ks.forEach(function (k) {
      var i = -1, x = Math.min(500, Math.floor(+n[k]) || 0), p = f.indexOf(k) >= 0 ? 1 : 0;
      L.forEach(function (r, j) { if (r.w === wk && r.k === k) i = j; });
      if (i >= 0) t.getRange(i + 2, 3, 1, 2).setValues([[L[i].n + x, L[i].p + p]]);
      else if (room-- > 0) t.appendRow(['#' + wk, k, x, p]);
    });
    P.setProperty('USN', day + '|' + (count + 1));
    c.put(id, '1', 21600);
    return { ok: true, usage: true };
  });
}
/* text starting with = + - @ would run as a formula in Sheets */
function plain_(s) { return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; }
function feedbackSheet_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('FEEDBACK');
  if (id) { try { if (!DriveApp.getFileById(id).isTrashed()) return SpreadsheetApp.openById(id).getSheets()[0]; } catch (e) {} }
  var s = SpreadsheetApp.create('Audit log feedback'), t = s.getSheets()[0];
  t.setName('Feedback');
  t.appendRow(['Time', 'Type', 'Feedback', 'App version', 'Device', 'Status', 'Beta change', 'Opinion', 'Voter (random)']);
  t.setFrozenRows(1);
  DriveApp.getFileById(s.getId()).moveTo(folder_());
  p.setProperty('FEEDBACK', s.getId());
  return t;
}

/* ---------- the sheet ---------- */
var book_ = null;
function data_() {
  if (book_) return book_;
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('DATA');
  if (id) {
    /* never make a second sheet because the first could not be opened for a moment: that would look like lost data */
    try { if (DriveApp.getFileById(id).isTrashed()) throw 0; } catch (e) { throw new Error('The "Audit log data" sheet cannot be opened. If it is in the Google Drive bin, restore it.'); }
    return (book_ = SpreadsheetApp.openById(id));
  }
  var s = SpreadsheetApp.create('Audit log data');
  s.setSpreadsheetTimeZone(ZONE);
  var add = function (name, head, dates, i) {
    var t = i === 0 ? s.getSheets()[0].setName(name) : s.insertSheet(name);
    t.appendRow(head); t.setFrozenRows(1);
    dates.forEach(function (c) { t.getRange(c + '2:' + c).setNumberFormat('dd/MM/yyyy HH:mm:ss'); });
  };
  UNITS.forEach(function (u, i) { add('Unit ' + u, COLS.unit, ['D'], i); });
  add('Trash', COLS.Trash, ['A', 'E']);
  add('History', COLS.History, ['A', 'G']);
  add('Log', COLS.Log, ['A']);
  DriveApp.getFileById(s.getId()).moveTo(folder_());
  p.setProperty('DATA', s.getId());
  return (book_ = s);
}
function tab_(u) { return data_().getSheetByName('Unit ' + u); }
function log_(what, unit, ph) { try { data_().getSheetByName('Log').appendRow([new Date(), what, unit ? 'Unit ' + unit : '', ph || '']); } catch (e) {} }

/* ---------- helpers ---------- */
function unit_(P, u) { if (UNITS.indexOf(u) < 0) return null; var t = P.getProperty('U_' + u); return t ? JSON.parse(t) : null; }
function ct_(s) { return typeof s === 'string' && /^[A-Za-z0-9+\/=.]{20,}$/.test(s); }
function ph_(s) { return typeof s === 'string' && /^[A-Za-z0-9+\/=]{24,60}$/.test(s); }
function phone_(P, s) {   // starts with a letter and has no vowels, so that the sheet never reads it as a number or a date
  var h = hash_('phone|' + s + '|' + P.getProperty('SALT')), A = 'BCDFGHJKMNPQRSTVWXZ23456789', o = '', i;
  for (i = 0; i < 6; i++) o += A.charAt(parseInt(h.substr(i * 6, 6), 16) % (i ? A.length : 19));
  return o;
}
function wrap_(s) { return ct_(s) && s.length < 400; }
function locked_(fn) {
  var l = LockService.getScriptLock();
  l.waitLock(25000);
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}
function clean_(P) {   // forget phones that have not synced for SESSION_DAYS
  var all = P.getProperties(), cut = Date.now() - SESSION_DAYS * 864e5;
  Object.keys(all).forEach(function (k) { if (k.indexOf('T_') === 0) { var t = JSON.parse(all[k]); if (!t.lvl || t.at < cut) P.deleteProperty(k); } });
}
function mins_(ms) { var m = Math.max(1, Math.ceil(ms / 6e4)); return m < 60 ? m + (m === 1 ? ' minute' : ' minutes') : Math.round(m / 60) + (m < 90 ? ' hour' : ' hours'); }
function day_() { return Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd'); }
function iso_(d) { return d instanceof Date ? d.toISOString() : new Date(d).toISOString(); }
function folder_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('FOLDER');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  var n = DriveApp.createFolder(FOLDER_NAME);
  p.setProperty('FOLDER', n.getId());
  return n;
}
function rnd_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }
function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s).map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
