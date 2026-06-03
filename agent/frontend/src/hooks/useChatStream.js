import { useCallback, useRef, useState } from 'react';
import { API_BASE, fetchMessages } from '../api/client';

// EventSource only supports GET, but we need a POST body — so we read the SSE
// stream manually from a fetch ReadableStream.
function parseFrames(buffer) {
  const frames = [];
  let rest = buffer;
  let idx;
  while ((idx = rest.indexOf('\n\n')) !== -1) {
    const raw = rest.slice(0, idx);
    rest = rest.slice(idx + 2);
    let event = 'message';
    let data = '';
    for (const line of raw.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data += line.slice(5).trim();
    }
    if (data) frames.push({ event, data });
  }
  return { frames, rest };
}

export function useChatStream({ context, userToken }) {
  const [messages, setMessages] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState(null);
  const conversationId = useRef(
    Number(sessionStorage.getItem('zenatta_conversation_id')) || null
  );

  const rehydrate = useCallback(async () => {
    if (!conversationId.current) return;
    try {
      const { messages: history } = await fetchMessages(conversationId.current);
      setMessages(history.map((m) => ({ role: m.role, content: m.content })));
    } catch (e) {
      // Stale/forbidden conversation — start fresh.
      sessionStorage.removeItem('zenatta_conversation_id');
      conversationId.current = null;
    }
  }, []);

  const send = useCallback(
    async (text) => {
      if (!text.trim() || isStreaming) return;
      setError(null);
      setIsStreaming(true);

      // Optimistically append the user turn and an empty assistant turn.
      setMessages((prev) => [
        ...prev,
        { role: 'user', content: text },
        { role: 'assistant', content: '', pending: true },
      ]);

      const appendDelta = (delta) =>
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === 'assistant') {
            next[next.length - 1] = { ...last, content: last.content + delta };
          }
          return next;
        });

      const finalize = () =>
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === 'assistant') next[next.length - 1] = { ...last, pending: false };
          return next;
        });

      try {
        const res = await fetch(`${API_BASE}/api/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(userToken ? { Authorization: `Bearer ${userToken}` } : {}),
          },
          body: JSON.stringify({
            message: text,
            context,
            conversationId: conversationId.current,
            userToken,
          }),
        });

        if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        // eslint-disable-next-line no-constant-condition
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const { frames, rest } = parseFrames(buffer);
          buffer = rest;
          for (const { event, data } of frames) {
            const payload = JSON.parse(data);
            if (event === 'meta') {
              conversationId.current = payload.conversationId;
              sessionStorage.setItem('zenatta_conversation_id', String(payload.conversationId));
            } else if (event === 'delta') {
              appendDelta(payload.text);
            } else if (event === 'error') {
              throw new Error(payload.message || 'Erro do servidor.');
            }
            // 'done' carries usage/messageId — nothing more to render.
          }
        }
        finalize();
      } catch (e) {
        setError(e.message);
        setMessages((prev) => {
          const next = [...prev];
          const last = next[next.length - 1];
          if (last && last.role === 'assistant' && last.pending) {
            next[next.length - 1] = {
              ...last,
              pending: false,
              content: last.content || '⚠️ Não foi possível obter a resposta. Tente novamente.',
            };
          }
          return next;
        });
      } finally {
        setIsStreaming(false);
      }
    },
    [context, userToken, isStreaming]
  );

  return { messages, send, isStreaming, error, rehydrate, conversationId };
}
