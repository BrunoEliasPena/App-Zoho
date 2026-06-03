'use strict';

const express = require('express');
const { query } = require('../db/pool');

const router = express.Router();

router.get('/', async (req, res) => {
  const status = { status: 'ok', db: false, pgvector: false };
  try {
    await query('SELECT 1');
    status.db = true;
    const { rows } = await query(
      "SELECT 1 FROM pg_extension WHERE extname = 'vector'"
    );
    status.pgvector = rows.length > 0;
  } catch (err) {
    status.status = 'degraded';
    status.error = err.message;
    return res.status(503).json(status);
  }
  return res.json(status);
});

module.exports = router;
