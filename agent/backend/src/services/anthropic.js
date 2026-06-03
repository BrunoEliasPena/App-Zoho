'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const { env } = require('../config/env');

const client = new Anthropic({ apiKey: env.anthropicApiKey });

// Stream a chat completion, forwarding text deltas via onText. Resolves with
// the full assistant text and the usage object (including cache token counts).
async function streamChat({ system, messages, model, maxTokens }, { onText } = {}) {
  if (!env.anthropicApiKey) {
    throw new Error('ANTHROPIC_API_KEY is not set — cannot call Claude.');
  }

  const stream = client.messages.stream({
    model: model || env.chatModel,
    max_tokens: maxTokens || env.chatMaxTokens,
    system,
    messages,
  });

  if (onText) {
    stream.on('text', (delta) => onText(delta));
  }

  const finalMessage = await stream.finalMessage();
  const text = finalMessage.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');

  return { text, usage: finalMessage.usage, stopReason: finalMessage.stop_reason };
}

module.exports = { streamChat, client };
