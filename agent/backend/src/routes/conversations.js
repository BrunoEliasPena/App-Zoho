'use strict';

const express = require('express');
const courseRepo = require('../repositories/courseRepo');
const conversation = require('../services/conversation');

const router = express.Router();

// Start a conversation explicitly (optional — /chat auto-creates one).
router.post('/', async (req, res, next) => {
  try {
    const { courseSlug, moduleSlug, classSlug } = req.body || {};
    const course = courseSlug ? await courseRepo.getCourseBySlug(courseSlug) : null;
    const convo = await conversation.createConversation({
      externalUser: req.student && req.student.id,
      courseId: course && course.id,
      moduleSlug,
      classSlug,
    });
    res.status(201).json({ conversationId: convo.id });
  } catch (err) {
    next(err);
  }
});

// Fetch message history (to rehydrate the chat after an iframe reload).
router.get('/:id/messages', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid conversation id.' });

    const convo = await conversation.getConversation(id);
    if (!convo) return res.status(404).json({ error: 'Conversation not found.' });

    // If auth is on, scope history to the owning student.
    if (req.student && convo.external_user && convo.external_user !== req.student.id) {
      return res.status(403).json({ error: 'Acesso negado a esta conversa.' });
    }

    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 200);
    const offset = parseInt(req.query.offset, 10) || 0;
    const messages = await conversation.getMessages(id, { limit, offset });
    res.json({ conversationId: id, messages });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
