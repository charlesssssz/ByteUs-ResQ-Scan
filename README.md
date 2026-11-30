# ResQScan notifications

## Verified-report email notifications

When an admin first verifies a report, the API queues a verification email in the JSON database. The separate email worker sends it asynchronously, so email delivery failures do not block report verification. Reports require a valid email address.

## Configure email

Copy `.env.example` to `.env` if you do not already have a local `.env`, then configure the SMTP settings. Keep credentials in `.env`; do not commit them.

## Run

Run the API and email worker in separate PowerShell terminals:

```powershell
npm.cmd start
npm.cmd run worker
```

Run tests with `npm.cmd test`.
