# Verified report email notifications

The backend is Node.js/Express with JSON-file persistence. Verified-report notices are placed in the database-backed email outbox, then delivered by the separate Nodemailer worker. Reports submitted before name and email collection was added cannot receive a notice unless their contact fields are updated.

## Configure

1. Copy `.env.example` to `.env`.
2. Set `APP_ORIGIN` to the exact origin serving the app if it differs from `http://localhost:5000`.
3. Set `ADMIN_PASSWORD` to a unique password of at least 12 characters.
4. Generate a session signing secret and set `ADMIN_SESSION_SECRET`:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

5. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` using credentials from your SMTP provider. For implicit TLS, use the provider's secure port and set `SMTP_SECURE=true`; for submission with STARTTLS, port 587 and `SMTP_SECURE=false` are typical.
6. Submitters must provide a name and a valid email address with each new report.

Keep `.env` private and do not commit real passwords, signing secrets, or SMTP credentials. Use HTTPS in production so admin passwords and sessions are protected in transit.

## Run

Install dependencies once with `npm install`. Start the API and worker in separate terminals:

```powershell
npm start
npm run worker
```

The worker verifies the SMTP connection at startup, polls the outbox, and logs successful sends and failures. Failed deliveries retry up to three attempts with 30-second and 5-minute backoffs. After the final failure, the report's `verification_email_status` is `failed`; the email is not marked sent.

When an admin first verifies a report from the dashboard or Flagged Photos page, the page asks for the configured admin password. The server stores only a signed, one-hour, HttpOnly session cookie; the password is never sent to client-side storage. Repeated verification requests do not create another email job.

Run the focused automated tests with:

```powershell
npm test
```
