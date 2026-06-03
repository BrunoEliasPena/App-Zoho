'use strict';

const express = require('express');
const courseRepo = require('../repositories/courseRepo');

const router = express.Router();

// Resolve module/class slugs to human-readable titles so the embedded UI can
// show a header like "Tirando dúvidas sobre: Módulo 2 / Aula 3".
router.get('/resolve', async (req, res, next) => {
  try {
    const { courseSlug, moduleSlug, classSlug } = req.query;
    const { course, module, klass } = await courseRepo.resolveContext({
      courseSlug,
      moduleSlug,
      classSlug,
    });
    res.json({
      course: course ? { slug: course.slug, title: course.title } : null,
      module: module ? { slug: module.slug, title: module.title } : null,
      klass: klass ? { slug: klass.slug, title: klass.title } : null,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
