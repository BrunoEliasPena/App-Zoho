'use strict';

const { query } = require('../db/pool');

async function createConversation({ externalUser, courseId, moduleSlug, classSlug }) {
  const { rows } = await query(
    `INSERT INTO conversations (external_user, course_id, module_slug, class_slug)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [externalUser || null, courseId || null, moduleSlug || null, classSlug || null]
  );
  return rows[0];
}

async function getConversation(id) {
  const { rows } = await query('SELECT * FROM conversations WHERE id = $1', [id]);
  return rows[0] || null;
}

async function touchConversation(id) {
  await query('UPDATE conversations SET last_active = now() WHERE id = $1', [id]);
}

// Chronological history for a conversation, as Anthropic-style message objects.
async function getHistory(conversationId, { limit = 20 } = {}) {
  const { rows } = await query(
    `SELECT role, content FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2`,
    [conversationId, limit]
  );
  return rows.reverse();
}

async function getMessages(conversationId, { limit = 100, offset = 0 } = {}) {
  const { rows } = await query(
    `SELECT id, role, content, context_module, context_class, created_at
       FROM messages
       WHERE conversation_id = $1
       ORDER BY created_at ASC, id ASC
       LIMIT $2 OFFSET $3`,
    [conversationId, limit, offset]
  );
  return rows;
}

async function addMessage({
  conversationId,
  role,
  content,
  contextModule,
  contextClass,
  retrievedIds,
  tokenUsage,
}) {
  const { rows } = await query(
    `INSERT INTO messages
       (conversation_id, role, content, context_module, context_class, retrieved_ids, token_usage)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, created_at`,
    [
      conversationId,
      role,
      content,
      contextModule || null,
      contextClass || null,
      retrievedIds && retrievedIds.length ? retrievedIds : null,
      tokenUsage ? JSON.stringify(tokenUsage) : null,
    ]
  );
  return rows[0];
}

module.exports = {
  createConversation,
  getConversation,
  touchConversation,
  getHistory,
  getMessages,
  addMessage,
};
