require('dotenv').config();

const { mutateDb, readDb } = require('./server');
const { createEmailWorker } = require('./lib/verification-email');
const { createSmtpTransport } = require('./lib/smtp-transport');

let smtp;
try {
    smtp = createSmtpTransport();
} catch (error) {
    console.error(error.message);
    process.exit(1);
}

const worker = createEmailWorker({
    mutateDb,
    sendEmail: smtp.sendEmail,
    logger: console,
    backoffMs: [30000, 300000]
});
let processing = false;

async function startWorker() {
    await smtp.transporter.verify();
    console.log('Verification email worker connected to SMTP.');
    setInterval(async () => {
        if (processing) return;
        processing = true;
        try {
            const db = await readDb();
            const now = Date.now();
            const hasDueJob = Array.isArray(db.email_jobs) && db.email_jobs.some(job => (
                (job.status === 'queued' && Date.parse(job.next_attempt_at || '') <= now)
                || (job.status === 'processing' && Date.parse(job.locked_until || '') <= now)
            ));
            if (hasDueJob) await worker.processNext();
        } catch (error) {
            console.error('Unable to read the verification email outbox:', error);
        } finally {
            processing = false;
        }
    }, 1000);
}

startWorker().catch(error => {
    console.error('Unable to start verification email worker:', error);
    process.exitCode = 1;
});
