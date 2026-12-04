# Trustee birthdays

Requested by Albert Grasso, November 30, 2026: record living brothers' birthdays with access limited to the Trustees.

- `/trustees`: private list. Add, edit, delete, approve brother submissions, filter to the next 30 days or entries awaiting review, search, and download a CSV. Not linked from site navigation and marked noindex.
- `/brothers/birthday`: open form a trustee can send to brothers. Entries arrive marked "awaiting review" and appear only in the Trustees list. Nothing is published.
- Access: trustees share one password. The site administrator sets or changes it on `/trustees` while signed in to `/admin`; only a PBKDF2 hash is stored (`trustee_settings.password_hash`). Changing it signs all trustees out. A signed-in administrator can always open the page.
- Storage: `trustee_birthdays` and `trustee_settings` in the production Neon database, created automatically on first use (`db/trustee_birthdays.sql` records the schema). No new environment variables; sessions use the existing `SESSION_SIGNING_SECRET`.
- Database administrators can technically read the stored entries.
