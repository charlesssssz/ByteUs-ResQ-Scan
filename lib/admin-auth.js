const crypto = require('crypto');

const SESSION_TTL_SECONDS = 60 * 60;

function base64UrlEncode(value) {
    return Buffer.from(value)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

function safeEqual(left, right) {
    const leftBuffer = Buffer.from(String(left || ''), 'utf8');
    const rightBuffer = Buffer.from(String(right || ''), 'utf8');
    return leftBuffer.length === rightBuffer.length
        && crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function passwordMatches(configuredPassword, submittedPassword) {
    if (typeof configuredPassword !== 'string' || configuredPassword.length < 12) return false;
    if (typeof submittedPassword !== 'string') return false;
    return safeEqual(configuredPassword, submittedPassword);
}

function createAdminToken(secret, now = Date.now()) {
    if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
        throw new Error('ADMIN_SESSION_SECRET must contain at least 32 bytes.');
    }

    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64UrlEncode(JSON.stringify({
        sub: 'admin',
        role: 'admin',
        iat: Math.floor(now / 1000),
        exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS
    }));
    const signingInput = `${header}.${payload}`;
    const signature = crypto.createHmac('sha256', secret).update(signingInput).digest();
    return `${signingInput}.${base64UrlEncode(signature)}`;
}

function verifyAdminToken(token, secret, now = Date.now()) {
    if (typeof token !== 'string' || typeof secret !== 'string' || secret.length < 32) return false;
    const parts = token.split('.');
    if (parts.length !== 3) return false;

    const signingInput = `${parts[0]}.${parts[1]}`;
    const expected = crypto.createHmac('sha256', secret).update(signingInput).digest();
    const actualText = parts[2].replace(/-/g, '+').replace(/_/g, '/');
    const actualBuffer = Buffer.from(actualText, 'base64');
    if (actualBuffer.length !== expected.length || !crypto.timingSafeEqual(actualBuffer, expected)) return false;

    try {
        const header = JSON.parse(Buffer.from(parts[0].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
        const payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
        return header.alg === 'HS256'
            && payload.role === 'admin'
            && payload.sub === 'admin'
            && Number.isFinite(payload.exp)
            && payload.exp > Math.floor(now / 1000);
    } catch {
        return false;
    }
}

module.exports = {
    createAdminToken,
    passwordMatches,
    verifyAdminToken
};
