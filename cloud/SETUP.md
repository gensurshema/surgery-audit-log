# Unit sync: setup for the app developer

Only the app developer (the person who looks after the app) needs this page. Everyone else joins inside the app with their unit's PIN, their name and their role. They need no account and no email.

| Who | What they hold | What it allows |
|---|---|---|
| PGs and interns of a unit | Unit PIN (6 digits) | Add and update their unit's entries, many phones at once |
| One person per unit | Unit master key | The same, and delete, restore from Trash, and change the PIN |
| The presenter | Presenter key | Read all six units for the presentation. Cannot change anything |
| App developer | Access key | Make and reset all of the above |

Without unit sync the app still works, and the data stays on each phone.

## Updating from the older script (email sign-in)

1. Open your script at **script.google.com**, signed in to the same Google account as before.
2. Select everything in the editor and delete it. Paste the whole of [`Code.gs`](Code.gs) and click **Save**.
3. Pick **setup** in the function list and click **Run**. Allow access if Google asks. Your access key stays the same and is shown in the Execution log.
4. Click **Deploy**, then **Manage deployments**, then the pencil icon. Choose **Version: New version** and click **Deploy**. The web address stays the same.
5. Continue with "Make the PINs" below.

Email sign-in stops working once this is done. Entries already on the phones stay there, and are sent to the unit when the phone joins with the PIN. The older files in the Drive folder are not touched or used.

## Setting it up for the first time

Do this on a computer. It takes about 10 minutes.

1. Sign in to Google with a personal Gmail account made for the department, in an incognito window. Hospital accounts usually cannot publish the script to "Anyone".
2. Go to **script.google.com** and click **New project**. Delete what is there, paste the whole of [`Code.gs`](Code.gs), and click **Save**.
3. Pick **setup** in the function list and click **Run**. Click **Review permissions** and choose your account. If you see "Google hasn't verified this app", click **Advanced**, then **Go to … (unsafe)**. It is your own script, so this is expected. Then click **Allow**.
4. Copy the **Access key** from the Execution log at the bottom.
5. Click **Deploy**, then **New deployment**, then the gear icon, then **Web app**. Set **Execute as: Me** first, then **Who has access: Anyone**. "Anyone" only appears when Execute as is "Me".
6. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

## Make the PINs

1. Open the **App developer** page in the app. It is hidden; the current developer shows the next one how to open it when handing over. Paste the access key and tap **Open**. The Web app URL is already built into the app; paste one only if you made a new deployment with a different address (then `SYNC_URL` in `index.html` has to be changed too, so that everyone else gets it).
2. Tap **Make the PINs and keys**. The app makes a PIN and a master key for each unit, and one presenter key.
3. They are shown **only until you leave the page**. Tap **Send** beside each one, or **Copy all** and keep the copy somewhere safe.

A lost PIN or key cannot be looked up, but you can make a new one here at any time. The entries stay as they are.

## The Google Sheet

The sheet **Audit log data** in your Drive has these tabs:

- **Unit I to Unit VI**: one row for each current entry.
- **Trash**: deleted entries, with the date, time and unit. The script never removes anything from here.
- **History**: the earlier version each time an entry is changed.
- **Log**: phones joining, PIN changes and paused PINs.

The patient details, and the names of the people entering them, are scrambled in every tab. They are read in the app: the master key holder opens Trash from the Backup tab, and earlier versions from the patient's page. Do not edit, sort or delete rows by hand.

## Safety

- **Turn on 2-Step Verification for this Google account.** Whoever controls the account, or has the access key, can reset every PIN and so open the data. The sheet by itself cannot be read.
- PINs and keys are never stored in Google, only one-way fingerprints of them.
- Five wrong PINs pause joining for that unit for 15 minutes, then longer each time. Phones that have already joined are not affected. You can unlock it on the App developer page.
- The PIN does not have to change when someone leaves. To remove their access, change the PIN and choose to sign out the other phones.
- Names and roles are typed by each person and are not checked. The limits for interns (no month sign-off) are kept by the app, not by Google. Deleting is different: the script itself refuses it without the master key.
- **Access key seen by the wrong person**: App developer page, then **Replace the access key**.

## Several people on one unit

- Each phone sends a change within seconds when it has internet, and looks for the others' changes about every minute and a half while the app is open. Without internet, changes wait on the phone.
- If two people change different details of one patient, both are kept. If they change the same detail, the newer one is kept and the other is shown under "edits to review" for a PG.
- The same IP number entered twice shows as a possible duplicate. The master key holder can join them.
- The Backup tab lists the unit's phones and when each last synced.

## Feedback

Feedback from the Backup tab goes to a separate sheet, **Audit log feedback**. No name, email or unit is recorded, and long numbers are removed. Likes and dislikes of beta changes go to the same sheet. If someone changes their mind, the last row with the same voter number counts.
