#!/usr/bin/env node
/* Unit tests for the scoring and rules engine inside index.html.
   Run: node tests.js
   The engine and config are read straight out of index.html (<script id="config"> and <script id="engine">),
   so the tests always run against the code the phone runs. Times use Asia/Kolkata. */
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
function block(id) {
  const m = html.match(new RegExp('^<script id="' + id + '">([\\s\\S]*?)</script>', 'm'));
  if (!m) throw new Error('script block ' + id + ' not found in index.html');
  return m[1];
}
const ctx = vm.createContext({ console });
vm.runInContext(block('config') + '\n' + block('engine') + '\nthis.DEFAULT_CONFIG = DEFAULT_CONFIG; this.Engine = Engine;', ctx);
const E = ctx.Engine;
const cfg = E.deepMerge(ctx.DEFAULT_CONFIG, {});

let pass = 0, fail = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; console.log('  \u2713 ' + name); }
  catch (e) { fail++; failures.push(name); console.log('  \u2717 ' + name + '\n      ' + (e && e.message)); }
}
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); }
function ok(v, msg) { if (!v) throw new Error(msg || 'expected truthy'); }
function section(t) { console.log('\n' + t); }

const T = (s) => new Date(s).getTime();              // local (IST) time
const H = 3600000;
function ci(o) {
  return Object.assign({ id: Math.random().toString(36).slice(2), person: 'A', at: T('2026-12-18T07:30:00'), altitude: 2415,
    symptoms: { headache: 0, gi: 0, fatigue: 0, dizziness: 0 }, vitals: {}, neuro: { tandem: 'pass', orientation: 'normal' }, hape: {}, conf: {} }, o);
}
const sym = (h, g, f, d) => ({ headache: h, gi: g, fatigue: f, dizziness: d });

// ---------------------------------------------------------------------------
section('4.1 Lake Louise score');
test('headache 0 + GI 3 + fatigue 3 = not AMS', () => {
  const L = E.scoreLLS(ci({ symptoms: sym(0, 3, 3, 0) }), cfg);
  eq(L.total, 6); eq(L.ams, false); eq(L.severity, 'none');
});
test('headache 1 + fatigue 2 = AMS mild (3)', () => {
  const L = E.scoreLLS(ci({ symptoms: sym(1, 0, 2, 0) }), cfg);
  eq(L.total, 3); eq(L.ams, true); eq(L.severity, 'mild');
});
test('headache 3 + GI 3 + fatigue 2 + dizziness 2 = 10 severe', () => {
  const L = E.scoreLLS(ci({ symptoms: sym(3, 3, 2, 2) }), cfg);
  eq(L.total, 10); eq(L.ams, true); eq(L.severity, 'severe');
});
test('moderate band 6-9', () => { eq(E.scoreLLS(ci({ symptoms: sym(2, 2, 2, 0) }), cfg).severity, 'moderate'); });

section('4.3 / 4.2 / 4.5 Status rules');
test('tandem fail with any AMS score => RED (HACE flag)', () => {
  const s = E.personStatus(ci({ symptoms: sym(1, 1, 1, 0), neuro: { tandem: 'fail', orientation: 'normal' }, vitals: { spo2: 93 } }), {}, cfg);
  eq(s.level, 3); ok(s.neuro.hace, 'hace flag');
});
test('tandem fail at altitude even with LLS 0 => RED', () => {
  eq(E.personStatus(ci({ neuro: { tandem: 'fail' } }), {}, cfg).level, 3);
});
test('confusion at altitude => RED', () => { eq(E.personStatus(ci({ neuro: { tandem: 'pass', orientation: 'confused' } }), {}, cfg).level, 3); });
test('SpO2 below absolute floor => RED regardless of symptoms', () => {
  const s = E.personStatus(ci({ vitals: { spo2: 82, pulse: 80 } }), {}, cfg);
  eq(s.level, 3); ok(s.spo2.belowFloor);
});
test('SpO2 below expected without symptoms => YELLOW; with symptoms => ORANGE', () => {
  eq(E.personStatus(ci({ vitals: { spo2: 87 } }), {}, cfg).level, 1);
  eq(E.personStatus(ci({ vitals: { spo2: 87 }, symptoms: sym(0, 1, 0, 0) }), {}, cfg).level, 2);
});
test('analgesic taken <6 h with headache 0 => headache "masked", not GREEN-confirmed', () => {
  const c = ci({ vitals: { spo2: 94 }, conf: { analgesic: { taken: true, name: 'Combiflam', at: T('2026-12-18T04:00:00') } } });
  const s = E.personStatus(c, {}, cfg);
  ok(s.lls.masked, 'masked'); ok(s.lls.headacheUnreliable, 'unreliable');
  eq(s.greenConfirmed, false); ok(/unconfirmed/.test(s.label), 'label says unconfirmed: ' + s.label);
});
test('analgesic taken >6 h ago is not masking', () => {
  const c = ci({ vitals: { spo2: 94 }, conf: { analgesic: { taken: true, at: T('2026-12-17T22:00:00') } } });
  eq(E.scoreLLS(c, cfg).masked, false);
});
test('all normal with SpO2 in range => GREEN confirmed', () => {
  const s = E.personStatus(ci({ vitals: { spo2: 93, pulse: 80, rr: 14 } }), {}, cfg);
  eq(s.level, 0); eq(s.greenConfirmed, true);
});
test('group status = worse of the two people', () => {
  const a = E.personStatus(ci({ vitals: { spo2: 93 } }), {}, cfg);
  const b = E.personStatus(ci({ person: 'B', symptoms: sym(2, 2, 2, 0), vitals: { spo2: 92 } }), {}, cfg);
  const g = E.groupStatus([a, b]);
  eq(g.level, 2); eq(g.worst, 'B');
  eq(E.groupStatus([b, a]).level, 2);
});
test('missing baseline does not crash; falls back to absolute thresholds', () => {
  const c = ci({ vitals: { spo2: 84 } });
  const ctx = E.buildContext(c, { checkins: [], quick: [], baselines: {} }, cfg);
  const s = E.personStatus(c, ctx, cfg);
  ok(s.spo2.noBaseline); eq(s.level, 3);
  const s2 = E.personStatus(ci({ vitals: { spo2: 93 } }), E.buildContext(ci({}), { baselines: null }, cfg), cfg);
  eq(s2.level, 0);
});
test('check-in with no SpO2/pulse still gives a status, labelled "no SpO2 recorded"', () => {
  const s = E.personStatus(ci({ vitals: {}, symptoms: sym(1, 0, 2, 0) }), {}, cfg);
  eq(s.level, 1); ok(s.noSpo2); ok(s.notes.indexOf('no SpO2 recorded') >= 0);
  const g = E.personStatus(ci({ vitals: {} }), {}, cfg);
  eq(g.level, 0); eq(g.greenConfirmed, false, 'no false green'); ok(/no SpO2 recorded/.test(g.label));
  const h = E.personStatus(ci({ vitals: {}, hape: { breathlessRest: true, cough: true, cyanosis: true, crackles: true } }), {}, cfg);
  eq(h.level, 3, 'HAPE from screen alone');
});
test('SpO2 drop >= 4 points vs previous day at same altitude is flagged', () => {
  const prev = ci({ at: T('2026-12-17T19:00:00'), vitals: { spo2: 95 } });
  const cur = ci({ at: T('2026-12-18T19:00:00'), vitals: { spo2: 91 } });
  const ctx = E.buildContext(cur, { checkins: [prev, cur] }, cfg);
  const s = E.personStatus(cur, ctx, cfg);
  ok(s.spo2.drop, 'drop flagged'); eq(s.level, 1);
});
test('mild AMS persisting >= 24 h => ORANGE', () => {
  const a = ci({ at: T('2026-12-17T07:30:00'), symptoms: sym(1, 2, 0, 0), vitals: { spo2: 93 } });
  const b = ci({ at: T('2026-12-17T19:00:00'), symptoms: sym(1, 2, 0, 0), vitals: { spo2: 93 } });
  const c = ci({ at: T('2026-12-18T08:00:00'), symptoms: sym(1, 2, 0, 0), vitals: { spo2: 93 } });
  const s = E.personStatus(c, E.buildContext(c, { checkins: [a, b, c] }, cfg), cfg);
  eq(s.level, 2);
});
test('HAPE: 2 symptoms + 2 signs => RED; symptoms only => possible HAPE (ORANGE, recheck 30 min)', () => {
  const full = E.personStatus(ci({ hape: { breathlessRest: true, cough: true }, vitals: { rr: 28, pulse: 120, spo2: 90 } }), {}, cfg);
  eq(full.level, 3); ok(full.hape.hape);
  const poss = E.personStatus(ci({ hape: { cough: true, chestTight: true }, vitals: { spo2: 93, rr: 14, pulse: 80 } }), {}, cfg);
  eq(poss.level, 2); ok(/recheck in 30 min/.test(poss.hape.text));
});
test('failure-to-acclimatize: SpO2 falling and pulse rising over 24 h at same altitude', () => {
  const a = ci({ at: T('2026-12-17T19:00:00'), vitals: { spo2: 93, pulse: 80 } });
  const b = ci({ at: T('2026-12-18T19:30:00'), vitals: { spo2: 91, pulse: 92 } });
  const f = E.failureToAcclimatize('A', [a, b], 2415, cfg);
  ok(f.alert); eq(f.reasons.length, 2);
  const st = E.currentStatus('A', { checkins: [a, b], quick: [] }, cfg, 2415);
  ok(st.level >= 1);
});
test('CO is flagged first when heater + symptoms in both people', () => {
  const a = ci({ symptoms: sym(2, 1, 0, 0), conf: { heater: true } });
  const b = ci({ person: 'B', symptoms: sym(1, 0, 0, 1), conf: { heater: true } });
  ok(E.coCheck(a, b).flag);
  eq(E.coCheck(a, ci({ person: 'B' })).flag, false);
});
test('RED is never downgraded without a new check-in', () => {
  const red = E.personStatus(ci({ vitals: { spo2: 80 } }), {}, cfg);
  const green = E.personStatus(ci({ vitals: { spo2: 95 } }), {}, cfg);
  eq(E.mergeStatus(red, green, 'quick').level, 3);
  eq(E.mergeStatus(red, green, 'timer').level, 3);
  eq(E.mergeStatus(red, green, 'checkin').level, 0);
  // via currentStatus: red check-in followed by a good quick reading stays red
  const r = ci({ at: T('2026-12-18T07:00:00'), vitals: { spo2: 80 } });
  const st = E.currentStatus('A', { checkins: [r], quick: [{ person: 'A', at: T('2026-12-18T09:00:00'), spo2: 96, altitude: 2415 }] }, cfg);
  eq(st.level, 3);
});
test('go/no-go: GO only when both GREEN-confirmed', () => {
  const g = E.personStatus(ci({ vitals: { spo2: 94 } }), {}, cfg);
  const gb = E.personStatus(ci({ person: 'B', vitals: { spo2: 93 } }), {}, cfg);
  eq(E.goNoGo([g, gb], 635).decision, 'GO');
  const y = E.personStatus(ci({ person: 'B', symptoms: sym(1, 2, 0, 0), vitals: { spo2: 93 } }), {}, cfg);
  eq(E.goNoGo([g, y], 635).go, false);
  const nosp = E.personStatus(ci({ person: 'B' }), {}, cfg);
  eq(E.goNoGo([g, nosp], 635).go, false);
});

section('2 Altitude and itinerary');
test('sleeping gain 2,415 -> 3,050 = +635 m above 3,000 m => 500 m/day warning', () => {
  const f = E.ascentFlags(2415, 3050, cfg);
  eq(f.gain, 635); eq(f.over500Above3000, true);
});
test('55 -> 2,415: "single-day >2,500 m" false, "high single-day gain" true', () => {
  const f = E.ascentFlags(55, 2415, cfg);
  eq(f.singleDayTo2500, false); eq(f.highSingleDayGain, true);
});
test('GPS fix worse than accuracy limit is rejected and falls back to itinerary altitude', () => {
  const r = E.altitudeFromFix({ altitude: 2500, altitudeAccuracy: 80, accuracy: 15, latitude: 27.2, longitude: 92.4, timestamp: T('2026-12-18T10:00:00') }, 2415, cfg);
  eq(r.accepted, false); eq(r.alt, 2415); eq(r.source, 'itinerary');
  const g = E.altitudeFromFix({ altitude: 2431, altitudeAccuracy: 12, timestamp: T('2026-12-18T10:00:00') }, 2415, cfg);
  eq(g.accepted, true); eq(g.alt, 2431); eq(g.source, 'gps');
  eq(E.altitudeFromFix({ altitude: null, accuracy: 5 }, 2415, cfg).accepted, false, 'no altitude in fix');
});
test('sleeping altitude and gain computed from a sample log', () => {
  const log = [
    { at: T('2026-12-17T14:00:00'), alt: 2380, source: 'gps', acc: 12 },
    { at: T('2026-12-17T23:10:00'), alt: 2418, source: 'gps', acc: 10 },   // night of 17th
    { at: T('2026-12-18T12:00:00'), alt: 2900, source: 'gps', acc: 15 },   // day excursion, not sleeping
    { at: T('2026-12-18T22:30:00'), alt: 2410, source: 'gps', acc: 9 },
    { at: T('2026-12-19T03:00:00'), alt: 2416, source: 'gps', acc: 9 },    // night of 18th (latest in window)
    { at: T('2026-12-19T23:00:00'), alt: 3052, source: 'gps', acc: 11 }    // night of 19th
  ];
  eq(E.sleepingAltitude('2026-12-17', log, {}, 2415, cfg).alt, 2418);
  eq(E.sleepingAltitude('2026-12-18', log, {}, 2415, cfg).alt, 2416);
  const s19 = E.sleepingAltitude('2026-12-19', log, {}, 3050, cfg).alt;
  eq(s19, 3052);
  const f = E.ascentFlags(E.sleepingAltitude('2026-12-18', log, {}, 2415, cfg).alt, s19, cfg);
  eq(f.gain, 636); eq(f.over500Above3000, true);
  eq(E.sleepingAltitude('2026-12-20', log, {}, 3050, cfg).source, 'itinerary');
  eq(E.sleepingAltitude('2026-12-20', log, { '2026-12-20': 2700 }, 3050, cfg).alt, 2700, 'manual override');
  const st = E.altitudeStats(log, T('2026-12-18T23:00:00'), cfg);
  eq(st.maxToday, 2900);
});
test('resolveAltitude: fresh GPS > itinerary; stale GPS falls back to itinerary', () => {
  const log = [{ at: T('2026-12-18T10:00:00'), alt: 2430, acc: 10, source: 'gps' }];
  eq(E.resolveAltitude(log, 2415, T('2026-12-18T10:10:00'), cfg).source, 'gps');
  eq(E.resolveAltitude(log, 2415, T('2026-12-18T12:00:00'), cfg).source, 'itinerary');
});
test('live warning when day max exceeds plan', () => {
  eq(E.liveWarnings({ maxToday: 4400, plannedMax: 4170 }, cfg).length, 1);
  eq(E.liveWarnings({ maxToday: 4200, plannedMax: 4170 }, cfg).length, 0);
});

section('5 Medication');
const aczSpec = cfg.meds.acetazolamide;
const schedule = E.generateSchedule(aczSpec);
test('acetazolamide schedule 17-21 Dec: 17 AM..20 PM both doses, 21 AM only (9 doses)', () => {
  eq(schedule.length, 9);
  eq(schedule[0].key, '2026-12-17-AM'); eq(schedule[1].key, '2026-12-17-PM');
  eq(schedule[schedule.length - 1].key, '2026-12-21-AM');
  ok(!schedule.some(s => s.key === '2026-12-21-PM'));
  eq(E.hm(schedule[0].at), '07:30'); eq(E.hm(schedule[1].at), '16:00');
});
const inv0 = [{ id: 'acz250', name: 'Acetazolamide 250 mg', count: 40 }, { id: 'dex4', name: 'Dexamethasone 4 mg', count: 32 }, { id: 'nif30', count: 12 }, { id: 'oximeter', count: 2 }, { id: 'combiflam', count: 36 }];
test('dose "Taken now" stores time, GPS altitude with accuracy and source', () => {
  const now = T('2026-12-18T07:40:00');
  const log = [{ at: T('2026-12-18T07:35:00'), alt: 2422, acc: 8, source: 'gps', lat: 27.26, lon: 92.4 }];
  const ai = E.resolveAltitude(log, 2415, now, cfg);
  const d = E.makeDose({ person: 'A', scheduled: schedule[2], takenAt: now, altInfo: ai, place: 'Bomdila', sleepAlt: 2415 }, cfg);
  eq(d.takenAt, now); eq(d.altitude, 2422); eq(d.altAcc, 8); eq(d.altSource, 'gps'); eq(d.fixAgeMin, 5);
  eq(d.status, 'taken'); eq(d.minutesLate, 10); eq(d.strengthMg, 125); eq(d.qty, 0.5);
});
test('dose with no fix falls back to itinerary altitude and labels it', () => {
  const ai = E.resolveAltitude([], 2415, T('2026-12-18T07:40:00'), cfg);
  const d = E.makeDose({ person: 'B', scheduled: schedule[2], takenAt: T('2026-12-18T07:40:00'), altInfo: ai }, cfg);
  eq(d.altitude, 2415); eq(d.altSource, 'itinerary');
});
test('editing dose altitude afterwards persists (through JSON round-trip)', () => {
  const d = E.makeDose({ person: 'A', scheduled: schedule[2], takenAt: T('2026-12-18T07:40:00'), altInfo: { alt: 2415, source: 'itinerary' } }, cfg);
  const e = E.editDoseAltitude(d, 2450);
  const back = JSON.parse(JSON.stringify({ doses: [e] })).doses[0];
  eq(back.altitude, 2450); ok(/manual/.test(back.altSource)); eq(d.altitude, 2415, 'original untouched');
});
test('stock decrements by one half-tablet', () => {
  const r = E.decrementStock(inv0, 'acz250', 0.5);
  eq(r.inventory[0].count, 39.5); eq(inv0[0].count, 40, 'pure');
});
test('dose rows export to CSV with altitude columns', () => {
  const d = E.makeDose({ person: 'A', scheduled: schedule[2], takenAt: T('2026-12-18T07:40:00'), altInfo: { alt: 2422, acc: 8, source: 'gps', ageMin: 5, lat: 27.26, lon: 92.4 }, place: 'Bomdila', sleepAlt: 2415 }, cfg);
  const csv = E.dosesCsv([d]);
  const [head, row] = csv.split('\r\n');
  ['altitude_m', 'altitude_source', 'altitude_accuracy_m', 'fix_age_min', 'sleeping_altitude_m'].forEach(c => ok(head.split(',').indexOf(c) >= 0, 'column ' + c));
  ok(/2422/.test(row) && /gps/.test(row) && /Bomdila/.test(row), row);
});
test('dose logged more than 2 h late is "late"', () => {
  const d = E.makeDose({ person: 'A', scheduled: schedule[2], takenAt: schedule[2].at + 150 * 60000, altInfo: {} }, cfg);
  eq(d.status, 'late');
  eq(E.makeDose({ person: 'A', scheduled: schedule[2], takenAt: schedule[2].at + 90 * 60000 }, cfg).status, 'taken');
});
test('missed dose on an ascent day produces the planner warning', () => {
  const itin = [{ from: '2026-12-17', to: '2026-12-18', place: 'Bomdila', sleepAlt: 2415 }, { from: '2026-12-19', to: '2026-12-21', place: 'Tawang', sleepAlt: 3050 }];
  const rows = E.doseRows(schedule, [], ['A'], T('2026-12-19T12:00:00'), cfg);
  const w = E.missedDoseAscentWarnings(rows, d => E.plannedSleep(itin, d), cfg);
  ok(w.some(x => x.date === '2026-12-19' && x.slot === 'AM'), 'warning for 19 AM');
  ok(!w.some(x => x.date === '2026-12-18'), 'no warning on a non-ascent day');
  const p = E.planRisk({ person: { id: 'A', history: {} }, current: { sleepAlt: 3050, highestSleepLastN: 3050, nightsAtCurrent: 1, statusLevel: 0, missedDoseAscent: w.length > 0 }, target: { kind: 'stay', sleepAlt: 3050 } }, cfg);
  ok(p.reasons.some(r => /missed on an ascent day/.test(r)), 'planner reason');
});

section('4A Planner');
const green = { statusLevel: 0, hasAms: false, improving: true };
function planA(cur, target, hist) {
  return E.planRisk({ person: { id: 'A', name: 'A', history: hist || {} }, current: Object.assign({}, green, cur), target, inventory: inv0 }, cfg);
}
test('sleep 3,050 after 2 nights at 2,415, no prior AMS, both green => MODERATE or lower, acetazolamide advised, never HIGH', () => {
  const t = { kind: 'stay', sleepAlt: 3050, maxAlt: 4170, nights: 3 };
  const a = planA({ sleepAlt: 2415, highestSleepLastN: 2415, nightsAtCurrent: 2, aczOn: false }, t);
  const b = E.planRisk({ person: { id: 'B', history: {} }, current: Object.assign({}, green, { sleepAlt: 2415, highestSleepLastN: 2415, nightsAtCurrent: 2 }), target: t, inventory: inv0 }, cfg);
  ok(a.category !== 'HIGH', a.category); ok(b.category !== 'HIGH');
  ok(a.precautions.some(p => p.group === 'Acetazolamide' && /125 mg BID/.test(p.text)), 'acetazolamide advised');
  eq(E.planGroup([a, b]).category === 'HIGH', false);
});
test('prior HAPE => HIGH regardless of ascent rate', () => {
  const a = planA({ sleepAlt: 2415, highestSleepLastN: 2415, nightsAtCurrent: 3 }, { kind: 'stay', sleepAlt: 2500 }, { priorHapeHace: true });
  eq(a.category, 'HIGH');
});
test('person with mild AMS (yellow) => "do not ascend" override', () => {
  const a = planA({ sleepAlt: 2415, highestSleepLastN: 2415, nightsAtCurrent: 2, statusLevel: 1, hasAms: true, improving: false }, { kind: 'stay', sleepAlt: 3050 });
  eq(a.notRecommended, true); eq(a.decision, 'Do not ascend');
});
test('day trip to 4,634 m from 3,050 m base => excursion flagged, climb high sleep low, not a sleeping gain', () => {
  const a = planA({ sleepAlt: 3050, highestSleepLastN: 3050, nightsAtCurrent: 1 }, { kind: 'daytrip', maxAlt: 4634 });
  eq(a.gains.sleepGain, 0); eq(a.gains.excursionGain, 1584);
  ok(a.flags.excursion); ok(!a.flags.over500);
  ok(a.precautions.some(p => /Climb high, sleep low/i.test(p.text)));
  ok(a.reasons.some(r => /climb high, sleep low/i.test(r)));
});
test('changing plan inputs updates category/precautions; what-if shows both plans', () => {
  const cur = { sleepAlt: 2415, highestSleepLastN: 2415, nightsAtCurrent: 1 };
  const t1 = { kind: 'stay', sleepAlt: 3050 };
  const a1 = planA(cur, t1), a2 = planA(cur, { kind: 'stay', sleepAlt: 2700 });
  ok(a1.category !== a2.category, a1.category + ' vs ' + a2.category);
  ok(JSON.stringify(a1.precautions) !== JSON.stringify(a2.precautions));
  const persons = [{ person: { id: 'A', history: {} }, current: Object.assign({}, green, cur) }, { person: { id: 'B', history: {} }, current: Object.assign({}, green, cur) }];
  const cmp = E.comparePlans(persons, { target: t1, inventory: inv0 }, E.defaultAlternatives(t1), cfg);
  ok(cmp.length >= 2); eq(cmp[0].label, 'Plan as entered');
  ok(cmp[0].result.people.length === 2 && cmp[1].result.people.length === 2);
  eq(cmp[0].result.category, 'HIGH'); eq(cmp[1].result.category, 'MODERATE', 'adding a rest night lowers category');
});
test('masked headache upgrades one category and says why', () => {
  const a = planA({ sleepAlt: 2415, highestSleepLastN: 2415, nightsAtCurrent: 3, masked: true, maskedBy: 'Combiflam' }, { kind: 'stay', sleepAlt: 2600 });
  eq(a.category, 'MODERATE'); ok(a.reasons.some(r => /masked by Combiflam/.test(r)));
});

section('5A Treatment');
const st = o => E.personStatus(ci(o), {}, cfg);
test('mild AMS opens A, moderate opens B, tandem fail/confusion opens C, HAPE opens D', () => {
  eq(E.treatmentFlows(st({ symptoms: sym(1, 2, 0, 0), vitals: { spo2: 93 } }))[0], 'A');
  eq(E.treatmentFlows(st({ symptoms: sym(2, 2, 2, 0), vitals: { spo2: 93 } }))[0], 'B');
  ok(E.treatmentFlows(st({ symptoms: sym(1, 2, 0, 0), neuro: { tandem: 'fail' } })).indexOf('C') >= 0);
  ok(E.treatmentFlows(st({ neuro: { tandem: 'pass', orientation: 'confused' } })).indexOf('C') >= 0);
  ok(E.treatmentFlows(st({ hape: { breathlessRest: true, cough: true }, vitals: { rr: 28, pulse: 120 } })).indexOf('D') >= 0);
  eq(E.treatmentFlows(st({ vitals: { spo2: 95 } })).length, 0, 'green opens nothing');
});
test('sulfonamide allergy blocks acetazolamide; diabetes warns on dexamethasone; hypotension blocks nifedipine', () => {
  const a = E.drugCheck('acz250', { sulfaAllergy: true }); ok(a.blocked); ok(/Sulfonamide/.test(a.warnings[0]));
  const d = E.drugCheck('dex4', { diabetes: true }); ok(!d.blocked); ok(d.warnings.some(w => /glucose/.test(w)));
  const n = E.drugCheck('nif30', { hypotension: true }); ok(n.blocked);
  ok(!E.drugCheck('acz250', {}).blocked);
});
test('Tawang-stage ORANGE/RED shows the Sela warning; Bomdila does not', () => {
  const tawang = { place: 'Tawang', selaParadox: true }, bomdila = { place: 'Bomdila', selaParadox: false };
  ok(E.selaWarning(tawang, 2)); ok(E.selaWarning(tawang, 3)); ok(!E.selaWarning(tawang, 1));
  ok(!E.selaWarning(bomdila, 3));
});
test('logged treatment is time-stamped with live altitude, decrements stock, appears in handover', () => {
  const at = T('2026-12-20T09:00:00');
  const ai = E.resolveAltitude([{ at: at - 60000, alt: 3048, acc: 10, source: 'gps' }], 3050, at, cfg);
  const r = E.logTreatment({ person: 'A', drugId: 'dex8', at, altInfo: ai, flow: 'C' }, inv0, cfg);
  eq(r.record.at, at); eq(r.record.altitude, 3048); eq(r.record.altSource, 'gps');
  eq(r.inventory.filter(x => x.id === 'dex4')[0].count, 30, '8 mg = 2 tablets');
  const msg = E.handover({ person: 'A', personInfo: { name: 'Person A', age: 40, sex: 'M' }, now: at, place: 'Tawang', altitude: 3048, altSource: 'gps', treatments: [r.record], checkins: [], status: st({ neuro: { tandem: 'fail' } }) });
  ok(/Dexamethasone 8 mg/.test(msg) && /3,048 m/.test(msg) && /Tawang/.test(msg), msg);
});
test('re-ascent blocked until symptom-free 24 h off dexamethasone and analgesics', () => {
  const sick = ci({ at: T('2026-12-19T20:00:00'), altitude: 3050, symptoms: sym(2, 1, 1, 0), vitals: { spo2: 89 } });
  const well = ci({ at: T('2026-12-20T20:00:00'), altitude: 3050, vitals: { spo2: 91 } });
  const tr = [{ person: 'A', drugId: 'dex4', at: T('2026-12-20T08:00:00') }];
  let r = E.reascent('A', [sick, well], tr, T('2026-12-20T21:00:00'), cfg);
  eq(r.allowed, false, 'dex 13 h ago');
  r = E.reascent('A', [sick, well], tr, T('2026-12-21T09:00:00'), cfg);
  eq(r.allowed, true, JSON.stringify(r.reasons));
  const tr2 = tr.concat([{ person: 'A', drugId: 'combiflam', at: T('2026-12-21T06:00:00') }]);
  eq(E.reascent('A', [sick, well], tr2, T('2026-12-21T09:00:00'), cfg).allowed, false, 'analgesic 3 h ago');
  eq(E.reascent('B', [], [], T('2026-12-21T09:00:00'), cfg).allowed, true, 'no episode');
});
test('planner stays "Do not ascend" while re-ascent is blocked', () => {
  const a = planA({ sleepAlt: 3050, highestSleepLastN: 3050, nightsAtCurrent: 2, reascentBlocked: true }, { kind: 'daytrip', maxAlt: 3800 });
  eq(a.decision, 'Do not ascend');
});

section('Other');
test('post-altitude mode after the 21st below 2,000 m', () => {
  eq(E.appMode('2026-12-23', 60, 1500, cfg), 'post');
  eq(E.appMode('2026-12-19', 3050, 3050, cfg), 'altitude');
});
test('itinerary days compute gains and flags', () => {
  const itin = [{ from: '2026-12-16', to: '2026-12-16', sleepAlt: 55 }, { from: '2026-12-17', to: '2026-12-18', sleepAlt: 2415 }, { from: '2026-12-19', to: '2026-12-21', sleepAlt: 3050 }];
  const d = E.itineraryDays(itin, cfg);
  const d19 = d.filter(x => x.date === '2026-12-19')[0];
  eq(d19.gain, 635); ok(d19.flags.over500Above3000);
});
test('Bluetooth PLX parse (SFLOAT)', () => {
  const buf = new ArrayBuffer(5); const dv = new DataView(buf);
  dv.setUint8(0, 0); dv.setUint16(1, 94, true); dv.setUint16(3, 88, true);
  const r = E.parsePLX(dv); eq(r.spo2, 94); eq(r.pulse, 88);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) { console.log('FAILED: ' + failures.join(' | ')); process.exit(1); }
