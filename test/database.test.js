const test = require('node:test');
const assert = require('node:assert/strict');
const { createDatabase } = require('../lib/database');

function createFakePool() {
    let state = null;
    const calls = [];
    const pool = {
        async query(query, parameters = []) {
            calls.push(query.trim().split(/\s+/).slice(0, 3).join(' '));
            if (query.includes('INSERT INTO resq_app_state') && state === null) {
                state = JSON.parse(parameters[0]);
            }
            if (query.startsWith('SELECT state')) {
                return { rows: state === null ? [] : [{ state: structuredClone(state) }] };
            }
            return { rows: [] };
        },
        async connect() {
            return {
                async query(query, parameters = []) {
                    calls.push(query.trim().split(/\s+/).slice(0, 3).join(' '));
                    if (query.startsWith('SELECT state')) {
                        return { rows: [{ state: structuredClone(state) }] };
                    }
                    if (query.startsWith('UPDATE resq_app_state')) {
                        state = JSON.parse(parameters[0]);
                    }
                    return { rows: [] };
                },
                release() {
                    calls.push('RELEASE');
                }
            };
        }
    };
    return { pool, calls, getState: () => state };
}

test('Postgres adapter initializes state and persists mutations transactionally', async () => {
    const fake = createFakePool();
    const database = createDatabase({ pool: fake.pool });

    await database.mutateDb(db => {
        db.reports.push({ id: 'RPT-1' });
    });

    assert.deepEqual((await database.readDb()).reports, [{ id: 'RPT-1' }]);
    assert.deepEqual(fake.getState().reports, [{ id: 'RPT-1' }]);
    assert.ok(fake.calls.includes('BEGIN'));
    assert.ok(fake.calls.includes('COMMIT'));
    assert.ok(fake.calls.includes('RELEASE'));
});

test('Postgres adapter rolls back when a state mutation throws', async () => {
    const fake = createFakePool();
    const database = createDatabase({ pool: fake.pool });

    await assert.rejects(
        database.mutateDb(() => {
            throw new Error('mutation rejected');
        }),
        /mutation rejected/
    );

    assert.deepEqual(fake.getState().reports, []);
    assert.ok(fake.calls.includes('ROLLBACK'));
    assert.ok(!fake.calls.includes('COMMIT'));
});

test('Vercel storage fails explicitly when the database is not configured', async () => {
    const database = createDatabase({ requirePostgres: true });

    await assert.rejects(database.readDb(), /DATABASE_URL is required/);
    await assert.rejects(database.mutateDb(() => {}), /DATABASE_URL is required/);
});
