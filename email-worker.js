require('dotenv').config();

const nodemailer = require('nodemailer');
const { mutateDb, readDb } = require('./server');
const { createEmailWorker } = require('./lib/verification-email');

const smtpHost = process.env.SMTP_HOST;
const smtpPort = Number(process.env.SMTP_PORT || 587);
const mailFrom = process.env.SMTP_FROM;

if (!smtpHost || !mailFrom || !Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    console.error('Email worker requires valid SMTP_HOST, SMTP_PORT, and SMTP_FROM settings.');
    process.exit(1);
}

const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: String(process.env.SMTP_SECURE).toLowerCase() === 'true',
    auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD || '' }
        : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 30000
});

const worker = createEmailWorker({
    mutateDb,
    sendEmail: message => transporter.sendMail({ ...message, from: mailFrom }),
    logger: console,
    backoffMs: [30000, 300000]
});
let processing = false;

async function startWorker() {
    await transporter.verify();
    console.log('Verification email worker connected to SMTP.');
    setInterval(() => {
        if (processing) return;
        try {
            const db = readDb();
            const now = Date.now();
            const hasDueJob = Array.isArray(db.email_jobs) && db.email_jobs.some(job => (
                (job.status === 'queued' && Date.parse(job.next_attempt_at || '') <= now)
                || (job.status === 'processing' && Date.parse(job.locked_until || '') <= now)
            ));
            if (!hasDueJob) return;
        } catch (error) {
            console.error('Unable to read the verification email outbox:', error);
            return;
        }

        processing = true;
        worker.processNext()
            .catch(error => {
                console.error('Verification email worker encountered an unexpected error:', error);
            })
            .finally(() => { processing = false; });
    }, 1000);
}

startWorker().catch(error => {
    console.error('Unable to start verification email worker:', error);
    process.exitCode = 1;
});
