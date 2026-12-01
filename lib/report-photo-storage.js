const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const IMAGE_EXTENSIONS = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
};

function createReportPhotoStorage({
    blobClient,
    blobToken = process.env.BLOB_READ_WRITE_TOKEN,
    isVercel = Boolean(process.env.VERCEL),
    uploadDir = path.join(__dirname, '..', 'uploads')
} = {}) {
    async function store(file) {
        const extension = IMAGE_EXTENSIONS[file.mimetype];
        if (!extension) throw new TypeError('Unsupported report photo type.');
        const filename = `resq-${crypto.randomUUID()}${extension}`;

        if (blobToken) {
            if (!blobClient || typeof blobClient.put !== 'function') {
                throw new Error('Vercel Blob client is not available.');
            }
            const blob = await blobClient.put(`reports/${filename}`, file.buffer, {
                access: 'public',
                addRandomSuffix: false,
                contentType: file.mimetype
            });
            return blob.url;
        }

        if (isVercel) {
            throw new Error('BLOB_READ_WRITE_TOKEN is required to store report photos on Vercel.');
        }

        fs.mkdirSync(uploadDir, { recursive: true });
        await fs.promises.writeFile(path.join(uploadDir, filename), file.buffer, { flag: 'wx' });
        return `/uploads/${filename}`;
    }

    async function remove(photoUrl) {
        if (photoUrl.startsWith('https://') && blobToken) {
            if (!blobClient || typeof blobClient.del !== 'function') {
                throw new Error('Vercel Blob client is not available for photo cleanup.');
            }
            await blobClient.del(photoUrl);
            return;
        }
        if (photoUrl.startsWith('/uploads/')) {
            const filename = path.basename(photoUrl);
            try {
                await fs.promises.unlink(path.join(uploadDir, filename));
            } catch (error) {
                if (error.code !== 'ENOENT') throw error;
            }
        }
    }

    return { store, remove };
}

module.exports = { createReportPhotoStorage };
