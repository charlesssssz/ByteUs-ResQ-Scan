const test = require('node:test');
const assert = require('node:assert/strict');
const {
    createEmailWorker,
    createVerificationEmail,
    enqueueVerificationEmail
} = require('../lib/verification-email');

function createStore(status = 'verified') {
    const report = {
        id: '#RPT-1234',
        reportId: '#RPT-1234',
        status_code: status,
        user_name: 'Taylor Citizen',
        email: 'taylor@example.com',
        title: 'Road damage',
        created_at: '2026-01-02T03:04:00.000Z',
        verified_at: '2026-01-03T03:04:00.000Z'
    };
    const db = { reports: [report], email_jobs: [] };
    return {
        db,
        mutateDb(mutator) {
            return mutator(db);
        }
    };
}

test('only verified reports are queued', () => {
    for (const status of ['pending', 'rejected', 'under_review']) {
        const store = createStore(status);
        assert.equal(enqueueVerificationEmail(store.db, store.db.reports[0]), null);
        assert.equal(store.db.email_jobs.length, 0);
    }

    const store = createStore('verified');
    assert.ok(enqueueVerificationEmail(store.db, store.db.reports[0]));
    assert.equal(store.db.email_jobs.length, 1);
});

test('invalid recipient addresses are not queued', () => {
    const store = createStore();
    store.db.reports[0].email = 'name<attacker>@example.com';

    assert.equal(enqueueVerificationEmail(store.db, store.db.reports[0]), null);
    assert.equal(store.db.email_jobs.length, 0);
    assert.equal(store.db.reports[0].verification_email_status, 'skipped_invalid_email');
});

test('re-verification queues and sends only one email', async () => {
    const store = createStore();
    const report = store.db.reports[0];
    enqueueVerificationEmail(store.db, report);
    enqueueVerificationEmail(store.db, report);
    let sendCount = 0;
    const worker = createEmailWorker({
        mutateDb: store.mutateDb,
        sendEmail: async message => {
            sendCount++;
            assert.equal(message.subject, 'Your report has been verified');
            assert.match(message.text, /Taylor Citizen/);
            assert.match(message.html, /Taylor Citizen/);
        },
        logger: { info() {}, error() {} }
    });

    assert.equal(store.db.email_jobs.length, 1);
    assert.equal(await worker.processNext(), 'sent');
    assert.equal(await worker.processNext(), 'idle');
    assert.equal(sendCount, 1);
    assert.ok(report.verification_email_sent_at);
    assert.equal(enqueueVerificationEmail(store.db, report), null);
});

test('concurrent workers cannot claim the same email job', async () => {
    const store = createStore();
    enqueueVerificationEmail(store.db, store.db.reports[0]);
    let sendCount = 0;
    let releaseSend;
    const sendBarrier = new Promise(resolve => { releaseSend = resolve; });
    const createWorker = () => createEmailWorker({
        mutateDb: store.mutateDb,
        sendEmail: async () => {
            sendCount++;
            await sendBarrier;
        },
        logger: { info() {}, error() {} }
    });
    const firstWorker = createWorker();
    const secondWorker = createWorker();

    const firstAttempt = firstWorker.processNext();
    assert.equal(await secondWorker.processNext(), 'idle');
    releaseSend();
    assert.equal(await firstAttempt, 'sent');
    assert.equal(sendCount, 1);
});

test('failed delivery retries three times without marking the report sent', async () => {
    const store = createStore();
    const report = store.db.reports[0];
    let currentTime = new Date('2026-01-04T00:00:00.000Z');
    enqueueVerificationEmail(store.db, report, currentTime);
    let sendCount = 0;
    const worker = createEmailWorker({
        mutateDb: store.mutateDb,
        sendEmail: async () => {
            sendCount++;
            throw new Error('SMTP unavailable');
        },
        logger: { info() {}, error() {} },
        now: () => currentTime,
        backoffMs: [1000, 2000]
    });

    assert.equal(await worker.processNext(), 'retrying');
    assert.equal(report.verification_email_sent_at, undefined);
    currentTime = new Date(currentTime.getTime() + 1000);
    assert.equal(await worker.processNext(), 'retrying');
    currentTime = new Date(currentTime.getTime() + 2000);
    assert.equal(await worker.processNext(), 'failed');

    assert.equal(sendCount, 3);
    assert.equal(report.verification_email_sent_at, undefined);
    assert.equal(report.verification_email_status, 'failed');
    assert.equal(store.db.email_jobs[0].status, 'failed');
});

test('email template escapes user-provided HTML and includes report dates', () => {
    const email = createVerificationEmail({
        id: '#RPT-0001',
        email: 'user@example.com',
        user_name: '<img src=x>',
        title: '<script>alert(1)</script>',
        created_at: '2026-01-02T03:04:00.000Z'
    }, '2026-01-03T03:04:00.000Z');

    assert.match(email.html, /&lt;img src=x&gt;/);
    assert.doesNotMatch(email.html, /<script>alert/);
    assert.match(email.text, /Date submitted:/);
    assert.match(email.text, /Date verified:/);
    assert.match(email.text, /Jan 2, 2026, 11:04 AM PHT/);
    assert.match(email.text, /Jan 3, 2026, 11:04 AM PHT/);
});
