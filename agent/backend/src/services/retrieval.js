'use strict';

const { env } = require('../config/env');
const courseRepo = require('../repositories/courseRepo');
const chunkRepo = require('../repositories/chunkRepo');
const { embedQuery } = require('./embeddings');

// Rough token estimate (~4 chars/token) used only to cap transcript length.
function approxTokens(text) {
  return Math.ceil((text || '').length / 4);
}

function capText(text, tokenCap) {
  if (!text) return '';
  const charCap = tokenCap * 4;
  if (text.length <= charCap) return text;
  return `${text.slice(0, charCap)}\n…[conteúdo truncado]`;
}

// Build the hybrid context for a chat turn:
//   A. deterministic current class/module/exercises (always injected)
//   B. RAG over the rest of the course (semantic, deduped against A)
async function buildContext({ message, context = {} }) {
  const { course, module, klass } = await courseRepo.resolveContext(context);

  const exercises = klass || module
    ? await courseRepo.getExercisesForContext(klass && klass.id, module && module.id)
    : [];

  const taxonomy = course ? await courseRepo.getCourseTaxonomy(course.id) : [];

  // Chunk ids covered deterministically are excluded from the RAG results so
  // we don't pay twice for the same content.
  const excludeIds = [];

  let ragChunks = [];
  if (message && message.trim()) {
    const queryEmbedding = await embedQuery(message);
    ragChunks = await chunkRepo.search(queryEmbedding, {
      courseId: course ? course.id : undefined,
      topK: env.ragTopK,
      excludeIds,
    });
  }

  const currentClass = klass
    ? {
        moduleTitle: module ? module.title : null,
        moduleSummary: module ? module.summary : null,
        title: klass.title,
        summary: klass.summary,
        transcript: capText(klass.transcript, env.transcriptTokenCap),
      }
    : null;

  return {
    course,
    module,
    klass,
    taxonomy,
    currentClass,
    exercises,
    ragChunks,
    retrievedIds: ragChunks.map((c) => c.id),
  };
}

module.exports = { buildContext, approxTokens };
