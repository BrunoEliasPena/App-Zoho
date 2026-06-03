'use strict';

const fs = require('fs');
const path = require('path');

// Loads a structured course manifest (course.json) into the normalized bundle
// shape consumed by ingest.js. Inline transcript/content fields take priority;
// *File fields are resolved relative to the manifest's directory.
//
// Manifest shape (all positions/summaries optional):
// {
//   "course": { "slug": "...", "title": "...", "description": "...", "language": "pt-BR" },
//   "modules": [
//     { "slug": "...", "title": "...", "position": 1, "summary": "...",
//       "classes": [
//         { "slug": "...", "title": "...", "position": 1, "video_ref": "...",
//           "summary": "...", "transcript": "...", "transcriptFile": "aula-1.md",
//           "exercises": [{ "slug": "...", "title": "...", "prompt": "...", "solution": "..." }]
//         }
//       ],
//       "exercises": [ ...module-level exercises... ]
//     }
//   ],
//   "docs": [{ "sourceType": "zobot", "title": "...", "content": "...", "contentFile": "...",
//              "moduleSlug": "...", "classSlug": "..." }]
// }
function loadManifest(manifestPath) {
  const dir = path.dirname(manifestPath);
  const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const readMaybe = (inline, file) => {
    if (inline) return inline;
    if (file) return fs.readFileSync(path.resolve(dir, file), 'utf8');
    return null;
  };

  const bundle = {
    course: raw.course,
    modules: (raw.modules || []).map((m) => ({
      slug: m.slug,
      title: m.title,
      position: m.position,
      summary: m.summary || null,
      classes: (m.classes || []).map((c) => ({
        slug: c.slug,
        title: c.title,
        position: c.position,
        videoRef: c.video_ref || c.videoRef || null,
        summary: c.summary || null,
        transcript: readMaybe(c.transcript, c.transcriptFile),
        exercises: (c.exercises || []).map(normalizeExercise),
      })),
      exercises: (m.exercises || []).map(normalizeExercise),
    })),
    docs: (raw.docs || []).map((d) => ({
      sourceType: d.sourceType || d.source_type || 'other',
      title: d.title || null,
      content: readMaybe(d.content, d.contentFile),
      moduleSlug: d.moduleSlug || null,
      classSlug: d.classSlug || null,
    })),
  };

  return bundle;
}

function normalizeExercise(e) {
  return {
    slug: e.slug || null,
    title: e.title,
    prompt: e.prompt,
    solution: e.solution || null,
    position: e.position,
  };
}

module.exports = { loadManifest };
