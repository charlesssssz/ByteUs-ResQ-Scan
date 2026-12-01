const { enqueueVerificationEmail } = require('./verification-email');

function createVerifyReportHandler({ mutateDb, logger = console, now = () => new Date() } = {}) {
    if (typeof mutateDb !== 'function') {
        throw new TypeError('Report verification handler requires mutateDb.');
    }

    return async (req, res, next) => {
        const targetId = req.params.id;
        const requestedStatus = req.body && req.body.status;
        if (requestedStatus !== undefined
            && !['verified', 'legitimate'].includes(String(requestedStatus).toLowerCase())) {
            return res.status(400).json({ error: 'Only verified or legitimate report status can trigger verification.' });
        }
        const { severity, officer, notes, decision } = req.body || {};
        const currentTime = now();
        const formattedTimestamp = currentTime.toLocaleString('en-PH', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: 'Asia/Manila'
        }) + ' PHT';
        let result;
        try {
            result = await mutateDb(db => {
                const report = db.reports.find(candidate => candidate.id === targetId || candidate.reportId === targetId);
                if (!report) return null;

                const wasVerified = report.status_code === 'verified';
                const validSeverity = ['sev', 'mod', 'min'].includes(severity) ? severity : report.severity;
                const initialSeverity = report.ai_severity || report.severity;
                const computedDecision = decision || (validSeverity === initialSeverity ? 'confirmed' : 'reclassified');
                report.severity = validSeverity;
                report.verifiedSeverity = validSeverity;
                report.verified = true;
                report.status_code = 'verified';
                report.status = 'Verified by DRRMO';
                report.decision = computedDecision;
                report.officer = (officer || 'Duty Officer (CDRRMO)').trim();
                if (typeof notes === 'string') report.notes = notes.trim();
                report.verified_at = wasVerified && report.verified_at ? report.verified_at : currentTime.toISOString();
                report.timestamp = report.timestamp || formattedTimestamp;

                const emailJob = enqueueVerificationEmail(db, report, currentTime);
                return {
                    report,
                    emailStatus: report.verification_email_status || (emailJob ? 'queued' : 'already_queued')
                };
            });
        } catch (error) {
            return next(error);
        }

        if (!result) {
            return res.status(404).json({ error: `Report ${targetId} not found.` });
        }
        if (result.emailStatus === 'skipped_invalid_email' && logger && typeof logger.warn === 'function') {
            logger.warn(`Verification email skipped for ${targetId}: missing or invalid submitter email.`);
        }
        return res.json({
            report: result.report,
            verification_email_status: result.emailStatus
        });
    };
}

module.exports = { createVerifyReportHandler };
