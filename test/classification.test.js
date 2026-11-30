const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GEMINI_API_KEY = '';
const { app, normalizeGeminiClassification } = require('../server');

test('keeps a suggested damage category when the model flags uncertainty', () => {
    const result = normalizeGeminiClassification({
        category: 'ROOF OFF',
        severity: 'mod',
        confidence: 82,
        summary: 'Several roof sheets appear detached.',
        is_valid_disaster_image: false
    });

    assert.equal(result.category, 'ROOF OFF');
    assert.equal(result.severity, 'mod');
    assert.equal(result.confidence, 39);
    assert.equal(result.is_valid_disaster_image, false);
    assert.equal(result.summary, 'Several roof sheets appear detached.');
});

test('uses unclassified only when the model provides no recognized damage category', () => {
    const result = normalizeGeminiClassification({
        category: 'UNCLASSIFIED',
        severity: 'sev',
        confidence: 95,
        summary: 'Visible floodwater covers a road.',
        is_valid_disaster_image: false
    });

    assert.equal(result.category, 'UNCLASSIFIED');
    assert.equal(result.severity, 'min');
    assert.equal(result.confidence, 39);
    assert.equal(result.is_valid_disaster_image, false);
    assert.equal(result.summary, 'No listed disaster damage could be identified; please review the image and choose a category manually.');
});

test('photo classification reports unavailable when Gemini is not configured', async t => {
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));

    const form = new FormData();
    form.append('photo', new Blob(['test image'], { type: 'image/jpeg' }), 'damage.jpg');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/classify-photo`, {
        method: 'POST',
        body: form
    });

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
        error: 'AI classification is unavailable. Please choose the damage category manually.'
    });
});
