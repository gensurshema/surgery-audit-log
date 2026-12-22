// Drives the real app on a simulated iPhone and saves one screenshot per step,
// with the point to show a tap on and the caption. The C++ renderer turns this into the video.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = __dirname + '/shots';  // run from this folder
const URL = process.argv[2] || 'http://localhost:8790/';
const W = 390, H = 844, DSF = 2;

(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', colorScheme: 'light',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  await c.addInitScript(() => { localStorage.setItem('sal.tour', '{"unit":1,"pres":1}'); sessionStorage.setItem('sal.apk', '1'); localStorage.setItem('sal.inst', String(Date.now())); localStorage.setItem('sal.nudge', String(Date.now())); });
  const p = await c.newPage();
  const scenes = [];
  let n = 0;
  const wait = ms => p.waitForTimeout(ms);
  const tab = async v => { await p.evaluate(v => document.querySelector(`nav button[data-v="${v}"]`).click(), v); await wait(500); await p.evaluate(() => scrollTo(0, 0)); await wait(200); };
  const centre = async sel => { await p.locator(sel).first().evaluate(e => e.scrollIntoView({ block: 'center' })); await wait(250); };
  const box = async sel => { const r = await p.locator(sel).first().boundingBox(); return r ? { x: (r.x + r.width / 2) * DSF, y: (r.y + r.height / 2) * DSF } : null; };
  // shot: screenshot now; tapSel: element shown being tapped at the end of this scene
  const shot = async (title, text, tapSel, secs = 5) => {
    await p.evaluate(() => document.activeElement && document.activeElement.blur()); await wait(150);
    const img = `s${String(++n).padStart(2, '0')}.png`;
    const tap = tapSel ? await box(tapSel) : null;
    await p.screenshot({ path: `${OUT}/${img}` });
    scenes.push({ img, title, text, tap, secs });
  };

  await p.goto(URL); await wait(900);
  // sample patients in the background so the lists look lived-in
  await tab('more'); await p.click('#demo'); await wait(600);
  await p.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; });
  await tab('ward'); await wait(2500);

  await shot('Pick your unit and month', 'At the top, choose your unit (I to VI) and the month you are logging. Everything you enter belongs to that unit.', '#unitSel', 5);
  await shot('Patients', 'The Patients tab lists everyone in the ward now. Tap “Add patient” when someone is admitted.', '#add', 5);

  await p.click('#add'); await wait(600);
  await p.fill('#ip', '26145521'); await p.fill('#name', 'Mohan D'); await p.fill('#doa', '2026-12-18');
  await p.fill('#dx', 'Left inguinal hernia');
  await centre('#dx');
  await shot('On admission', 'Enter the 8-digit IP number, name, date of admission and diagnosis. The app checks the IP number for you.', null, 6);

  if (!(await p.$('#pn0'))) { await p.click('#addProc'); await wait(400); }
  await p.fill('#pn0', 'Lichtenstein hernioplasty'); await p.fill('#pd0', '2026-12-19');
  try { await p.selectOption('#pc0', { label: 'Hernia' }); } catch (e) { try { await p.selectOption('#pc0', { index: 1 }); } catch (e2) {} }
  await p.fill('#pw0', '09:10'); await p.fill('#pi0', '09:25');
  await p.locator('#pn0').evaluate(e => { e.scrollIntoView({ block: 'start' }); scrollBy(0, -130); }); await wait(250);
  await shot('Procedures', 'On OT day, add the procedure, its date and OT classification, with the WHO checklist and incision times.', null, 6);

  await p.locator('label:has(#dis)').click(); await wait(300);
  await p.fill('#dod', '2026-12-21'); await p.fill('#t1', '10:00'); await p.fill('#t2', '10:15');
  await centre('#t2');
  await shot('Discharge', 'At discharge, tick “Discharged”, add the date and the T1 and T2 times. A gap over 20 minutes is flagged.', '#savePt', 6);

  await p.click('#savePt'); await wait(800);
  await p.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; });
  await p.evaluate(() => document.querySelectorAll('.seg label')[2] && document.querySelectorAll('.seg label')[2].click()); await wait(500);
  await p.evaluate(() => scrollTo(0, 0)); await wait(200);
  await shot('Saved', 'The patient now shows in the list. Tap any card to update it as the stay goes on.', 'nav button[data-v="opd"]', 5);

  await tab('opd');
  await p.fill('#on', '42'); await p.fill('#sip', '26145600'); await p.fill('#snm', 'Lata K'); await p.fill('#sn', 'Dyspepsia');
  await shot('OPD & scopies', 'Log each OPD day once with the number seen, and any OPD scopy or minor procedure with its IP number.', 'nav button[data-v="report"]', 6);

  await tab('report');
  await shot('Month report', 'The Month report adds up the whole month for the audit meeting: procedures, morbidity, scopies, bills.', null, 5);
  await centre('#expMonth');
  await shot('Sign off at month end', 'When the month is complete, a PG taps “Sign off and export”. That file goes to the PG making the presentation.', '#expMonth', 6);

  await tab('more');
  await shot('Keep your data safe', 'On the Backup tab, back up regularly, or sign in to encrypted Drive sync so your unit’s data is kept safe.', '#bk', 6);

  // presenter: hold Month report
  await p.evaluate(() => document.querySelector('nav button[data-v="report"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await wait(1100);
  await shot('Presenter mode', 'For the PG making the slides: press and hold “Month report”, then open presenter mode.', '#shGo', 6);
  await p.click('#shGo'); await wait(1200);
  await p.evaluate(() => scrollTo(0, 0)); await wait(200);
  await shot('All units, one deck', 'Load each unit’s month file (or Drive sync), and the app builds the department presentation in the usual format.', null, 6);

  fs.writeFileSync(`${OUT}/scenes.json`, JSON.stringify({ w: W * DSF, h: H * DSF, scenes }, null, 1));
  console.log(scenes.length, 'scenes');
  await b.close();
})();
