import React, { useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';
import { useHost } from '../context/HostContext';
import { useChatStream } from '../hooks/useChatStream';
import { resolveContext } from '../api/client';
import MessageList from './MessageList';
import ChatInput from './ChatInput';

export default function ChatWindow() {
  const { context, userToken } = useHost();
  const { messages, send, isStreaming, rehydrate } = useChatStream({ context, userToken });
  const [header, setHeader] = useState(null);

  // Rehydrate prior conversation on first mount.
  useEffect(() => {
    rehydrate();
  }, [rehydrate]);

  // Resolve the current module/class into a readable header.
  useEffect(() => {
    let active = true;
    if (context.moduleSlug || context.classSlug) {
      resolveContext(context)
        .then((r) => {
          if (!active) return;
          const parts = [r.module && r.module.title, r.klass && r.klass.title].filter(Boolean);
          setHeader(parts.join(' / ') || null);
        })
        .catch(() => active && setHeader(null));
    } else {
      setHeader(null);
    }
    return () => {
      active = false;
    };
  }, [context.moduleSlug, context.classSlug, context.courseSlug]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', bgcolor: 'background.paper' }}>
      <AppBar position="static" elevation={1} color="primary">
        <Toolbar variant="dense" sx={{ flexDirection: 'column', alignItems: 'flex-start', py: 0.5 }}>
          <Typography variant="subtitle1" sx={{ lineHeight: 1.2 }}>
            Assistente Zenatta
          </Typography>
          {header && (
            <Typography variant="caption" sx={{ opacity: 0.85 }}>
              Tirando dúvidas sobre: {header}
            </Typography>
          )}
        </Toolbar>
      </AppBar>

      {isStreaming && <LinearProgress />}
      <MessageList messages={messages} />
      <ChatInput onSend={send} disabled={isStreaming} />
    </Box>
  );
}
