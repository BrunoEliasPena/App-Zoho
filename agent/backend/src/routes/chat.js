'use strict';

const express = require('express');
const retrieval = require('../services/retrieval');
const prompt = require('../services/prompt');
const anthropic = require('../services/anthropic');
const conversation = require('../services/conversation');

const router = express.Router();

// Send one Server-Sent Event frame.
function sendEvent(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

router.post('/', async (req, res) => {
  const { message, context = {}, conversationId: incomingId } = req.body || {};

  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'O campo "message" é obrigatório.' });
  }

  // SSE headers — disable proxy buffering so deltas flush immediately.
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  try {
    // Resolve / create the conversation.
    let convo = incomingId ? await conversation.getConversation(incomingId) : null;
    if (incomingId && !convo) {
      sendEvent(res, 'error', { message: 'Conversa não encontrada.' });
      return res.end();
    }
    if (!convo) {
      const ctxCourse = await retrieval.buildContext({ message: '', context });
      convo = await conversation.createConversation({
        externalUser: req.student && req.student.id,
        courseId: ctxCourse.course && ctxCourse.course.id,
        moduleSlug: context.moduleSlug,
        classSlug: context.classSlug,
      });
    }

    // Build hybrid context (current class + RAG) and load prior history.
    const builtContext = await retrieval.buildContext({ message, context });
    const history = await conversation.getHistory(convo.id);

    sendEvent(res, 'meta', {
      conversationId: convo.id,
      retrievedChunkIds: builtContext.retrievedIds,
    });

    // Persist the user turn (raw message, without injected RAG context).
    await conversation.addMessage({
      conversationId: convo.id,
      role: 'user',
      content: message,
      contextModule: context.moduleSlug,
      contextClass: context.classSlug,
    });

    const payload = prompt.buildPayload({ context: builtContext, history, message });

    const { text, usage } = await anthropic.streamChat(payload, {
      onText: (delta) => sendEvent(res, 'delta', { text: delta }),
    });

    const saved = await conversation.addMessage({
      conversationId: convo.id,
      role: 'assistant',
      content: text,
      contextModule: context.moduleSlug,
      contextClass: context.classSlug,
      retrievedIds: builtContext.retrievedIds,
      tokenUsage: usage,
    });
    await conversation.touchConversation(convo.id);

    sendEvent(res, 'done', { messageId: saved.id, usage });
    return res.end();
  } catch (err) {
    console.error('[chat] error:', err);
    // Headers already sent — surface the failure on the event stream.
    sendEvent(res, 'error', { message: 'Ocorreu um erro ao gerar a resposta.' });
    return res.end();
  }
});

module.exports = router;
