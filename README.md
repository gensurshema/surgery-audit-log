# Surgery audit log

An offline app for logging a surgical unit's monthly morbidity and audit data, and producing the month-end tables.

Open https://gensurshema.github.io/surgery-audit-log/ and install it:

- **Android:** Chrome → ⋮ → Install app, or the optional Android app (APK): https://github.com/gensurshema/surgery-audit-log/releases/latest/download/SurgeryAuditLog.apk
- **iPhone and iPad:** Safari → Share → Add to Home Screen. Works on iOS 12 and later (older phones get small stand-ins from `compat.js`; blur effects show as plain backgrounds there).
- **Windows, Mac, Linux:** Chrome or Edge → the install icon in the address bar (or the Install button in the app). Safari on Mac: File → Add to Dock.

Patient data stays on the phone unless a unit turns on **Drive sync** (optional). Drive sync sends only encrypted copies (AES-256-GCM, locked with a department passphrase on the phone) to a Google Drive folder owned by the department. PGs and interns sign in with an approved email address and a one-time code, so several people on a unit can log patients at once; entries are joined record by record and duplicates are flagged. No other personal details are taken. Setup: [cloud/SETUP.md](cloud/SETUP.md).

Nothing is ever sent to this repository.
