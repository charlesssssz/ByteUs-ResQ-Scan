const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');

test('SOS requires a Batangas municipality and rejects partial map coordinates', async t => {
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));

    const baseUrl = `http://127.0.0.1:${server.address().port}/api/sos`;
    const missingLocation = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ barangay: 'San Juan' })
    });
    assert.equal(missingLocation.status, 400);
    assert.match((await missingLocation.json()).error, /city \/ municipality and barangay/);

    const partialCoordinates = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ municipality: 'Alitagtag', barangay: 'San Juan', lat: 13.85 })
    });
    assert.equal(partialCoordinates.status, 400);
    assert.match((await partialCoordinates.json()).error, /both latitude and longitude/);
});
