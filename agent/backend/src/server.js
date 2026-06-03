'use strict';

const path = require('path');
const express = require('express');
const { env } = require('./config/env');
const { corsMiddleware, frameHeaders } = require('./middleware/cors');
const { authenticate } = require('./middleware/auth');
const { apiLimiter, chatLimiter } = require('./middleware/rateLimit');

const healthRouter = require('./routes/health');
const chatRouter = require('./routes/chat');
const conversationsRouter = require('./routes/conversations');
const contextRouter = require('./routes/context');

const app = express();

app.set('trust proxy', 1); // behind nginx on the VPS
app.use(express.json({ limit: '1mb' }));
app.use(corsMiddleware);

// API routes -----------------------------------------------------------------
app.use('/api/health', healthRouter);
app.use('/api', apiLimiter, authenticate); // applies to everything below
app.use('/api/chat', chatLimiter, chatRouter);
app.use('/api/conversations', conversationsRouter);
app.use('/api/context', contextRouter);

// Optionally serve the built embed frontend from the same origin (simplifies
// CORS). Drop the frontend build into agent/frontend/build before deploying.
const frontendBuild = path.resolve(__dirname, '../../frontend/build');
app.use(frameHeaders, express.static(frontendBuild));
app.get('*', frameHeaders, (req, res) => {
  res.sendFile(path.join(frontendBuild, 'index.html'), (err) => {
    if (err) res.status(404).json({ error: 'Not found.' });
  });
});

// JSON error handler (SSE routes handle their own errors before this).
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[error]', err.message);
  if (res.headersSent) return;
  const status = err.message && err.message.startsWith('Origin not allowed') ? 403 : 500;
  res.status(status).json({ error: 'Erro interno do servidor.' });
});

if (require.main === module) {
  app.listen(env.port, () => {
    console.log(`[server] Zenatta agent backend listening on :${env.port} (${env.nodeEnv})`);
  });
}

module.exports = app;
