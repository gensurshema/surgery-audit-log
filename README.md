# Surgery audit log

An offline app for logging a surgical unit's monthly morbidity and audit data, and producing the month-end tables.

Open https://gensurshema.github.io/surgery-audit-log/ and install it:

- **Android:** Chrome → ⋮ → Install app, or the optional Android app (APK): https://github.com/gensurshema/surgery-audit-log/releases/latest/download/SurgeryAuditLog.apk
- **iPhone and iPad:** Safari → Share → Add to Home Screen. Works on iOS 12 and later (older phones get small stand-ins from `compat.js`; blur effects show as plain backgrounds there).
- **Windows, Mac, Linux:** Chrome or Edge → the install icon in the address bar (or the Install button in the app). Safari on Mac: File → Add to Dock.

Patient data stays on the phone unless it joins its unit with **unit sync** (optional). Each unit has a PIN: PGs and interns enter it with their name and role, with no account or email, and several people can log at once. Only encrypted copies (AES-256-GCM, locked on the phone) go to a Google Sheet owned by the department. Only the unit's master key can delete, and deleted entries are kept in a Trash tab with the date and time. Setup for the software manager: [cloud/SETUP.md](cloud/SETUP.md).

Nothing is ever sent to this repository.
