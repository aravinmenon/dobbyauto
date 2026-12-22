const { Pool } = require('pg');
const env = require('./env');
const { demoQuery } = require('./demoStore');

let pool = null;

if (!env.demoMode) {
  pool = new Pool({
    connectionString: env.databaseUrl,
    max: 15,
    idleTimeoutMillis: 30000,
  });

  pool.on('error', (err) => {
    console.error('Unexpected PostgreSQL error:', err);
  });
}

async function query(text, params) {
  if (env.demoMode) {
    return demoQuery(text, params);
  }
  return pool.query(text, params);
}

async function withTransaction(fn) {
  if (env.demoMode) {
    return fn({ query: demoQuery });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, withTransaction };
