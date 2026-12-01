const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'resq-db.json');
const DB_LOCK_PATH = `${DB_PATH}.lock`;

function createSeedData() {
    return {
        reports: [],
        sos_alerts: [],
        email_jobs: []
    };
}

function normalizeState(value) {
    const state = value && typeof value === 'object' && !Array.isArray(value)
        ? value
        : createSeedData();
    if (!Array.isArray(state.reports)) state.reports = [];
    if (!Array.isArray(state.sos_alerts)) state.sos_alerts = [];
    if (!Array.isArray(state.email_jobs)) state.email_jobs = [];
    return state;
}

function writeLocalDb(db, dbPath = DB_PATH) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const temporaryPath = `${dbPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    try {
        fs.writeFileSync(temporaryPath, JSON.stringify(db, null, 2), 'utf8');
        fs.renameSync(temporaryPath, dbPath);
    } catch (error) {
        if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
        throw error;
    }
}

function readLocalDb(dbPath = DB_PATH) {
    if (!fs.existsSync(dbPath)) {
        const seed = createSeedData();
        writeLocalDb(seed, dbPath);
        return seed;
    }
    const raw = fs.readFileSync(dbPath, 'utf8');
    if (!raw.trim()) {
        const seed = createSeedData();
        writeLocalDb(seed, dbPath);
        return seed;
    }
    return normalizeState(JSON.parse(raw));
}

function isProcessRunning(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error.code === 'EPERM';
    }
}

function acquireLocalDbLock(lockPath = DB_LOCK_PATH) {
    const deadline = Date.now() + 5000;
    const waitCell = new Int32Array(new SharedArrayBuffer(4));

    while (Date.now() < deadline) {
        try {
            const lockFd = fs.openSync(lockPath, 'wx');
            try {
                fs.writeFileSync(lockFd, String(process.pid), 'utf8');
                return lockFd;
            } catch (error) {
                fs.closeSync(lockFd);
                fs.unlinkSync(lockPath);
                throw error;
            }
        } catch (error) {
            if (error.code !== 'EEXIST') throw error;
            try {
                const lockStat = fs.statSync(lockPath);
                const ownerPid = Number(fs.readFileSync(lockPath, 'utf8'));
                if (Date.now() - lockStat.mtimeMs > 60000 && !isProcessRunning(ownerPid)) {
                    fs.unlinkSync(lockPath);
                    continue;
                }
            } catch (lockError) {
                if (lockError.code === 'ENOENT') continue;
                throw lockError;
            }
            Atomics.wait(waitCell, 0, 0, 10);
        }
    }
    throw new Error('Timed out waiting for the local report database lock.');
}

function createDatabase({
    pool = null,
    localDbPath = DB_PATH,
    requirePostgres = Boolean(process.env.VERCEL)
} = {}) {
    const lockPath = `${localDbPath}.lock`;
    let schemaPromise = null;

    async function ensurePostgresSchema() {
        if (!pool) return;
        if (!schemaPromise) {
            schemaPromise = (async () => {
                await pool.query(`
                    CREATE TABLE IF NOT EXISTS resq_app_state (
                        id SMALLINT PRIMARY KEY CHECK (id = 1),
                        state JSONB NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    )
                `);
                await pool.query(
                    `INSERT INTO resq_app_state (id, state)
                     VALUES (1, $1::jsonb)
                     ON CONFLICT (id) DO NOTHING`,
                    [JSON.stringify(createSeedData())]
                );
            })().catch(error => {
                schemaPromise = null;
                throw error;
            });
        }
        await schemaPromise;
    }

    function assertStorageConfigured() {
        if (!pool && requirePostgres) {
            throw new Error('DATABASE_URL is required when running on Vercel.');
        }
    }

    async function readDb() {
        assertStorageConfigured();
        if (!pool) return readLocalDb(localDbPath);
        await ensurePostgresSchema();
        const result = await pool.query('SELECT state FROM resq_app_state WHERE id = 1');
        if (!result.rows[0]) throw new Error('The ResQScan database state row is missing.');
        return normalizeState(result.rows[0].state);
    }

    async function mutateDb(mutator) {
        if (typeof mutator !== 'function') throw new TypeError('Database mutation requires a function.');
        assertStorageConfigured();

        if (!pool) {
            const lockFd = acquireLocalDbLock(lockPath);
            try {
                const db = readLocalDb(localDbPath);
                const result = mutator(db);
                if (result && typeof result.then === 'function') {
                    throw new TypeError('Database mutators must be synchronous.');
                }
                writeLocalDb(db, localDbPath);
                return result;
            } finally {
                fs.closeSync(lockFd);
                try {
                    fs.unlinkSync(lockPath);
                } catch (error) {
                    if (error.code !== 'ENOENT') throw error;
                }
            }
        }

        await ensurePostgresSchema();
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const result = await client.query(
                'SELECT state FROM resq_app_state WHERE id = 1 FOR UPDATE'
            );
            if (!result.rows[0]) throw new Error('The ResQScan database state row is missing.');
            const db = normalizeState(result.rows[0].state);
            const mutationResult = mutator(db);
            if (mutationResult && typeof mutationResult.then === 'function') {
                throw new TypeError('Database mutators must be synchronous.');
            }
            await client.query(
                'UPDATE resq_app_state SET state = $1::jsonb, updated_at = NOW() WHERE id = 1',
                [JSON.stringify(db)]
            );
            await client.query('COMMIT');
            return mutationResult;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    return { readDb, mutateDb, ensurePostgresSchema };
}

const pool = process.env.DATABASE_URL
    ? new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 1,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 5000
    })
    : null;

const database = createDatabase({ pool });

module.exports = {
    ...database,
    createDatabase,
    createSeedData
};
