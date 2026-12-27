# Unit sync: setup for the app developer

Only the app developer (the person who looks after the app) needs this page. Everyone else joins inside the app with their unit's PIN, their name and their role. They need no account and no email.

| Who | What they hold | What it allows |
|---|---|---|
| PGs and interns of a unit | Unit PIN (6 digits) | Add and update their unit's entries, many phones at once |
| The unit's PGs | Unit master key, on two phones of the unit each month | The same, and delete, restore from Trash, and change the PIN |
| The presenter | Presenter key | Read all six units for the presentation, and keep the numbers taken from units' sheets. Cannot change any unit's entries |
| App developer | Access key, and a code from the script's Gmail each time | Make and reset all of the above |

Without unit sync the app still works, and the data stays on each phone.

## Updating the script

PINs, keys and entries stay as they are.

1. Open your script at **script.google.com**, signed in to the Google account that owns it.
2. Select everything in the editor and delete it. Paste the whole of [`Code.gs`](Code.gs) and click **Save**.
3. Pick **setup** in the function list and click **Run**. Allow access if Google asks. **Do this before the next step**: until access is allowed, the app cannot reach the new version.
4. Click **Deploy**, then **Manage deployments**, then the pencil icon. Choose **Version: New version** and click **Deploy**. The web address stays the same.

## Setting it up for the first time

Do this on a computer. It takes about 10 minutes.

1. Sign in to Google with a personal Gmail account made for the department, in an incognito window. Hospital accounts usually cannot publish the script to "Anyone".
2. Go to **script.google.com** and click **New project**. Delete what is there, paste the whole of [`Code.gs`](Code.gs), and click **Save**.
3. Pick **setup** in the function list and click **Run**. Click **Review permissions** and choose your account. If you see "Google hasn't verified this app", click **Advanced**, then **Go to … (unsafe)**. It is your own script, so this is expected. Then click **Allow**.
4. Copy the **Access key** from the Execution log at the bottom.
5. Click **Deploy**, then **New deployment**, then the gear icon, then **Web app**. Set **Execute as: Me** first, then **Who has access: Anyone**. "Anyone" only appears when Execute as is "Me".
6. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

## Make the PINs

The App developer page asks for a 6-digit code each time. The script emails it to the Google account that owns the script; the address cannot be changed from the app. A code works once, within 10 minutes, and opens the page for 15 minutes on that phone.

1. Open the **App developer** page in the app. It is hidden; the current developer shows the next one how to open it when handing over. Paste the access key and tap **Open**. The Web app URL is already built into the app; paste one only if you made a new deployment with a different address (then `SYNC_URL` in `index.html` has to be changed too, so that everyone else gets it).
2. Tap **Make the PINs and keys**. The app makes a PIN and a master key for each unit, and one presenter key.
3. They are shown **only until you leave the page**. Tap **Send** beside each one, or **Copy all** and keep the copy somewhere safe.

To let a unit join in one tap, tap **Joining link** beside it and enter its PIN once. Send the link only to that unit's own group: anyone who has it can join the unit. PGs can make the same link in More → Unit sync. The PIN sits after the `#` in the link, so it is not sent to the website.

A lost PIN or key cannot be looked up, but you can make a new one here at any time. The entries stay as they are.

## The master key: two phones a month

Each unit's master key works on two phones for each month, one for each PG. It counts for the month chosen at the top of the app: for a new month both places are free again, and each PG enters the same key once more. A place lasts until the end of the next month, so that last month can be finished. If a PG changes phones, open the App developer page and tap **Free this place** beside the old phone's ID. A new master key also frees both places.

## Sunday OPD

The app follows the Sunday roster (Unit I to VI in turn). If the order changes, the presenter changes it once in presenter mode (**Change the Sunday roster**) and every later Sunday follows on all phones. For this, only the date of a Sunday and the unit number are kept unscrambled, in the script's settings.

## The Google Sheet

The sheet **Audit log data** in your Drive has these tabs:

- **Unit I to Unit VI**: one row for each current entry.
- **Trash**: deleted entries, with the date, time and unit. The script never removes anything from here.
- **History**: the earlier version each time an entry is changed.
- **Log**: phones joining, PIN changes and paused PINs.

The patient details, and the names of the people entering them, are scrambled in every tab. They are read in the app: a PG with the master key opens Trash from the Backup tab, and earlier versions from the patient's page. Do not edit, sort or delete rows by hand.

## Safety

- **Turn on 2-Step Verification for this Google account.** Whoever controls the account receives the developer codes and can reset every PIN, and so open the data. The access key alone is not enough. The sheet by itself cannot be read.
- PINs and keys are never stored in Google, only one-way fingerprints of them.
- Five wrong PINs pause joining for that unit for 15 minutes, then longer each time. Phones that have already joined are not affected. You can unlock it on the App developer page.
- The PIN does not have to change when someone leaves. To remove their access, change the PIN and choose to sign out the other phones.
- Names and roles are typed by each person and are not checked. The limits for interns (no OPD numbers, no month sign-off) are kept by the app, not by Google. Deleting is different: the script itself refuses it without the master key.
- **Access key seen by the wrong person**: App developer page, then **Replace the access key**.

## Several people on one unit

- Each phone sends a change within seconds when it has internet, and looks for the others' changes about every minute and a half while the app is open. Without internet, changes wait on the phone.
- If two people change different details of one patient, both are kept. If they change the same detail, the newer one is kept and the other is shown under "edits to review" for a PG.
- The same IP number entered twice shows as a possible duplicate. A PG with the master key can join them.
- The Backup tab lists the unit's phones and when each last synced.

## Feedback

Feedback from the Backup tab goes to a separate sheet, **Audit log feedback**. No name, email or unit is recorded, and long numbers are removed. Likes and dislikes of beta changes go to the same sheet. If someone changes their mind, the last row with the same voter number counts.

The **Usage** tab of that sheet counts how often each screen or button was used in a week, with all phones added together. It does not say which phone, unit or person. Anyone can turn it off in More → Feedback. The app developer page shows the same counts.
