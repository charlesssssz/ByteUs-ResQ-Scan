# Verified report email notifications

The backend is Node.js/Express. When an admin verifies a report, the server records a verification-email job in the outbox as part of the same database update. A background worker sends the message and retries temporary failures up to three times. Verification still succeeds if delivery later fails.

The message goes only to reports with a valid submitter email. Older reports without a valid email are skipped. The system does not create another email job when an already-verified report is submitted for verification again.

## Configure

1. Copy `.env.example` to `.env` for local development.
2. Set `APP_ORIGIN` to the exact origin serving the app if it differs from `http://localhost:5000`.
3. Set `ADMIN_PASSWORD` to a unique password of at least 12 characters.
4. Generate a session signing secret and set `ADMIN_SESSION_SECRET`:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

5. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` using credentials from your SMTP provider. For implicit TLS, use the provider's secure port and set `SMTP_SECURE=true`; for submission with STARTTLS, port 587 and `SMTP_SECURE=false` are typical.
6. Submitters must provide a name and a valid email address with each new report.

Keep `.env` private and do not commit real passwords, signing secrets, or SMTP credentials. Use HTTPS in production so admin passwords and sessions are protected in transit.

## Local development

Without `DATABASE_URL`, local development persists data in the ignored `data/resq-db.json` file. Run the API and worker in separate terminals:

```powershell
npm.cmd install
npm.cmd start
npm.cmd run worker
```

The local worker verifies the SMTP connection at startup and polls the outbox. Failed deliveries retry after 30 seconds and 5 minutes, then stop after the third attempt. A failed delivery does not mark the report email as sent.

## Vercel deployment

Production data is stored in Neon Postgres and report photos in Vercel Blob. Set `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `CRON_SECRET`, `APP_ORIGIN`, admin credentials, Gemini credentials, and SMTP settings in Vercel's project environment variables.

Vercel Hobby Cron jobs are limited to one run per day, so the repository uses GitHub Actions to call `/api/cron/email-worker` every five minutes instead. Add `CRON_SECRET` as an Actions secret and `VERCEL_APP_URL` as an Actions variable. The endpoint requires the matching bearer token and processes up to three due jobs per call. GitHub scheduled runs can be delayed under load; use a different scheduler if tighter delivery timing is required.

The production database starts empty; local reports and photos are not migrated. The database adapter initializes its JSONB state row on first use and serializes writes in a transaction.

When an admin first verifies a report from the dashboard or Flagged Photos page, the page asks for the configured admin password. The server stores only a signed, one-hour, HttpOnly session cookie; the password is never sent to client-side storage.

Run the automated tests with:

```powershell
npm.cmd test
```
