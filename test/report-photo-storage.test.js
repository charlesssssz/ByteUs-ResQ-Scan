const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createReportPhotoStorage } = require('../lib/report-photo-storage');

const image = {
    mimetype: 'image/jpeg',
    buffer: Buffer.from('test image')
};

test('report photo storage sends uploads to Blob when configured', async () => {
    const calls = [];
    const storage = createReportPhotoStorage({
        blobToken: 'test-token',
        isVercel: true,
        blobClient: {
            async put(...args) {
                calls.push(['put', ...args]);
                return { url: 'https://blob.example/report.jpg' };
            },
            async del(...args) {
                calls.push(['del', ...args]);
            }
        }
    });

    const url = await storage.store(image);
    await storage.remove(url);

    assert.equal(url, 'https://blob.example/report.jpg');
    assert.equal(calls[0][0], 'put');
    assert.equal(calls[1][0], 'del');
    assert.equal(calls[0][3].contentType, 'image/jpeg');
    assert.equal(calls[0][3].access, 'public');
});

test('report photo storage rejects unsupported images and missing Vercel Blob setup', async () => {
    const storage = createReportPhotoStorage({ isVercel: true, blobToken: '' });

    await assert.rejects(storage.store(image), /BLOB_READ_WRITE_TOKEN is required/);
    await assert.rejects(
        storage.store({ ...image, mimetype: 'image/gif' }),
        /Unsupported report photo type/
    );
});

test('local report photos can be stored and removed', async t => {
    const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'resq-photo-'));
    t.after(() => fs.rmSync(uploadDir, { recursive: true, force: true }));
    const storage = createReportPhotoStorage({ blobToken: '', isVercel: false, uploadDir });

    const url = await storage.store(image);
    const filename = path.basename(url);
    assert.deepEqual(fs.readFileSync(path.join(uploadDir, filename)), image.buffer);

    await storage.remove(url);
    assert.equal(fs.existsSync(path.join(uploadDir, filename)), false);
});
