# Trustee birthdays

Requested by Albert Grasso, November 30, 2026: record living brothers' birthdays with access limited to the Trustees.

- `/trustees`: private list for trustees (shared password). Add, edit, delete, next-30-days view, search, CSV upload and download. Not linked from site navigation and marked noindex.
- `/admin/trustees` (Trustees button on the admin dashboard): the same list, plus the setting for the shared trustee password. Only a PBKDF2 hash is stored (`trustee_settings.password_hash`); changing it signs all trustees out.
- `/brothers/birthday`: open form a trustee can send to brothers. Entries go straight onto the list, tagged "Sent in by the brother". Nothing is published. There is no approval step: anyone with the trustee password is trusted to add and edit directly.
- CSV columns (download and upload match): Name, Chapter / line, Month, Day, Year, Email, Notes. Upload skips anyone already listed with the same name and birthday and reports bad rows by row number.
- Storage: `trustee_birthdays` and `trustee_settings` in the production Neon database, created automatically on first use (`db/trustee_birthdays.sql`). No new environment variables; sessions use the existing `SESSION_SIGNING_SECRET`.
- Initial data: the living brothers in the Alpha directory PDFs that have a full birth date and no death date, minus anyone on In Memoriam or the R.I.P. tab of Alexander Sanjenis's "Brothers (to Grasso).xlsx". The file is uploaded through the admin page and is not stored in Git.
- Database administrators can technically read the stored entries.
