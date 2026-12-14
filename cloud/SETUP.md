# Drive sync: one-time setup

Drive sync is **optional**. Without it, the app works as before and the data stays on each phone.

With it:
- Every unit's entries are kept as an encrypted copy in one Google Drive folder that you own.
- The presenter can load all units in one tap.
- A PG who changes or resets their phone can get their unit's data back.

**Who can see what**
- Data is encrypted on the phone with a department passphrase before it is sent. Google, and anyone who opens the Drive folder, see only scrambled text.
- Each PG signs in with an email address that you have approved. They type a 6-digit code that is emailed to them. Only the email address is recorded. No Google account login is needed and nothing else is taken.

The setup takes about 10 minutes, on a computer.

## 1. Create the script

1. Sign in to Google with the account that will own the data (your hospital account for now; see "Moving to the department account" below).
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
3. Set **Execute as: Me** and **Who has access: Anyone**.
   - "Anyone" only lets the app reach the script. Without the access key, a signed-in approved email and the passphrase, nobody can read or change anything.
   - If your hospital account doesn't offer "Anyone", the hospital's Google admin has blocked it. Use the department account or a personal Gmail account for now.
4. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

## 4. Approve the PGs

Open the Sheet in the Drive folder. Add one row per PG:

| Email | Access | Note |
|---|---|---|
| pg.unit1@… | I | |
| pg.unit3@… | III | |
| presenter@… | presenter | |

- **A unit (I to VI)**: the PG can sync and restore that unit only.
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

## If something goes wrong

- **"Drive has another copy"**: two phones are logging the same unit. Keep one phone per unit. Choose which data is right. A replaced copy is kept in the `history` folder.
- **A setup link was shared with the wrong people**: in the script, run **newKey**, then share the new link with your PGs. To also sign every phone out, run **signOutEveryone**.
- **Old copies**: the `history` folder keeps a daily copy of each unit for 180 days.
- **Changed `Code.gs`** (an app update): paste the new code, then go to **Deploy**, then **Manage deployments**, click the pencil icon, choose **Version: New version**, and click **Deploy**. The URL stays the same.

## Moving to the department account

1. Do steps 1 to 4 with the department account. You get a new URL, key and Sheet.
2. Each PG opens the new setup link, signs in, and enters the same passphrase. Their phone uploads everything it holds to the new Drive.
3. When all units show in the new folder, delete the old script's deployment (**Deploy**, then **Manage deployments**, then **Archive**) and the old folder.
