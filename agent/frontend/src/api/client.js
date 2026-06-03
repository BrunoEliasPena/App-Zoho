// Backend base URL. Empty string = same origin (when the backend serves the
// built frontend). Override with REACT_APP_API_BASE for split deployments.
export const API_BASE = process.env.REACT_APP_API_BASE || '';

export async function fetchMessages(conversationId) {
  const res = await fetch(`${API_BASE}/api/conversations/${conversationId}/messages`);
  if (!res.ok) throw new Error('Falha ao carregar histórico.');
  return res.json();
}

export async function resolveContext(context) {
  const params = new URLSearchParams();
  if (context.courseSlug) params.set('courseSlug', context.courseSlug);
  if (context.moduleSlug) params.set('moduleSlug', context.moduleSlug);
  if (context.classSlug) params.set('classSlug', context.classSlug);
  const res = await fetch(`${API_BASE}/api/context/resolve?${params.toString()}`);
  if (!res.ok) throw new Error('Falha ao resolver contexto.');
  return res.json();
}
