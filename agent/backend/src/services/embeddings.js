'use strict';

const { env } = require('../config/env');

const VOYAGE_URL = 'https://api.voyageai.com/v1/embeddings';

// Embeddings are isolated behind this module so the provider can be swapped
// (e.g. a self-hosted bge-m3 service) without touching retrieval/ingestion.
async function embed(inputs, { inputType = 'document', attempt = 0 } = {}) {
  if (!env.voyageApiKey) {
    throw new Error('VOYAGE_API_KEY is not set — cannot create embeddings.');
  }
  const list = Array.isArray(inputs) ? inputs : [inputs];

  let res;
  try {
    res = await fetch(VOYAGE_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.voyageApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: list,
        model: env.embeddingModel,
        input_type: inputType, // 'document' for stored chunks, 'query' for searches
      }),
    });
  } catch (err) {
    // Network error — retry with backoff.
    return retryOrThrow(err, inputs, { inputType, attempt });
  }

  if (res.status === 429 || res.status >= 500) {
    return retryOrThrow(
      new Error(`Voyage API ${res.status}`),
      inputs,
      { inputType, attempt }
    );
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Voyage API error ${res.status}: ${body}`);
  }

  const json = await res.json();
  // Preserve input order.
  return json.data
    .sort((a, b) => a.index - b.index)
    .map((d) => d.embedding);
}

async function retryOrThrow(err, inputs, { inputType, attempt }) {
  if (attempt >= 4) throw err;
  const delayMs = 2000 * 2 ** attempt; // 2s, 4s, 8s, 16s
  await new Promise((r) => setTimeout(r, delayMs));
  return embed(inputs, { inputType, attempt: attempt + 1 });
}

// Convenience for a single query string.
async function embedQuery(text) {
  const [vec] = await embed([text], { inputType: 'query' });
  return vec;
}

module.exports = { embed, embedQuery };
