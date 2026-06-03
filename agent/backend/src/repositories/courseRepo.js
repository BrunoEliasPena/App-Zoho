'use strict';

const { query } = require('../db/pool');

async function getCourseBySlug(slug) {
  const { rows } = await query('SELECT * FROM courses WHERE slug = $1', [slug]);
  return rows[0] || null;
}

async function getModule(courseId, moduleSlug) {
  const { rows } = await query(
    'SELECT * FROM modules WHERE course_id = $1 AND slug = $2',
    [courseId, moduleSlug]
  );
  return rows[0] || null;
}

async function getClass(moduleId, classSlug) {
  const { rows } = await query(
    'SELECT * FROM classes WHERE module_id = $1 AND slug = $2',
    [moduleId, classSlug]
  );
  return rows[0] || null;
}

// Exercises attached directly to a class OR to its parent module.
async function getExercisesForContext(classId, moduleId) {
  const { rows } = await query(
    `SELECT * FROM exercises
       WHERE ($1::bigint IS NOT NULL AND class_id = $1)
          OR ($2::bigint IS NOT NULL AND module_id = $2)
       ORDER BY position NULLS LAST, id`,
    [classId || null, moduleId || null]
  );
  return rows;
}

// Compact taxonomy (modules + their classes) for the cached system prompt.
async function getCourseTaxonomy(courseId) {
  const { rows } = await query(
    `SELECT m.slug   AS module_slug,
            m.title  AS module_title,
            m.position AS module_position,
            c.slug   AS class_slug,
            c.title  AS class_title,
            c.position AS class_position
       FROM modules m
       LEFT JOIN classes c ON c.module_id = m.id
      WHERE m.course_id = $1
      ORDER BY m.position NULLS LAST, m.id, c.position NULLS LAST, c.id`,
    [courseId]
  );

  const modules = new Map();
  for (const r of rows) {
    if (!modules.has(r.module_slug)) {
      modules.set(r.module_slug, {
        slug: r.module_slug,
        title: r.module_title,
        classes: [],
      });
    }
    if (r.class_slug) {
      modules.get(r.module_slug).classes.push({ slug: r.class_slug, title: r.class_title });
    }
  }
  return Array.from(modules.values());
}

// Resolve the student's current location into concrete rows. Any level may be
// missing (e.g. only a course slug); callers handle nulls gracefully.
async function resolveContext({ courseSlug, moduleSlug, classSlug }) {
  const course = courseSlug ? await getCourseBySlug(courseSlug) : null;
  const module = course && moduleSlug ? await getModule(course.id, moduleSlug) : null;
  const klass = module && classSlug ? await getClass(module.id, classSlug) : null;
  return { course, module, klass };
}

module.exports = {
  getCourseBySlug,
  getModule,
  getClass,
  getExercisesForContext,
  getCourseTaxonomy,
  resolveContext,
};
