const test = require('node:test');
const assert = require('node:assert/strict');
const {
    createAdminToken,
    passwordMatches,
    verifyAdminToken
} = require('../lib/admin-auth');
const { app } = require('../server');

const secret = 'a-test-secret-with-at-least-thirty-two-bytes';

test('admin session token is signed and expires after its configured lifetime', () => {
    const now = Date.UTC(2026, 0, 1);
    const token = createAdminToken(secret, now);

    assert.equal(verifyAdminToken(token, secret, now), true);
    assert.equal(verifyAdminToken(token, secret, now + 60 * 60 * 1000), false);
    assert.equal(verifyAdminToken(token, 'another-test-secret-that-is-long-enough', now), false);
    assert.equal(verifyAdminToken(`${token}x`, secret, now), false);
});

test('admin password comparison requires a strong configured password', () => {
    assert.equal(passwordMatches('a sufficiently long password', 'a sufficiently long password'), true);
    assert.equal(passwordMatches('a sufficiently long password', 'incorrect password'), false);
    assert.equal(passwordMatches('short', 'short'), false);
});

test('verification endpoint rejects requests without an admin session', async t => {
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));

    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/reports/%23RPT-0842/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ severity: 'sev' })
    });

    assert.equal(response.status, 401);
});
