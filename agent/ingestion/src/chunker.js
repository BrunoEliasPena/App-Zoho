'use strict';

const TARGET = parseInt(process.env.CHUNK_TARGET_TOKENS, 10) || 600;
const OVERLAP = parseInt(process.env.CHUNK_OVERLAP_TOKENS, 10) || 80;

// Rough token estimate (~4 chars/token).
const approxTokens = (text) => Math.ceil(text.length / 4);

// Split text into ~TARGET-token chunks on paragraph boundaries, with OVERLAP
// tokens of trailing context carried into the next chunk. Short text returns a
// single chunk.
function chunkText(text) {
  const clean = (text || '').trim();
  if (!clean) return [];
  if (approxTokens(clean) <= TARGET) return [clean];

  const paragraphs = clean.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let current = '';

  const flush = () => {
    if (!current.trim()) return;
    chunks.push(current.trim());
    // Seed the next chunk with the tail of the current one for continuity.
    const tailChars = OVERLAP * 4;
    current = current.length > tailChars ? current.slice(-tailChars) : current;
  };

  for (const para of paragraphs) {
    if (approxTokens(current) + approxTokens(para) > TARGET && current.trim()) {
      flush();
    }
    // A single oversized paragraph is hard-split.
    if (approxTokens(para) > TARGET) {
      if (current.trim()) flush();
      for (const piece of hardSplit(para)) chunks.push(piece);
      current = '';
      continue;
    }
    current += (current ? '\n\n' : '') + para;
  }
  if (current.trim()) chunks.push(current.trim());

  return chunks;
}

function hardSplit(text) {
  const size = TARGET * 4;
  const out = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

module.exports = { chunkText, approxTokens };
