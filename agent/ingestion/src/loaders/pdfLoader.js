'use strict';

const fs = require('fs');
const path = require('path');

// Extract plain text from a PDF as a supplementary doc. source_type is inferred
// from the path (anything under a "zobot" folder is tagged 'zobot').
async function loadPdf(filePath) {
  // Lazy-require so the pipeline still runs for non-PDF inputs without the dep.
  const pdfParse = require('pdf-parse');
  const data = await pdfParse(fs.readFileSync(filePath));
  return {
    kind: 'doc',
    sourceType: /(^|\/)zobot(\/|$)/i.test(filePath) ? 'zobot' : 'other',
    title: path.basename(filePath, path.extname(filePath)),
    content: (data.text || '').trim(),
    moduleSlug: null,
    classSlug: null,
  };
}

module.exports = { loadPdf };
