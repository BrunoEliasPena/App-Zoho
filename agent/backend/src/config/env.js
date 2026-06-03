'use strict';

const path = require('path');
const dotenv = require('dotenv');

// Load the backend .env regardless of the process working directory.
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

function int(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

const env = {
  nodeEnv: optional('NODE_ENV', 'development'),
  port: int('PORT', 4000),
  allowedOrigins: optional('ALLOWED_ORIGINS', '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),

  databaseUrl: optional('DATABASE_URL', 'postgres://postgres:postgres@localhost:5432/zenatta_agent'),

  anthropicApiKey: optional('ANTHROPIC_API_KEY', ''),
  chatModel: optional('CHAT_MODEL', 'claude-sonnet-4-6'),
  chatMaxTokens: int('CHAT_MAX_TOKENS', 1024),

  voyageApiKey: optional('VOYAGE_API_KEY', ''),
  embeddingModel: optional('EMBEDDING_MODEL', 'voyage-3'),
  embeddingDimensions: int('EMBEDDING_DIMENSIONS', 1024),

  ragTopK: int('RAG_TOP_K', 8),
  transcriptTokenCap: int('TRANSCRIPT_TOKEN_CAP', 3000),

  userTokenSecret: optional('USER_TOKEN_SECRET', ''),
  requireAuth: optional('REQUIRE_AUTH', 'false') === 'true',
};

module.exports = { env, required, optional, int };
