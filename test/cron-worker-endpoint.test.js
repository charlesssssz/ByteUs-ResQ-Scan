const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');

async function requestCronEndpoint(t, authorization) {
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));

    const headers = authorization ? { Authorization: authorization } : {};
    return fetch(`http://127.0.0.1:${server.address().port}/api/cron/email-worker`, { headers });
}

test('email worker endpoint requires the configured bearer secret', async t => {
    const originalSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'test-secret';
    t.after(() => {
        if (originalSecret === undefined) delete process.env.CRON_SECRET;
        else process.env.CRON_SECRET = originalSecret;
    });

    const response = await requestCronEndpoint(t, 'Bearer incorrect-secret');

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'Unauthorized.' });
});
