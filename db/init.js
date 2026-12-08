const fs = require('fs');
const path = require('path');
const { pool } = require('../config/db');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Connect with retry to accommodate Neon Serverless compute wakeups/cold-starts,
 * then run idempotent schema creation and seed SQL.
 */
async function initDatabase(retries = 3, delayMs = 2000) {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const seedPath = path.join(__dirname, 'seed.sql');

  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const seedSql = fs.readFileSync(seedPath, 'utf8');

  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const client = await pool.connect();
      try {
        await client.query(schemaSql);
        await client.query(seedSql);
        console.log('[DB] Schema verified and seed data initialized.');
        return;
      } finally {
        client.release();
      }
    } catch (err) {
      lastError = err;
      console.warn(
        `[DB] Initialization attempt ${attempt}/${retries} failed: ${err.message}`
      );
      if (attempt < retries) {
        await sleep(delayMs);
      }
    }
  }

  throw lastError;
}

if (require.main === module) {
  require('dotenv').config();
  initDatabase()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[DB] Fatal initialization error:', err);
      await pool.end().catch(() => {});
      process.exit(1);
    });
}

module.exports = {
  initDatabase,
};
