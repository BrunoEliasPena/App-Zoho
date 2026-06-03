'use strict';

const fs = require('fs');
const path = require('path');
const { pool } = require('./db');
const { chunkText, approxTokens } = require('./chunker');
const { embedDocuments } = require('./embedder');
const { loadManifest } = require('./loaders/jsonLoader');
const { loadMarkdown } = require('./loaders/markdownLoader');
const { loadPdf } = require('./loaders/pdfLoader');
const { loadCsv } = require('./loaders/csvLoader');
const upsert = require('./upsert');

function parseArgs(argv) {
  const args = { reset: false };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--reset') args.reset = true;
    else if (a === '--dir') args.dir = argv[++i];
    else if (a === '--course') args.course = argv[++i];
  }
  return args;
}

// Recursively list files under a directory.
function walk(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

// Assemble a normalized bundle by scanning a directory (when no course.json).
async function scanDirectory(dir, courseSlug) {
  if (!courseSlug) {
    throw new Error('No course.json found — pass --course <slug> to scan a directory.');
  }
  const bundle = {
    course: { slug: courseSlug, title: courseSlug },
    modules: [],
    docs: [],
  };
  const moduleMap = new Map();
  const ensureModule = (slug, title, position, summary) => {
    if (!moduleMap.has(slug)) {
      const m = { slug, title: title || slug, position, summary: summary || null, classes: [], exercises: [] };
      moduleMap.set(slug, m);
      bundle.modules.push(m);
    }
    return moduleMap.get(slug);
  };

  for (const file of walk(dir)) {
    const ext = path.extname(file).toLowerCase();
    if (ext === '.md' || ext === '.markdown') {
      const rec = loadMarkdown(file);
      if (rec.kind === 'class' && rec.moduleSlug && rec.class.slug) {
        ensureModule(rec.moduleSlug, rec.moduleTitle, rec.modulePosition, rec.moduleSummary).classes.push(rec.class);
      } else if (rec.kind === 'doc') {
        bundle.docs.push(rec);
      }
    } else if (ext === '.pdf') {
      bundle.docs.push(await loadPdf(file));
    } else if (ext === '.csv') {
      const sourceType = /(^|\/)zobot(\/|$)/i.test(file) ? 'zobot' : 'other';
      bundle.docs.push(...loadCsv(file, { sourceType }));
    } else if (ext === '.txt') {
      const content = fs.readFileSync(file, 'utf8').trim();
      bundle.docs.push({
        kind: 'doc',
        sourceType: /(^|\/)zobot(\/|$)/i.test(file) ? 'zobot' : 'other',
        title: path.basename(file, ext),
        content,
        moduleSlug: null,
        classSlug: null,
      });
    }
  }
  return bundle;
}

async function loadBundle(dir, courseSlug) {
  const manifest = path.join(dir, 'course.json');
  if (fs.existsSync(manifest)) {
    const bundle = loadManifest(manifest);
    if (courseSlug) bundle.course.slug = courseSlug;
    return bundle;
  }
  return scanDirectory(dir, courseSlug);
}

async function run() {
  const args = parseArgs(process.argv);
  if (!args.dir) throw new Error('Usage: node src/ingest.js --dir <path> [--course <slug>] [--reset]');

  const bundle = await loadBundle(path.resolve(args.dir), args.course);
  if (!bundle.course || !bundle.course.slug) throw new Error('Bundle is missing a course slug.');
  console.log(`[ingest] course="${bundle.course.slug}" modules=${bundle.modules.length} docs=${bundle.docs.length}`);

  // ---- Phase 1: taxonomy (transactional) -----------------------------------
  const client = await pool.connect();
  const idMaps = { modules: new Map(), classes: new Map() }; // slug -> id
  const specs = []; // chunk specs to embed
  let courseId;

  try {
    await client.query('BEGIN');
    courseId = await upsert.upsertCourse(client, bundle.course);

    if (args.reset) {
      await client.query('DELETE FROM modules WHERE course_id = $1', [courseId]); // cascades classes/exercises/chunks
    } else {
      await upsert.deleteCourseChildren(client, courseId); // clear chunks + exercises for idempotent rebuild
    }

    for (const m of bundle.modules) {
      const moduleId = await upsert.upsertModule(client, courseId, m);
      idMaps.modules.set(m.slug, moduleId);

      for (const c of m.classes) {
        const classId = await upsert.upsertClass(client, moduleId, c);
        idMaps.classes.set(`${m.slug}/${c.slug}`, { classId, moduleId });

        // Transcript + summary chunks.
        for (const [i, text] of chunkText(c.transcript).entries()) {
          specs.push({ text, courseId, moduleId, classId, sourceType: 'transcript', sourceRef: `${m.slug}/${c.slug}`, chunkIndex: i });
        }
        if (c.summary) {
          specs.push({ text: c.summary, courseId, moduleId, classId, sourceType: 'summary', sourceRef: `${m.slug}/${c.slug}`, chunkIndex: 0 });
        }

        // Class-level exercises.
        for (const e of c.exercises || []) {
          const exerciseId = await upsert.insertExercise(client, { classId, moduleId, e });
          specs.push({
            text: `Exercício: ${e.title}\n${e.prompt}`,
            courseId, moduleId, classId, exerciseId,
            sourceType: 'exercise', sourceRef: `${m.slug}/${c.slug}`, chunkIndex: 0,
          });
        }
      }

      // Module-level exercises.
      for (const e of m.exercises || []) {
        const exerciseId = await upsert.insertExercise(client, { moduleId, e });
        specs.push({
          text: `Exercício: ${e.title}\n${e.prompt}`,
          courseId, moduleId, exerciseId,
          sourceType: 'exercise', sourceRef: m.slug, chunkIndex: 0,
        });
      }
    }

    // Supplementary docs (zobot / other), linked to module/class where given.
    for (const d of bundle.docs) {
      if (!d.content) continue;
      const link = d.classSlug && d.moduleSlug ? idMaps.classes.get(`${d.moduleSlug}/${d.classSlug}`) : null;
      const moduleId = link ? link.moduleId : d.moduleSlug ? idMaps.modules.get(d.moduleSlug) : null;
      const classId = link ? link.classId : null;
      for (const [i, text] of chunkText(d.content).entries()) {
        specs.push({
          text, courseId, moduleId, classId,
          sourceType: d.sourceType || 'other',
          sourceRef: d.title || null,
          chunkIndex: i,
          metadata: d.title ? { title: d.title } : undefined,
        });
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    client.release();
    throw err;
  }
  client.release();

  console.log(`[ingest] taxonomy upserted; ${specs.length} chunks to embed`);
  if (specs.length === 0) {
    console.log('[ingest] nothing to embed — done.');
    return;
  }

  // ---- Phase 2: embeddings (network) ---------------------------------------
  const embeddings = await embedDocuments(specs.map((s) => s.text));

  // ---- Phase 3: insert chunks (transactional) ------------------------------
  const client2 = await pool.connect();
  try {
    await client2.query('BEGIN');
    await upsert.deleteCourseChunks(client2, courseId); // ensure no duplicates
    for (let i = 0; i < specs.length; i += 1) {
      const s = specs[i];
      await upsert.insertChunk(client2, {
        ...s,
        tokenCount: approxTokens(s.text),
        embedding: embeddings[i],
      });
    }
    await client2.query('COMMIT');
  } catch (err) {
    await client2.query('ROLLBACK');
    client2.release();
    throw err;
  }
  client2.release();

  console.log(`[ingest] inserted ${specs.length} chunks for course "${bundle.course.slug}". Done.`);
}

run()
  .then(() => pool.end())
  .catch((err) => {
    console.error('[ingest] FAILED:', err.message);
    pool.end().finally(() => process.exit(1));
  });
