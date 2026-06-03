'use strict';

const { query } = require('../db/pool');

// pgvector accepts a vector literal of the form '[0.1,0.2,...]'.
function toVectorLiteral(embedding) {
  return `[${embedding.join(',')}]`;
}

// Cosine-similarity search over content_chunks. Optionally scoped to a course
// and/or excluding chunk ids already injected as deterministic context.
async function search(embedding, { courseId, topK = 8, excludeIds = [] } = {}) {
  const params = [toVectorLiteral(embedding)];
  const where = [];

  if (courseId) {
    params.push(courseId);
    where.push(`course_id = $${params.length}`);
  }
  if (excludeIds.length) {
    params.push(excludeIds);
    where.push(`id <> ALL($${params.length}::bigint[])`);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  params.push(topK);

  const { rows } = await query(
    `SELECT id, course_id, module_id, class_id, exercise_id,
            source_type, source_ref, content,
            1 - (embedding <=> $1::vector) AS similarity
       FROM content_chunks
       ${whereSql}
       ORDER BY embedding <=> $1::vector
       LIMIT $${params.length}`,
    params
  );
  return rows;
}

// Insert a batch of chunks. Each item: { courseId, moduleId, classId,
// exerciseId, sourceType, sourceRef, chunkIndex, content, tokenCount,
// metadata, embedding }.
async function insertMany(client, chunks) {
  for (const c of chunks) {
    await client.query(
      `INSERT INTO content_chunks
        (course_id, module_id, class_id, exercise_id, source_type, source_ref,
         chunk_index, content, token_count, metadata, embedding)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::vector)`,
      [
        c.courseId,
        c.moduleId || null,
        c.classId || null,
        c.exerciseId || null,
        c.sourceType,
        c.sourceRef || null,
        c.chunkIndex,
        c.content,
        c.tokenCount || null,
        c.metadata ? JSON.stringify(c.metadata) : '{}',
        toVectorLiteral(c.embedding),
      ]
    );
  }
}

async function deleteByCourse(client, courseId) {
  await client.query('DELETE FROM content_chunks WHERE course_id = $1', [courseId]);
}

async function countByCourse(courseId) {
  const { rows } = await query(
    `SELECT source_type, count(*)::int AS n
       FROM content_chunks WHERE course_id = $1
       GROUP BY source_type ORDER BY source_type`,
    [courseId]
  );
  return rows;
}

module.exports = { search, insertMany, deleteByCourse, countByCourse, toVectorLiteral };
