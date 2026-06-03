import React from 'react';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import ReactMarkdown from 'react-markdown';

export default function MessageBubble({ role, content, pending }) {
  const isUser = role === 'user';
  return (
    <Box sx={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start', mb: 1.5 }}>
      <Paper
        elevation={0}
        sx={{
          px: 1.75,
          py: 1,
          maxWidth: '85%',
          borderRadius: 2,
          bgcolor: isUser ? 'primary.main' : 'grey.100',
          color: isUser ? 'primary.contrastText' : 'text.primary',
          wordBreak: 'break-word',
          '& p': { m: 0, mb: 0.5 },
          '& p:last-child': { mb: 0 },
          '& pre': {
            bgcolor: isUser ? 'rgba(0,0,0,0.2)' : 'grey.900',
            color: '#f5f5f5',
            p: 1,
            borderRadius: 1,
            overflowX: 'auto',
            fontSize: 13,
          },
          '& code': { fontFamily: 'monospace', fontSize: 13 },
        }}
      >
        {isUser ? content : <ReactMarkdown>{content || (pending ? '…' : '')}</ReactMarkdown>}
      </Paper>
    </Box>
  );
}
