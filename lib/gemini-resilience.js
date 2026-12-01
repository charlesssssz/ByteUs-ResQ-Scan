const RETRYABLE_NETWORK_CODES = new Set([
    'ECONNRESET',
    'ETIMEDOUT',
    'ECONNREFUSED',
    'EAI_AGAIN',
    'ENOTFOUND'
]);

function getErrorStatus(error) {
    const candidates = [
        error && error.status,
        error && error.statusCode,
        error && error.code,
        error && error.error && error.error.code,
        error && error.response && error.response.status
    ];

    for (const candidate of candidates) {
        const status = Number(candidate);
        if (Number.isInteger(status)) return status;
    }
    return null;
}

function isTransientGeminiError(error) {
    const status = getErrorStatus(error);
    if (status === 429 || (status >= 500 && status <= 599)) return true;

    const code = error && (error.code || (error.cause && error.cause.code));
    return typeof code === 'string' && RETRYABLE_NETWORK_CODES.has(code);
}

function createGeminiGenerator({
    ai,
    models,
    retryDelaysMs = [500],
    sleep = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
    logger = console
} = {}) {
    if (!ai || !ai.models || typeof ai.models.generateContent !== 'function') {
        throw new TypeError('Gemini generator requires a generateContent client.');
    }
    if (!Array.isArray(models) || models.length === 0 || models.some(model => !model)) {
        throw new TypeError('Gemini generator requires at least one model name.');
    }

    return async function generateContent(request) {
        let lastError;

        for (let modelIndex = 0; modelIndex < models.length; modelIndex++) {
            const model = models[modelIndex];
            const attempts = modelIndex === 0 ? retryDelaysMs.length + 1 : 1;

            if (modelIndex > 0 && logger && typeof logger.warn === 'function') {
                logger.warn(`Gemini primary model unavailable; trying fallback model ${model}.`);
            }

            for (let attempt = 1; attempt <= attempts; attempt++) {
                try {
                    return await ai.models.generateContent({ ...request, model });
                } catch (error) {
                    lastError = error;
                    if (!isTransientGeminiError(error)) throw error;
                    if (attempt < attempts) {
                        const delay = retryDelaysMs[attempt - 1];
                        if (logger && typeof logger.warn === 'function') {
                            logger.warn(`Gemini model ${model} returned a temporary error; retrying attempt ${attempt + 1}.`);
                        }
                        await sleep(delay);
                    }
                }
            }
        }

        throw lastError;
    };
}

module.exports = { createGeminiGenerator, isTransientGeminiError };
