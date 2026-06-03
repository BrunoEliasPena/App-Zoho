'use strict';

const VOYAGE_URL = 'https://api.voyageai.com/v1/embeddings';
const MODEL = process.env.EMBEDDING_MODEL || 'voyage-3';
const BATCH = parseInt(process.env.EMBED_BATCH_SIZE, 10) || 64;

// Embed an array of documents, batching requests and retrying transient errors.
async function embedDocuments(texts) {
  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    const vecs = await embedBatch(batch, 'document');
    out.push(...vecs);
    console.log(`[embed] ${Math.min(i + BATCH, texts.length)}/${texts.length}`);
  }
  return out;
}

async function embedBatch(input, inputType, attempt = 0) {
  const apiKey = process.env.VOYAGE_API_KEY;
  if (!apiKey) throw new Error('VOYAGE_API_KEY is not set — cannot create embeddings.');

  let res;
  try {
    res = await fetch(VOYAGE_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ input, model: MODEL, input_type: inputType }),
    });
  } catch (err) {
    return retry(err, input, inputType, attempt);
  }

  if (res.status === 429 || res.status >= 500) {
    return retry(new Error(`Voyage ${res.status}`), input, inputType, attempt);
  }
  if (!res.ok) {
    throw new Error(`Voyage API error ${res.status}: ${await res.text().catch(() => '')}`);
  }

  const json = await res.json();
  return json.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
}

async function retry(err, input, inputType, attempt) {
  if (attempt >= 4) throw err;
  const delay = 2000 * 2 ** attempt; // 2s, 4s, 8s, 16s
  console.warn(`[embed] ${err.message} — retrying in ${delay}ms`);
  await new Promise((r) => setTimeout(r, delay));
  return embedBatch(input, inputType, attempt + 1);
}

module.exports = { embedDocuments };
