const crypto = require('crypto');

const EMAIL_PATTERN = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i;
const MAX_ATTEMPTS = 3;

function isValidEmail(email) {
    if (typeof email !== 'string' || email.length > 254) return false;
    const normalizedEmail = email.trim();
    const [localPart] = normalizedEmail.split('@');
    return localPart.length <= 64
        && !normalizedEmail.includes('..')
        && EMAIL_PATTERN.test(normalizedEmail);
}

function enqueueVerificationEmail(db, report, now = new Date()) {
    if (!report || report.status_code !== 'verified') return null;
    if (report.verification_email_sent_at || report.verification_email_enqueued_at) return null;
    if (!isValidEmail(report.email)) {
        report.verification_email_status = 'skipped_invalid_email';
        return null;
    }

    if (!Array.isArray(db.email_jobs)) db.email_jobs = [];
    if (db.email_jobs.some(job => job.report_id === report.id)) return null;

    const queuedAt = now.toISOString();
    const job = {
        id: crypto.randomUUID(),
        report_id: report.id,
        status: 'queued',
        attempts: 0,
        max_attempts: MAX_ATTEMPTS,
        next_attempt_at: queuedAt,
        created_at: queuedAt,
        verified_at: report.verified_at || queuedAt
    };

    db.email_jobs.push(job);
    report.verification_email_job_id = job.id;
    report.verification_email_enqueued_at = queuedAt;
    report.verification_email_status = 'queued';
    return job;
}

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatEmailDate(value) {
    const date = value ? new Date(value) : null;
    if (!date || !Number.isFinite(date.getTime())) return 'Not available';
    return `${date.toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Manila'
    })} PHT`;
}

function createVerificationEmail(report, verifiedAt) {
    const name = String(report.user_name || 'there').trim() || 'there';
    const reportId = report.reportId || report.id || 'Report';
    const title = report.title || report.description || 'Submitted damage report';
    const submittedAt = formatEmailDate(report.created_at || report.submitted);
    const verifiedAtText = formatEmailDate(verifiedAt || report.verified_at);

    return {
        to: report.email,
        subject: 'Your report has been verified',
        messageId: `<${crypto.createHash('sha256').update(String(report.id)).digest('hex')}@resq-scan.local>`,
        text: [
            `Hello ${name},`,
            '',
            'Your report has been reviewed and confirmed as legitimate by the ResQ-Scan admin team.',
            '',
            `Report ID: ${reportId}`,
            `Report title: ${title}`,
            `Date submitted: ${submittedAt}`,
            `Date verified: ${verifiedAtText}`,
            '',
            'No further action is required at this time. Keep your report ID for any follow-up with your local DRRMO.',
            '',
            'Regards,',
            'ResQ-Scan / DRRMO'
        ].join('\n'),
        html: `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,sans-serif;color:#1f2937;">
  <main style="max-width:600px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">
    <h1 style="margin:0 0 20px;font-size:22px;color:#0f3b63;">Your report has been verified</h1>
    <p>Hello ${escapeHtml(name)},</p>
    <p>Your report has been reviewed and confirmed as legitimate by the ResQ-Scan admin team.</p>
    <dl>
      <dt><strong>Report ID</strong></dt><dd>${escapeHtml(reportId)}</dd>
      <dt><strong>Report title</strong></dt><dd>${escapeHtml(title)}</dd>
      <dt><strong>Date submitted</strong></dt><dd>${escapeHtml(submittedAt)}</dd>
      <dt><strong>Date verified</strong></dt><dd>${escapeHtml(verifiedAtText)}</dd>
    </dl>
    <p>No further action is required at this time. Keep your report ID for any follow-up with your local DRRMO.</p>
    <p>Regards,<br>ResQ-Scan / DRRMO</p>
  </main>
</body>
</html>`
    };
}

function createEmailWorker({
    mutateDb,
    sendEmail,
    logger = console,
    now = () => new Date(),
    backoffMs = [30000, 300000],
    processingLeaseMs = 10 * 60 * 1000
}) {
    if (typeof mutateDb !== 'function' || typeof sendEmail !== 'function') {
        throw new TypeError('Email worker requires mutateDb and sendEmail functions.');
    }

    async function processNext() {
        const claimed = await mutateDb(db => {
            if (!Array.isArray(db.email_jobs)) db.email_jobs = [];
            const currentTime = now();
            const currentTimeMs = currentTime.getTime();

            const job = db.email_jobs.find(candidate => {
                if (candidate.status === 'processing'
                    && Date.parse(candidate.locked_until || '') <= currentTimeMs) {
                    candidate.status = 'queued';
                    candidate.next_attempt_at = currentTime.toISOString();
                    delete candidate.locked_until;
                }
                return candidate.status === 'queued'
                    && Date.parse(candidate.next_attempt_at || '') <= currentTimeMs;
            });
            if (!job) return null;

            const report = db.reports.find(candidate => candidate.id === job.report_id);
            if (!report) {
                job.status = 'failed';
                job.last_error = 'Report no longer exists.';
                job.completed_at = currentTime.toISOString();
                return { failed: true, reason: job.last_error };
            }
            if (report.verification_email_sent_at) {
                job.status = 'sent';
                job.sent_at = report.verification_email_sent_at;
                report.verification_email_status = 'sent';
                return { alreadySent: true };
            }

            job.status = 'processing';
            job.attempts += 1;
            job.locked_until = new Date(currentTimeMs + processingLeaseMs).toISOString();
            report.verification_email_status = 'processing';
            return {
                jobId: job.id,
                reportId: report.id,
                attempt: job.attempts,
                verifiedAt: job.verified_at,
                report: { ...report }
            };
        });

        if (!claimed) return 'idle';
        if (claimed.failed) {
            logger.error(`Verification email job failed: ${claimed.reason}`);
            return 'failed';
        }
        if (claimed.alreadySent) return 'sent';

        let message;
        try {
            message = createVerificationEmail(claimed.report, claimed.verifiedAt);
            await sendEmail(message);
        } catch (error) {
            const failedAt = now();
            const failure = await mutateDb(db => {
                const job = db.email_jobs.find(candidate => candidate.id === claimed.jobId);
                const report = db.reports.find(candidate => candidate.id === claimed.reportId);
                if (!job || !report) {
                    throw new Error(`Could not persist failed email attempt for ${claimed.reportId}.`);
                }

                delete job.locked_until;
                job.last_error = error.message || 'Email delivery failed.';
                if (job.attempts < job.max_attempts) {
                    const delay = backoffMs[job.attempts - 1] || backoffMs[backoffMs.length - 1] || 0;
                    job.status = 'queued';
                    job.next_attempt_at = new Date(failedAt.getTime() + delay).toISOString();
                    report.verification_email_status = 'queued';
                    return { status: 'retrying', attempt: job.attempts };
                }

                job.status = 'failed';
                job.completed_at = failedAt.toISOString();
                report.verification_email_status = 'failed';
                return { status: 'failed', attempt: job.attempts };
            });
            logger.error(`Verification email ${failure.status} for ${claimed.reportId} (attempt ${failure.attempt}): ${error.message}`);
            return failure.status;
        }

        const sentAt = now().toISOString();
        await mutateDb(db => {
            const job = db.email_jobs.find(candidate => candidate.id === claimed.jobId);
            const report = db.reports.find(candidate => candidate.id === claimed.reportId);
            if (!job || !report) {
                throw new Error(`Email was accepted but sent state could not be persisted for ${claimed.reportId}.`);
            }
            job.status = 'sent';
            job.sent_at = sentAt;
            job.completed_at = sentAt;
            delete job.locked_until;
            delete job.last_error;
            report.verification_email_sent_at = report.verification_email_sent_at || sentAt;
            report.verification_email_status = 'sent';
            return null;
        });
        logger.info(`Verification email sent for ${claimed.reportId}.`);
        return 'sent';
    }

    return { processNext };
}

module.exports = {
    createEmailWorker,
    createVerificationEmail,
    enqueueVerificationEmail,
    isValidEmail
};
