import { useEffect, useState } from 'react';

// Reads the student's current location from the host course platform via two
// channels:
//   1. URL query params on initial load
//      ?courseSlug=...&moduleSlug=...&classSlug=...&videoRef=...&userToken=...
//   2. window.postMessage from the host page, so the context updates live when
//      the student navigates to a new video without reloading the iframe:
//      parent.postMessage(
//        { type: 'ZENATTA_CONTEXT', payload: { moduleSlug, classSlug, videoRef } },
//        'https://embed-origin'
//      )
//
// Set REACT_APP_ALLOWED_HOST_ORIGINS (comma-separated) to validate the
// postMessage origin in production. Empty = accept any origin (dev only).
const ALLOWED_ORIGINS = (process.env.REACT_APP_ALLOWED_HOST_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function readFromUrl() {
  const p = new URLSearchParams(window.location.search);
  return {
    context: {
      courseSlug: p.get('courseSlug') || undefined,
      moduleSlug: p.get('moduleSlug') || undefined,
      classSlug: p.get('classSlug') || undefined,
      videoRef: p.get('videoRef') || undefined,
    },
    userToken: p.get('userToken') || null,
  };
}

export function useHostContext() {
  const [state, setState] = useState(readFromUrl);

  useEffect(() => {
    function onMessage(event) {
      if (ALLOWED_ORIGINS.length && !ALLOWED_ORIGINS.includes(event.origin)) return;
      const data = event.data;
      if (!data || data.type !== 'ZENATTA_CONTEXT' || !data.payload) return;
      setState((prev) => ({
        userToken: data.payload.userToken || prev.userToken,
        context: { ...prev.context, ...data.payload },
      }));
    }
    window.addEventListener('message', onMessage);
    // Tell the host we're ready to receive context.
    try {
      window.parent.postMessage({ type: 'ZENATTA_READY' }, '*');
    } catch (e) {
      /* not framed */
    }
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return state;
}
