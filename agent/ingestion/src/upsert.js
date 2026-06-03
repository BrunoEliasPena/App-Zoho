'use strict';

// Idempotent taxonomy upserts keyed by slug, plus chunk insertion. All
// functions take a pg client so the caller controls transactions.

async function upsertCourse(client, course) {
  const { rows } = await client.query(
    `INSERT INTO courses (slug, title, description, language)
       VALUES ($1, $2, $3, COALESCE($4, 'pt-BR'))
     ON CONFLICT (slug) DO UPDATE
       SET title = EXCLUDED.title,
           description = EXCLUDED.description,
           language = EXCLUDED.language
     RETURNING id`,
    [course.slug, course.title, course.description || null, course.language || null]
  );
  return rows[0].id;
}

async function upsertModule(client, courseId, m) {
  const { rows } = await client.query(
    `INSERT INTO modules (course_id, slug, title, position, summary)
       VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (course_id, slug) DO UPDATE
       SET title = EXCLUDED.title, position = EXCLUDED.position, summary = EXCLUDED.summary
     RETURNING id`,
    [courseId, m.slug, m.title, m.position || null, m.summary || null]
  );
  return rows[0].id;
}

async function upsertClass(client, moduleId, c) {
  const { rows } = await client.query(
    `INSERT INTO classes (module_id, slug, title, position, video_ref, transcript, summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (module_id, slug) DO UPDATE
       SET title = EXCLUDED.title, position = EXCLUDED.position,
           video_ref = EXCLUDED.video_ref, transcript = EXCLUDED.transcript,
           summary = EXCLUDED.summary
     RETURNING id`,
    [moduleId, c.slug, c.title, c.position || null, c.videoRef || null, c.transcript || null, c.summary || null]
  );
  return rows[0].id;
}

// Exercises have no natural unique key in the schema, so a reset run clears the
// course's exercises first (see ingest.js) to keep re-runs idempotent.
async function insertExercise(client, { classId, moduleId, e }) {
  const { rows } = await client.query(
    `INSERT INTO exercises (class_id, module_id, slug, title, prompt, solution, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [classId || null, moduleId || null, e.slug || null, e.title, e.prompt, e.solution || null, e.position || null]
  );
  return rows[0].id;
}

async function deleteCourseChildren(client, courseId) {
  // content_chunks and modules cascade; clear exercises explicitly since they
  // hang off classes/modules and have no slug uniqueness.
  await client.query('DELETE FROM content_chunks WHERE course_id = $1', [courseId]);
  await client.query(
    `DELETE FROM exercises WHERE module_id IN (SELECT id FROM modules WHERE course_id = $1)`,
    [courseId]
  );
}

async function deleteCourseChunks(client, courseId) {
  await client.query('DELETE FROM content_chunks WHERE course_id = $1', [courseId]);
}

async function insertChunk(client, c) {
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
      `[${c.embedding.join(',')}]`,
    ]
  );
}

module.exports = {
  upsertCourse,
  upsertModule,
  upsertClass,
  insertExercise,
  deleteCourseChildren,
  deleteCourseChunks,
  insertChunk,
};
