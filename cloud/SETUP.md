# Drive sync: one-time setup

Drive sync is **optional**. Without it, the app works as before and the data stays on each phone.

With it:
- Every unit's entries are kept as an encrypted copy in one Google Drive folder that you own.
- The presenter can load all units in one tap.
- A PG who changes or resets their phone can get their unit's data back.
- Several people on one unit (PGs and interns) can log patients at the same time on their own phones. Their entries are joined record by record.

**Who can see what**
- Data is encrypted on the phone with a department passphrase before it is sent. Google, and anyone who opens the Drive folder, see only scrambled text.
- Each PG signs in with an email address that you have approved. They type a 6-digit code that is emailed to them. Only the email address is recorded. No Google account login is needed and nothing else is taken.

The setup takes about 10 minutes, on a computer.

## 1. Create the script

1. Sign in to Google with the account that will own the data. **Use a personal Gmail account made for the department** (for example, surgery.audit.yourdept@gmail.com), in an incognito window. Hospital (Workspace) accounts usually cannot publish the script to "Anyone" (see step 3).
2. Go to **script.google.com** and click **New project**.
3. Delete everything in the editor. Paste the whole of [`Code.gs`](Code.gs) from this folder. Click the **Save** icon.
4. Click the project name at the top and rename it to **Audit log sync**.

## 2. Run setup once

1. In the toolbar, pick **setup** in the function list, then click **Run**.
2. Google asks for permission. Click **Review permissions** and choose your account.
   - If you see "Google hasn't verified this app", click **Advanced**, then **Go to Audit log sync (unsafe)**. It is your own script, so this is expected.
   - Then click **Allow**. The script asks for access to Drive (to store the files), Sheets (the approved list), and sending email as you (the sign-in codes).
3. The **Execution log** at the bottom shows three lines. Copy the **Access key** (a long string of letters and numbers).

Setup creates two things in your Drive:
- A folder called **Surgery audit log sync**.
- Inside it, a Google Sheet called **Audit sync – approved PGs and sign-in log**. Your own email is already in it with access **all**.

## 3. Publish it as a web app

1. Click **Deploy**, then **New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** first, then **Who has access: Anyone**.
   - **"Anyone" only appears when Execute as is "Me".** With "User accessing the web app", the list stops at "Anyone with Google account", and the app cannot use that.
   - Still no "Anyone"? You are probably in the hospital account without knowing it (Google opens the first account you signed in to). Open an incognito window, sign in to the personal Gmail only, and open the script from there. Check the top-right picture shows the Gmail account.
   - "Anyone" only lets the app reach the script. Without the access key, a signed-in approved email and the passphrase, nobody can read or change anything.
   - If your hospital account doesn't offer "Anyone", the hospital's Google admin has blocked it. Use the department account or a personal Gmail account for now.
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

## 4. Approve the PGs

Open the Sheet in the Drive folder. Add one row per PG:

| Email | Access | Note |
|---|---|---|
| pg.unit1@… | I | |
| pg.unit3@… | III | |
| intern.a@… | III intern | |
| presenter@… | presenter | |

- **A unit (I to VI)**: a PG of that unit. They can add, change and delete entries, join duplicates, sign off the month and reopen it.
- **A unit followed by `intern`** (for example `III intern`): an intern of that unit. They can add and update patients, OPD days and scopies. They cannot delete anything, sign off a month or change a month that a PG has signed off.
- **presenter**: the PG can load every unit in presenter mode. Use `III, presenter` for a PG who does both.
- **all**: full access, for you.

To remove someone, delete their row. Their phone stops syncing at its next attempt. The **Log** tab shows who signed in, synced, or loaded the units, and when.

## 5. Connect your own phone

1. In the app, open the **Backup** tab, then **Drive sync**.
2. Open "Setting it up for the first time?". Paste the **Web app URL** and the **Access key**, then tap **Next**.
3. Type your email and tap **Email me a code**. Enter the 6-digit code.
4. Choose the **department passphrase**: at least 10 characters, easy to say aloud, hard to guess (for example, three unrelated words and a number).
   - The first phone sets the passphrase. Every other phone must use the same one.
   - **If it is forgotten, nobody can open the Drive copies.** Keep it written down somewhere safe.
5. Tap **Share setup link** and send the link to the PGs on WhatsApp. The link holds the web address and access key, **not** the passphrase. Tell them the passphrase in person.

## What each PG does

1. Open the setup link on their phone. If they use the Android app, copy the link and paste it into Backup, then Drive sync.
2. Enter their email and the code they receive.
3. Enter the department passphrase.

After that, the phone syncs about 30 seconds after each change, whenever it has internet.

## Several people on one unit

- Everyone signs in with their own email, so each entry shows who added it and who last changed it.
- Each phone sends its changes about 30 seconds after an edit, and picks up the others' changes when the app is opened.
- If two people change the same patient before syncing, the newer change is kept. The other version goes to **Check team entries** (on the Patients tab) for a PG to look at.
- The same IP number entered twice, or the same OPD day logged twice, shows as a **possible duplicate**. A PG joins them in one tap. Details from both are kept.
- The Backup tab lists each person's devices and when each last synced. A device that has not synced for 2 days is flagged, because its entries are not in the unit's copy yet.
- Intern limits are kept by the app. The server cannot read the encrypted data, so it cannot check them. Only approve people you trust with the unit's data.

## If something goes wrong

- **A setup link was shared with the wrong people**: in the script, run **newKey**, then share the new link with your PGs. To also sign every phone out, run **signOutEveryone**.
- **Old copies**: the `history` folder keeps a daily copy of each unit for 180 days.
- **Changed `Code.gs`** (an app update, such as team sync in version 3.1): paste the new code, then go to **Deploy**, then **Manage deployments**, click the pencil icon, choose **Version: New version**, and click **Deploy**. The URL stays the same.

## Feedback

Anyone using the app can send feedback from the Backup tab, without signing in. It is added to a sheet called **Audit log feedback** in the same Drive folder (created when the first feedback arrives). No name, email or unit is recorded, and long numbers are removed. This needs version 4 of `Code.gs`; until the script is updated, feedback waits on each phone and is sent by itself afterwards.

Opinions on beta changes (Like or Dislike, with an optional reason) go to the same sheet. If someone changes their mind, the last row with the same voter number counts.

## Moving to the department account

1. Do steps 1 to 4 with the department account. You get a new URL, key and Sheet.
2. Each PG opens the new setup link, signs in, and enters the same passphrase. Their phone uploads everything it holds to the new Drive.
3. When all units show in the new folder, delete the old script's deployment (**Deploy**, then **Manage deployments**, then **Archive**) and the old folder.
