# Altitude illness tracker (AMS / HACE / HAPE), two travellers

An offline phone app for the Arunachal road trip (Bomdila → Tawang → back down). It records twice-daily check-ins, altitude, and acetazolamide doses, and turns them into a status for each person, a group go/no-go, a planner for higher stays, and step-by-step treatment guides.

> **Decision support for a clinician. Not a substitute for clinical judgement. When unsure, do not go higher; if worsening, descend.**
> Every threshold and dose is a configurable default in `DEFAULT_CONFIG` at the top of `index.html`, marked "verify against WMS 2019 / current consensus".

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app: CSS, `DEFAULT_CONFIG`, the rules engine (pure functions), and the UI. No build step, no libraries, no network calls. |
| `sw.js`, `manifest.webmanifest`, `icon*` | Make it installable and work offline. |
| `tests.js` | Unit tests for the scoring and rules engine. Run with `node tests.js`. They read the engine straight out of `index.html`. |

## Install on the phone home screen

The page must be opened once **over HTTPS while online**. After that, it works with no signal, and so does GPS altitude, because GPS needs no mobile data.

Once this branch is merged to `main`, the app is at **https://gensurshema.github.io/surgery-audit-log/altitude/**. Any other HTTPS static host works too.

- **Android (Chrome):** open the link → ⋮ menu → **Install app** (or *Add to Home screen*). Allow location when asked.
- **iPhone (Safari):** open the link → Share → **Add to Home Screen**. Allow location when asked.

Each phone keeps its own data. You can use one phone for both people, or each person can use their own phone and exchange exports.

## First steps on 18 Dec (in Bomdila)

1. Tap **I understand** on the disclaimer.
2. **More › People:** enter names, ages and history: prior AMS, prior HAPE/HACE, sulfonamide allergy, diabetes, blood pressure, medications. Tick who drives.
3. **Meds:** the 17 Dec doses were taken before you had the app. Use **Backfill** to mark them taken on schedule, or log each one with **Earlier…** and its real time.
4. Do a **Check-in** for each person, morning and evening. Vitals are optional; leave a field blank if you didn't measure it.
5. **Baseline:** none was recorded in Guwahati. The app takes the first low-risk reading as the baseline, or you can enter one in More › People.
6. **More › Checklist:** fill in hospital numbers, the descent route and road time, and the driver. The app does not make these up. 112 is always shown.
7. Cross-check the two oximeters on the same finger once (More › People).

## Export and backup

**More › Data and settings:**

- **All data (JSON):** a full backup. **Import JSON** on another phone restores it. Import replaces everything on that phone.
- **CSV:** check-ins, doses (with altitude, source, accuracy, fix age, lat/lon and sleeping altitude), treatments, the altitude log, and quick readings.
- **Meds › Export reminders (.ics):** dose reminders for the phone calendar. Use this as a fallback if system notifications don't fire.

Export a JSON backup every day. Data lives in this browser's storage on the phone; clearing site data deletes it.

## What it does (short)

- **Status per person:** GREEN, YELLOW, ORANGE or RED (icon and text, not colour alone), using Lake Louise 2018, SpO2 against an expected-by-altitude table and an absolute floor, HACE (tandem walk / orientation), HAPE (symptoms plus signs), failure-to-acclimatize trend, and analgesic masking.
  - The worse of the two people sets the group status.
  - A RED is only cleared by a new check-in.
  - CO poisoning is flagged first when a heater is on and both people have symptoms.
- **Altitude:** GPS (`watchPosition`, high accuracy).
  - Fixes worse than ±50 m are rejected; the app then uses a manual entry or the itinerary.
  - Sleeping altitude = "tonight I sleep at", else the latest reading 22:00–06:00, else the itinerary.
  - Flags a sleeping gain above 500 m/day over 3,000 m and a single-day ascent from low altitude.
  - "Climb high, sleep low" advice for excursions.
- **Planner:** "what if we go to X", using the app's current data. Gives LOW / MODERATE / HIGH or NOT RECOMMENDED, the reasons, tailored precautions, a kit check, a what-if comparison, and **Adopt this plan** to add its precautions to the checklist.
- **Meds:** the acetazolamide 125 mg BID schedule for 17–21 Dec.
  - Each dose is logged per person with time, altitude and its source.
  - Doses more than 2 h after the scheduled time are marked late.
  - Stock goes down automatically.
  - Optional doxycycline course.
- **Treatment:** opens by itself on YELLOW, ORANGE or RED.
  - Step 0 safety screen, then flows A (mild AMS), B (moderate), C (HACE) and D (HAPE).
  - Drug checks (sulfonamide allergy, diabetes, hypotension and others).
  - Every action is logged with time and altitude and reduces stock.
  - Recheck timers, the Sela descent-paradox warning, re-ascent rules, and a one-tap emergency handover message.
- **After 21 Dec** (sleeping altitude below 2,000 m), the app switches to post-altitude mode: fewer prompts and a lowland checklist.

## Limits

- GPS altitude is approximate (tens of metres). Browsers have no barometer access.
- Bluetooth oximeters: Chrome on Android only, standard Pulse Oximeter (0x1822) or Heart Rate (0x180D) devices only. Many consumer oximeters use their own protocols. Typing the numbers always works.
- System notifications only fire while the app is open or recently used. In-app banners always show; use the `.ics` export as a backup.
- The typical-incidence table is empty on purpose. Fill it in Settings from the literature; it is always shown labelled as approximate cohort data.

## Tests

```
node tests.js
```

51 tests cover every case in section 9 of the brief, plus a few more.
