'use strict';

// Seeds the course TAXONOMY (course/modules/classes/exercises) from
// data/seed/course.json WITHOUT embeddings. This lets you exercise the chat
// API's deterministic current-class injection without a Voyage API key.
// For full RAG, run the ingestion pipeline instead (agent/ingestion).

const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');

const SEED_FILE = path.resolve(__dirname, '../../../../data/seed/course.json');

async function run() {
  if (!fs.existsSync(SEED_FILE)) {
    throw new Error(`Seed file not found: ${SEED_FILE}`);
  }
  const bundle = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: courseRows } = await client.query(
      `INSERT INTO courses (slug, title, description, language)
         VALUES ($1,$2,$3,COALESCE($4,'pt-BR'))
       ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title,
         description = EXCLUDED.description, language = EXCLUDED.language
       RETURNING id`,
      [bundle.course.slug, bundle.course.title, bundle.course.description || null, bundle.course.language || null]
    );
    const courseId = courseRows[0].id;

    // Rebuild exercises for idempotency.
    await client.query(
      `DELETE FROM exercises WHERE module_id IN (SELECT id FROM modules WHERE course_id = $1)`,
      [courseId]
    );

    for (const m of bundle.modules || []) {
      const { rows: mRows } = await client.query(
        `INSERT INTO modules (course_id, slug, title, position, summary)
           VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (course_id, slug) DO UPDATE SET title = EXCLUDED.title,
           position = EXCLUDED.position, summary = EXCLUDED.summary
         RETURNING id`,
        [courseId, m.slug, m.title, m.position || null, m.summary || null]
      );
      const moduleId = mRows[0].id;

      for (const c of m.classes || []) {
        const { rows: cRows } = await client.query(
          `INSERT INTO classes (module_id, slug, title, position, video_ref, transcript, summary)
             VALUES ($1,$2,$3,$4,$5,$6,$7)
           ON CONFLICT (module_id, slug) DO UPDATE SET title = EXCLUDED.title,
             position = EXCLUDED.position, video_ref = EXCLUDED.video_ref,
             transcript = EXCLUDED.transcript, summary = EXCLUDED.summary
           RETURNING id`,
          [moduleId, c.slug, c.title, c.position || null, c.video_ref || null, c.transcript || null, c.summary || null]
        );
        const classId = cRows[0].id;

        for (const e of c.exercises || []) {
          await client.query(
            `INSERT INTO exercises (class_id, module_id, slug, title, prompt, solution, position)
               VALUES ($1,$2,$3,$4,$5,$6,$7)`,
            [classId, moduleId, e.slug || null, e.title, e.prompt, e.solution || null, e.position || null]
          );
        }
      }

      for (const e of m.exercises || []) {
        await client.query(
          `INSERT INTO exercises (module_id, slug, title, prompt, solution, position)
             VALUES ($1,$2,$3,$4,$5,$6)`,
          [moduleId, e.slug || null, e.title, e.prompt, e.solution || null, e.position || null]
        );
      }
    }

    await client.query('COMMIT');
    console.log(`[seed] taxonomy seeded for course "${bundle.course.slug}" (no embeddings).`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

run()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[seed] FAILED:', err.message);
    pool.end().finally(() => process.exit(1));
  });
