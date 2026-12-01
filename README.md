# ResQScan

## Vercel deployment

The app runs as an Express Vercel Function. Production reports and the email outbox are stored in Neon Postgres; report photos are stored in Vercel Blob. The production database starts empty; local JSON data and local uploads are not migrated.

1. In Vercel, import `charlesssssz/ByteUs-ResQ-Scan` and use the repository root. Vercel installs dependencies from `package-lock.json`; no build command or output directory is required.
2. Create a Neon Postgres database and add its **pooled** connection string as `DATABASE_URL`.
3. Create/connect a Vercel Blob store. Add its read-write token as `BLOB_READ_WRITE_TOKEN`.
4. Add the environment variables below in Vercel Project Settings. Set them for Production, and Preview too if you use preview deployments.
5. Add `CRON_SECRET` as a GitHub Actions repository secret and `VERCEL_APP_URL` as a repository variable. Ensure GitHub Actions is enabled and this workflow is on the repository's default branch. GitHub Actions calls the protected email-worker endpoint every five minutes; see [`.github/workflows/email-worker.yml`](.github/workflows/email-worker.yml).
6. Deploy. The root route serves the reporter UI.

Required environment variables:

- `DATABASE_URL`: Neon pooled Postgres connection string.
- `BLOB_READ_WRITE_TOKEN`: Vercel Blob read-write token.
- `CRON_SECRET`: long random secret used to protect `/api/cron/email-worker`.
- `APP_ORIGIN`: your deployed origin, such as `https://your-project.vercel.app`.
- `ADMIN_PASSWORD` and `ADMIN_SESSION_SECRET`: admin login credentials; use a strong password and at least 32 random bytes for the session secret.
- `GEMINI_API_KEY`: Gemini API key for image classification.
- `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL`: optional model IDs. Defaults are `gemini-3.6-flash` and `gemini-3.5-flash-lite`; temporary 429/5xx/network errors are retried once on the primary model before falling back.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`: SMTP configuration for verification emails.

For GitHub Actions, add the same `CRON_SECRET` value used in Vercel under **Settings → Secrets and variables → Actions → Secrets**. Add `VERCEL_APP_URL` under **Variables**, using the deployed origin only (for example, `https://your-project.vercel.app`, without a trailing path). Scheduled runs are every five minutes; GitHub may delay scheduled workflows during periods of high load. Each call processes up to three due emails. You can also run the workflow manually from the Actions tab.

Do not upload `.env` or put secrets in source control. Add values through Vercel's Environment Variables settings. `.env.example` contains placeholders only.

The database adapter creates a `resq_app_state` JSONB row on first use and serializes writes with a database transaction. This preserves the existing app data model for a small deployment; a high-traffic deployment should move to normalized report and job tables.

## Local development

Without `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN`, local development uses the ignored `data/resq-db.json` file and `uploads/` directory. Run the API and email worker in separate PowerShell terminals:

```powershell
npm.cmd install
npm.cmd start
npm.cmd run worker
```

Run tests with `npm.cmd test`.
