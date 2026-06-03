'use strict';

const fs = require('fs');
const { parse } = require('csv-parse/sync');

// Generic CSV loader for tabular content (e.g. a zobot FAQ export with
// question,answer columns, or a list of exercises). Each row becomes a doc
// whose content concatenates the row's columns. Override behaviour by adapting
// to your provided schema.
function loadCsv(filePath, { sourceType = 'other' } = {}) {
  const records = parse(fs.readFileSync(filePath, 'utf8'), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  return records
    .map((row, i) => {
      const content = Object.entries(row)
        .map(([k, v]) => `${k}: ${v}`)
        .join('\n');
      return {
        kind: 'doc',
        sourceType,
        title: row.title || row.question || `row-${i + 1}`,
        content: content.trim(),
        moduleSlug: row.moduleSlug || null,
        classSlug: row.classSlug || null,
      };
    })
    .filter((d) => d.content);
}

module.exports = { loadCsv };
