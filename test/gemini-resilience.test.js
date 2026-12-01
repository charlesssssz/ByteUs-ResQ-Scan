const test = require('node:test');
const assert = require('node:assert/strict');
const { createGeminiGenerator, isTransientGeminiError } = require('../lib/gemini-resilience');

function createError(status, message = 'temporary provider error') {
    return Object.assign(new Error(message), { error: { code: status } });
}

test('retries a transient primary-model failure once before succeeding', async () => {
    const requestedModels = [];
    let callCount = 0;
    const generateContent = createGeminiGenerator({
        ai: {
            models: {
                async generateContent(request) {
                    requestedModels.push(request.model);
                    callCount++;
                    if (callCount === 1) throw createError(503);
                    return { text: 'ok' };
                }
            }
        },
        models: ['primary', 'fallback'],
        retryDelaysMs: [1],
        sleep: async () => {},
        logger: { warn() {} }
    });

    const result = await generateContent({ contents: [] });

    assert.deepEqual(result, { text: 'ok' });
    assert.deepEqual(requestedModels, ['primary', 'primary']);
});

test('uses fallback model after transient primary-model retries are exhausted', async () => {
    const requestedModels = [];
    const generateContent = createGeminiGenerator({
        ai: {
            models: {
                async generateContent(request) {
                    requestedModels.push(request.model);
                    if (request.model === 'primary') throw createError(503);
                    return { text: 'fallback result' };
                }
            }
        },
        models: ['primary', 'fallback'],
        retryDelaysMs: [1],
        sleep: async () => {},
        logger: { warn() {} }
    });

    const result = await generateContent({ contents: [] });

    assert.deepEqual(result, { text: 'fallback result' });
    assert.deepEqual(requestedModels, ['primary', 'primary', 'fallback']);
});

test('does not retry non-transient request errors', async () => {
    let callCount = 0;
    const generateContent = createGeminiGenerator({
        ai: {
            models: {
                async generateContent() {
                    callCount++;
                    throw createError(400, 'invalid request');
                }
            }
        },
        models: ['primary', 'fallback'],
        retryDelaysMs: [1],
        sleep: async () => {},
        logger: { warn() {} }
    });

    await assert.rejects(generateContent({ contents: [] }), /invalid request/);
    assert.equal(callCount, 1);
});

test('identifies throttling, server failures, and common transient network errors', () => {
    assert.equal(isTransientGeminiError(createError(429)), true);
    assert.equal(isTransientGeminiError(createError(503)), true);
    assert.equal(isTransientGeminiError(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })), true);
    assert.equal(isTransientGeminiError(createError(400)), false);
});
