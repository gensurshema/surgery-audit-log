// Films the real app for the task Shorts: node capture_shorts.js [app url] [video ids...]
// For each video writes shots/<id>/*.png and shots/<id>/scenes.txt, which render_shorts.cpp and music_shorts.cpp read.
// scenes.txt: a header line "V <tab> hook <tab> sub <tab> outro", then one line per scene:
//   images(comma separated, shown in turn) | seconds | tapX | tapY | focusX | focusY | zoom | big text (*yellow*) | small text
// Only made-up sample patients are used. Seconds are whole numbers so that every cut lands on the beat.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const APP = process.argv[2] || 'http://localhost:8790/'; const only = process.argv.slice(3);
const W = 390, H = 720, DSF = 3, UNITS_DIR = process.env.UNITS_DIR || '', TPL = process.env.TPL || '', MOCK = process.env.MOCK || '';
const vids = {};
const video = (id, hook, sub, outro, run) => { vids[id] = { hook, sub, outro, run }; };

video('1-add-patient', 'New admission?', 'Log it in seconds', 'Admitted. *Logged.*', async (p, S) => {
  await S.tab('ward');
  await S.shot('Tap *Add patient*', '', { tap: '#add', zoom: 1.5 });
  await p.click('#add'); await S.wait(500);
  await S.type('*8 digits.* No typos.', 'The app checks the IP number', [['#ip', '26145521']], { focus: '#ip', zoom: 1.7 });
  await S.type('Who, and *when*', 'Name and date of admission', [['#name', 'Mohan D'], ['#doa', '2026-12-18']], { focus: '#doa', zoom: 1.5 });
  await S.type('What is *wrong?*', 'One line is enough', [['#dx', 'Left inguinal hernia']], { focus: '#dx', zoom: 1.6 });
  await S.shot('*Save.* Done.', '', { tap: '#savePt', zoom: 1.35 });
  await p.click('#savePt'); await S.settle();
  await S.shot('On the *ward list*', 'Update the same card as the stay goes on', { focusText: 'Mohan D', zoom: 1.45, secs: 4 });
});

video('2-ot-case', 'OT day?', 'Log it before the next case', 'Case *logged.*', async (p, S) => {
  await S.tab('ward');
  await S.addPatient({ ip: '26145521', name: 'Mohan D', doa: '2026-12-18', dx: 'Left inguinal hernia' });
  await S.shot('Open *your patient*', '', { tapText: 'Mohan D', zoom: 1.45 });
  await S.open('Mohan D'); await S.centre('#addProc');
  await S.shot('*+ Add procedure*', '', { tap: '#addProc', zoom: 1.5 });
  await p.click('#addProc'); await S.wait(300); await S.top('#pn0');
  await S.type('What did *you do?*', '', [['#pn0', 'Left open hernioplasty'], ['#pd0', '2026-12-19']], { focus: '#pn0', zoom: 1.55 });
  await S.centre('#pc0');
  await S.type('Pick the *OT class*', 'It counts itself in the report', [['#pc0', 'Hernia']], { focus: '#pc0', zoom: 1.6 });
  await S.centre('#pi0');
  await S.type('*WHO checklist* first', 'Then the incision time', [['#pw0', '09:10'], ['#pi0', '09:25']], { focus: '#pi0', zoom: 1.6 });
  await S.shot('*Save*', '', { tap: '#savePt', zoom: 1.35, secs: 2 });
  await p.click('#savePt'); await S.settle();
  await S.shot('In the *audit* already', '', { focusText: 'Mohan D', zoom: 1.45 });
});

video('3-discharge', 'Going home?', 'T1. T2. Twenty minutes.', 'Discharged. *Done.*', async (p, S) => {
  await S.tab('ward');
  await S.centreText('Geetha N');
  await S.shot('Open the *patient*', '', { tapText: 'Geetha N', zoom: 1.4 });
  await S.open('Geetha N'); await S.centre('label:has(#dis)');
  await S.shot('Tick *Discharged*', '', { tap: 'label:has(#dis)', zoom: 1.6 });
  await p.locator('label:has(#dis)').click(); await S.wait(300); await S.centre('#t2');
  await S.type('Date, *T1* and *T2*', '', [['#dod', '2026-12-16'], ['#t1', '10:00'], ['#t2', '10:35']], { focus: '#t1', zoom: 1.55 });
  await S.centre('#dhint');
  await S.shot('Over *20 minutes?*', 'The app flags it at once', { focus: '#dhint', zoom: 1.7 });
  await S.type('Say *why*', 'One reason in Remarks', [['#drem', 'Awaiting scheme approval']], { focus: '#drem', zoom: 1.6 });
  await S.shot('*Save*', '', { tap: '#savePt', zoom: 1.35, secs: 2 });
  await p.click('#savePt'); await S.settle(); await S.seg(1);
  await S.shot('Moved to *Discharged*', '', { focusText: 'Geetha N', zoom: 1.4 });
});

video('4-opd-scopies', 'After OPD?', 'Two numbers. Ten seconds.', 'OPD day, *done.*', async (p, S) => {
  await S.tab('ward');
  await S.shot('*OPD & scopies*', '', { tap: 'nav button[data-v="opd"]', zoom: 1.35 });
  await S.tab('opd');
  await S.type('How many *today?*', '', [['#od', '2026-12-21'], ['#on', '42']], { focus: '#on', zoom: 1.6 });
  await S.shot('*Add*', 'One entry per OPD day', { tap: '#oadd', zoom: 1.6, secs: 2 });
  await p.click('#oadd'); await S.settle();
  await p.locator('#app').getByText('OPD days').last().evaluate(e => e.scrollIntoView({ block: 'center' })); await S.wait(250);
  await S.shot('It *adds up* for you', '', { focusText: 'OPD days', last: true, zoom: 1.4 });
  await S.top('#sd');
  await S.type('Did a *scopy?*', 'IP number and name', [['#sip', '26145600'], ['#snm', 'Lata K'], ['#sn', 'Dyspepsia']], { focus: '#sip', zoom: 1.5, secs: 4 });
  await S.shot('*Add*', '', { tap: '#sadd', zoom: 1.5, secs: 2 });
  await p.click('#sadd'); await S.settle(); await S.centreText('Lata K');
  await S.shot('*Counted.*', 'Ready for the month report', { focusText: 'Lata K', zoom: 1.5 });
});

video('5-missing-details', 'Something missing?', 'The app already knows', 'Nothing *missed.*', async (p, S) => {
  await S.tab('ward'); await S.seg(1); await S.centreText('Needs ');
  await S.shot('Look for *yellow*', '“Needs” means incomplete', { focusText: 'Needs ', zoom: 1.5 });
  await S.tab('report');
  await S.shot('Or check the *report*', 'It lists every gap by name', { focusText: 'missing details', zoom: 1.5 });
  await S.centre('#goBills');
  await S.shot('Bills *all at once*', '', { tap: '#goBills', zoom: 1.5 });
  await p.click('#goBills'); await S.wait(500); await S.scroll0();
  const id = await p.evaluate(() => { const e = [...document.querySelectorAll('[data-bill]')].find(x => !x.value); return e && e.dataset.bill; });
  await S.centre(`[data-bill="${id}"]`);
  await S.type('Just *type it in*', 'It saves as you type', [[`[data-bill="${id}"]`, '26685'], [`[data-billn="${id}"]`, 'ABARK']], { focus: `[data-bill="${id}"]`, zoom: 1.6 });
  await p.evaluate(() => document.activeElement.blur()); await S.scroll0();
  await S.shot('*One gap* closed', '', { focusText: 'bills entered', zoom: 1.4 });
});

video('6-month-report', 'Month end?', 'The tables are already made', 'Month *closed.*', async (p, S) => {
  // a finished month: fill the two gaps the sample set leaves open
  await p.evaluate(() => AUDIT.cloud.patch(S => S.patients.forEach(x => { if (x.discharged) { x.bill = x.bill || '26685'; x.drem = x.drem || 'Awaiting scheme approval'; } })));
  await S.tab('ward');
  await S.shot('*Month report*', '', { tap: 'nav button[data-v="report"]', zoom: 1.35 });
  await S.tab('report');
  await S.shot('Your month, *counted*', 'Morbidity, OT, scopies, discharges', { focus: '.stat', zoom: 1.5 });
  await S.centreText('Endoscopies');
  await S.shot('Every *audit table*', 'Nothing to add up', { focusText: 'Endoscopies', zoom: 1.35 });
  await S.centre('#expMonth');
  await S.shot('*Sign off*', '', { tap: '#expMonth', zoom: 1.5 });
  await p.click('#expMonth'); await S.wait(500);
  await S.type('A PG puts *their name* to it', 'Interns can log, PGs sign off', [['#sgN', 'Dr Anand']], { focus: '#sgN', zoom: 1.4 });
  await p.locator('label:has(#sgC)').click(); await S.wait(300);
  await S.shot('Checked? *Export.*', 'One file for the presenter', { tap: '#sgOk', zoom: 1.5 });
});

video('7-team-sync', 'One unit. Many phones.', 'One list', 'One unit. *In sync.*', async (p, S) => {
  // against the mock Drive server: made-up addresses, nothing real
  const st = async () => (await (await fetch(MOCK + '/__state')).json()); const KEY = (await st()).props.KEY;
  for (const [e, r] of [['pg.demo@example.org', 'III'], ['intern.demo@example.org', 'III intern']]) await fetch(MOCK + '/__approve', { method: 'POST', body: JSON.stringify([e, r]) });
  const link = APP + 'index.html#connect=' + encodeURIComponent(Buffer.from(JSON.stringify({ u: MOCK + '/exec', k: KEY })).toString('base64'));
  const code = async em => /(\d{6})/.exec((await st()).mails.filter(x => x.to === em).pop().subj)[1];
  const join = async (q, em) => { await q.goto(link); await q.waitForSelector('#cEm'); await q.fill('#cEm', em); await q.click('#cSend'); await q.waitForSelector('#cCode'); await q.fill('#cCode', await code(em)); await q.click('#cV'); await q.waitForSelector('#cPass'); await q.fill('#cPass', 'demo-passphrase-2026'); await q.click('#cGo'); await q.waitForSelector('#cSync'); await q.evaluate(async () => { await AUDIT.cloud.sync(); }); };
  // the unit's other phone (an intern) has already logged a patient
  await p.evaluate(() => AUDIT.cloud.patch(S => { S.demo = false; }));
  const seed = await p.evaluate(() => localStorage.getItem('sal.v1'));
  const q = await S.other(seed); await join(q, 'intern.demo@example.org');
  await q.evaluate(() => AUDIT.cloud.show('ward')); await q.click('#add'); await q.fill('#ip', '26145710'); await q.fill('#name', 'Rekha V'); await q.fill('#doa', '2026-12-20'); await q.fill('#dx', 'Acute cholecystitis'); await q.click('#savePt'); await q.waitForTimeout(300);
  await q.evaluate(async () => { await AUDIT.cloud.sync(); await new Promise(r => setTimeout(r, 60)); await AUDIT.cloud.sync(); });
  await p.goto(link); await p.reload(); await p.waitForSelector('#cEm'); await S.settle(); await S.centre('#cEm');
  await S.type('Sign in *once*', 'With an email your unit has approved', [['#cEm', 'pg.demo@example.org']], { focus: '#cEm', zoom: 1.45 });
  await p.click('#cSend'); await p.waitForSelector('#cCode'); await S.settle(); await S.centre('#cCode');
  await S.type('A *code* by email', '', [['#cCode', await code('pg.demo@example.org')]], { focus: '#cCode', zoom: 1.5 });
  await p.click('#cV'); await p.waitForSelector('#cPass'); await S.settle(); await S.centre('#cPass');
  await S.type('Then the *passphrase*', 'Shared in person, never on WhatsApp', [['#cPass', 'demo-passphrase-2026']], { focus: '#cPass', zoom: 1.45 });
  await p.click('#cGo'); await p.waitForSelector('#cSync'); await p.evaluate(async () => { await AUDIT.cloud.sync(); }); await S.wait(400); await S.settle(); await S.top('#cloudH');
  await S.shot('*Locked* before it leaves', 'Drive only ever sees scrambled text', { focus: '#cloudSt', zoom: 1.4 });
  await S.tab('ward');
  await S.shot('The intern’s entry, *on your phone*', '', { focusText: 'Rekha V', zoom: 1.45, secs: 4 });
});

video('8-presenter-mode', 'Making the audit PPT?', 'Six units. One deck.', 'Audit *sorted.*', async (p, S) => {
  await S.tab('report');
  await S.shot('*Hold* Month report', 'Presenter mode is hidden there', { tap: 'nav button[data-v="report"]', hold: 1, zoom: 1.4 });
  await p.evaluate(() => document.getElementById('sheet').showModal()); await S.wait(600);
  await S.shot('*Open it*', '', { tap: '#shGo', zoom: 1.35, secs: 2 });
  await p.click('#shGo'); await S.wait(800); await S.scroll0(); await S.centre('#pF');
  await S.shot('Load *all six units*', 'Files from PGs, or straight from Drive', { tap: '#pF', zoom: 1.5 });
  await p.setInputFiles('#pF', fs.readdirSync(UNITS_DIR).filter(f => /^Unit_.*json$/.test(f)).map(f => path.join(UNITS_DIR, f))); await S.wait(900); await S.settle(); await S.scroll0();
  await S.shot('*Six of six*', 'Missing details are listed per unit', { focus: '#pF', zoom: 1.3 });
  await S.centre('#pT');
  await p.setInputFiles('#pT', { name: 'Last_month.pptx', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', buffer: fs.readFileSync(TPL) }); await S.wait(1800); await S.settle(); await S.centre('#pT');
  await S.shot('Add *last month’s PPT*', 'Same layout, new numbers', { focus: '#pT', zoom: 1.45 });
  await S.centre('#pGo');
  await S.shot('*Make it.*', '', { tap: '#pGo', zoom: 1.5, secs: 2 });
  await p.click('#pGo'); await p.waitForSelector('#pSave', { timeout: 40000 }); await S.settle(); await S.centre('#pSave');
  await S.shot('*Save.* Then check every slide', '', { tap: '#pSave', zoom: 1.4 });
});

(async () => {
  const b = await chromium.launch(); let bad = 0;
  const opts = { viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true, reducedMotion: 'reduce', colorScheme: 'light',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' };
  const quiet = sd => { try { localStorage.setItem('sal.tour', '{"unit":1,"pres":1}'); sessionStorage.setItem('sal.apk', '1'); localStorage.setItem('sal.inst', String(Date.now())); localStorage.setItem('sal.nudge', String(Date.now())); if (sd && !localStorage.getItem('sal.v1')) localStorage.setItem('sal.v1', sd); } catch (e) {} };
  await Promise.all(Object.entries(vids).filter(([id]) => !only.length || only.some(o => id.startsWith(o))).map(async ([id, v]) => {
    const dir = `${__dirname}/shots/${id}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const c = await b.newContext(opts); await c.addInitScript(quiet, null); const p = await c.newPage(); p.setDefaultTimeout(12000);
    p.on('pageerror', e => { bad = 1; console.log(id, 'PAGE ERROR', e.message); });
    let n = 0; const lines = [];
    const S = {
      wait: ms => p.waitForTimeout(ms),
      settle: async () => { await p.waitForTimeout(500); await p.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.visibility = 'hidden'; document.activeElement && document.activeElement.blur(); }); },
      scroll0: async () => { await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(250); },
      tab: async v => { await p.evaluate(v => document.querySelector(`nav button[data-v="${v}"]`).click(), v); await p.waitForTimeout(450); await S.scroll0(); },
      seg: async i => { await p.locator('.seg label').nth(i).click(); await p.waitForTimeout(400); await S.scroll0(); },
      centre: async sel => { await p.locator(sel).first().evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(250); },
      top: async sel => { await p.locator(sel).first().evaluate(e => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -130); }); await p.waitForTimeout(250); },
      text: t => p.locator('#app').getByText(t).first(),
      centreText: async t => { await S.text(t).evaluate(e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(250); },
      open: async t => { await p.locator('.pt', { hasText: t }).first().click(); await p.waitForTimeout(500); },
      addPatient: async o => { await p.click('#add'); for (const k of ['ip', 'name', 'doa', 'dx']) await p.fill('#' + k, o[k]); await p.click('#savePt'); await S.settle(); await S.scroll0(); },
      other: async sd => { const c2 = await b.newContext(opts); await c2.addInitScript(quiet, sd); return c2.newPage(); },
      mid: async loc => { const r = await loc.boundingBox(); if (!r) throw new Error('nothing to point at'); return [(r.x + Math.min(r.width, W) / 2) * DSF, (r.y + r.height / 2) * DSF]; },
      snap: async () => { const f = `${String(++n).padStart(2, '0')}.png`; await p.screenshot({ path: `${dir}/${f}` }); return f; },
      line: (imgs, secs, tap, foc, zoom, big, small, hold) => lines.push([imgs.join(','), secs, ...(tap || [-1, -1]).map(Math.round), ...foc.map(Math.round), zoom, hold ? 1 : 0, big, small || ' '].join('\t')),
      shot: async (big, small, o) => {
        const loc = o.tap ? p.locator(o.tap).first() : o.tapText ? p.locator('.pt', { hasText: o.tapText }).first() : null;
        const f = loc || (o.focus ? p.locator(o.focus).first() : o.last ? p.locator('#app').getByText(o.focusText).last() : S.text(o.focusText));
        const m = await S.mid(f); S.line([await S.snap()], o.secs || 3, loc ? m : null, m, o.zoom || 1.4, big, small, o.hold); },
      type: async (big, small, fills, o) => {
        const imgs = [await S.snap()];
        for (const [sel, val] of fills) {
          const l = p.locator(sel).first(), kind = await l.evaluate(e => e.tagName === 'SELECT' ? 'select' : e.type);
          if (kind === 'select') await l.selectOption({ label: val });
          else if (['date', 'time'].includes(kind)) await l.fill(val);
          else { const k = Math.min(val.length, 7); for (let i = 1; i < k; i++) { await l.fill(val.slice(0, Math.round(val.length * i / k))); imgs.push(await S.snap()); } await l.fill(val); }
          await p.waitForTimeout(80); imgs.push(await S.snap());
        }
        S.line(imgs, o.secs || 3, null, await S.mid(p.locator(o.focus).first()), o.zoom, big, small); },
    };
    try {
      await p.goto(APP); await p.waitForTimeout(1200);
      await S.tab('more'); await p.click('#demo'); await S.settle();
      await v.run(p, S);
      fs.writeFileSync(`${dir}/scenes.txt`, ['V', v.hook, v.sub, v.outro].join('\t') + '\n' + lines.join('\n') + '\n');
      console.log(id, lines.length, 'scenes', n, 'shots', lines.reduce((a, l) => a + +l.split('\t')[1], 0), 's');
    } catch (e) { bad = 1; console.log(id, 'FAILED after scene', lines.length, String(e.message).split('\n').slice(0, 3).join(' | ')); }
  }));
  await b.close(); process.exit(bad);
})();
