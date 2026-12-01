const nodemailer = require('nodemailer');

function createSmtpTransport(env = process.env) {
    const host = env.SMTP_HOST;
    const port = Number(env.SMTP_PORT || 587);
    const from = env.SMTP_FROM;

    if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('Email delivery requires valid SMTP_HOST, SMTP_PORT, and SMTP_FROM settings.');
    }

    const transporter = nodemailer.createTransport({
        host,
        port,
        secure: String(env.SMTP_SECURE).toLowerCase() === 'true',
        auth: env.SMTP_USER
            ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD || '' }
            : undefined,
        connectionTimeout: 15000,
        greetingTimeout: 10000,
        socketTimeout: 30000
    });

    return {
        transporter,
        sendEmail: message => transporter.sendMail({ ...message, from })
    };
}

module.exports = { createSmtpTransport };
