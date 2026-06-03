import React, { useEffect, useRef } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import MessageBubble from './MessageBubble';

export default function MessageList({ messages }) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  return (
    <Box sx={{ flex: 1, overflowY: 'auto', px: 2, py: 1.5 }}>
      {messages.length === 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mt: 4 }}>
          Tire suas dúvidas sobre a aula e os exercícios. Pergunte o que quiser!
        </Typography>
      )}
      {messages.map((m, i) => (
        <MessageBubble key={i} role={m.role} content={m.content} pending={m.pending} />
      ))}
      <div ref={endRef} />
    </Box>
  );
}
