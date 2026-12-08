const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL || '';

const shouldUseSsl =
  process.env.NODE_ENV === 'production' ||
  process.env.PGSSLMODE === 'require' ||
  /sslmode=require|neon\.tech|amazonaws\.com/i.test(connectionString);

const pool = new Pool({
  connectionString: connectionString || undefined,
  ssl: shouldUseSsl ? { rejectUnauthorized: false } : false,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

// Prevent Neon serverless compute auto-suspend disconnects from crashing the process
pool.on('error', (err) => {
  console.error('[DB] Unexpected idle client error:', err.message);
});

/**
 * Execute a parameterized SQL query against the pool.
 */
async function query(text, params) {
  return pool.query(text, params);
}

/**
 * Borrow a dedicated client from the pool for transactions.
 */
async function getClient() {
  return pool.connect();
}

module.exports = {
  pool,
  query,
  getClient,
};
