# Surgery audit log

An offline app for logging a surgical unit's monthly morbidity and audit data, and producing the month-end tables.

Open https://gensurshema.github.io/surgery-audit-log/ in Chrome on Android and choose "Install app" or "Add to Home screen". An optional Android app is available under Releases.

Patient data stays on the phone unless a unit turns on **Drive sync** (optional). Drive sync sends only encrypted copies (AES-256-GCM, locked with a department passphrase on the phone) to a Google Drive folder owned by the department. PGs sign in with an approved email address and a one-time code. No other personal details are taken. Setup: [cloud/SETUP.md](cloud/SETUP.md).

Nothing is ever sent to this repository.
