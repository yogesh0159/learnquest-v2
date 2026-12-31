# Security

## Report a problem
Please write to **chavansir12@gmail.com** (subject "LearnQuest security"). Do not open a public issue. English, Hindi or Marathi is fine. Please do not test with the accounts of other people.

## What protects the accounts
| Risk | Protection |
|---|---|
| Guessing a password or PIN | locked after wrong tries, saved in the database (`backend/utils/login-guard.js`): PIN 5 tries, later 1 hour and 24 hours; limits per network address |
| Stolen login | logins end by themselves (parent 1 day, player 7 days), at a password/PIN change and with "Sign out everywhere"; deleted accounts stop at once |
| Weak or leaked password | at least 8 characters, common ones refused, stored only as bcrypt hash |
| Foreign scripts in the pages (XSS) | Content-Security-Policy with a fingerprint per inline script, no code or fonts from other servers, all texts from people escaped |
| Prepared links | the server address can be changed only on a developer's own computer |
| SQL injection | only prepared statements; the normal database connection cannot run several statements at once |
| Seeing other families' data | every request checks that the profile belongs to the signed-in parent (tested in `backend/test/security.test.js`) |
| Old packages | Dependabot, `npm audit` in CI, CodeQL scan, fixed versions and pinned GitHub actions |

## Checklist for the owner
1. Railway variables: `NODE_ENV=production`, a private `JWT_SECRET` of 32+ random characters, `MYSQL_URL`; never copy them into the repository.
2. Railway: the MySQL service has no public address; daily backups are on.
3. GitHub, Google Play, Railway and the e-mail account: two-step login.
4. GitHub -> Settings -> Advanced Security: secret scanning, push protection and Dependabot alerts on.
5. The Android upload key stays outside the repository, with two copies.
