'use strict';

const { Pool } = require('pg');
const { env } = require('../config/env');

// Singleton connection pool shared across the app.
const pool = new Pool({ connectionString: env.databaseUrl });

pool.on('error', (err) => {
  // A pooled client emitted an error while idle — log and let pg recycle it.
  console.error('[db] unexpected idle client error:', err.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

async function withTransaction(fn) {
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
