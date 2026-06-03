'use strict';

const fs = require('fs');
const matter = require('gray-matter');

// Parse a markdown file with YAML frontmatter into a normalized record.
// Expected frontmatter keys (all optional except what's needed to place it):
//   type: class | doc            (default: class)
//   moduleSlug, moduleTitle, modulePosition
//   classSlug / slug, title, position, videoRef
//   sourceType                   (for docs: zobot | other)
// The markdown body becomes the transcript (class) or content (doc).
function loadMarkdown(filePath) {
  const { data, content } = matter(fs.readFileSync(filePath, 'utf8'));
  const type = (data.type || 'class').toLowerCase();
  const body = content.trim();

  if (type === 'doc') {
    return {
      kind: 'doc',
      sourceType: data.sourceType || 'other',
      title: data.title || null,
      content: body,
      moduleSlug: data.moduleSlug || null,
      classSlug: data.classSlug || data.slug || null,
    };
  }

  return {
    kind: 'class',
    moduleSlug: data.moduleSlug,
    moduleTitle: data.moduleTitle || data.moduleSlug,
    modulePosition: data.modulePosition,
    moduleSummary: data.moduleSummary || null,
    class: {
      slug: data.classSlug || data.slug,
      title: data.title,
      position: data.position,
      videoRef: data.videoRef || null,
      summary: data.summary || null,
      transcript: body,
      exercises: [],
    },
  };
}

module.exports = { loadMarkdown };
