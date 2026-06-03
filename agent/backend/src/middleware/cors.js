'use strict';

const cors = require('cors');
const { env } = require('../config/env');

// Restrict cross-origin access to the configured course-platform origins. The
// embedded chat runs in an iframe on a third-party domain and calls this API,
// so the host origin(s) must be allowlisted. "*" (dev only) allows any origin.
const allowAny = env.allowedOrigins.length === 0 || env.allowedOrigins.includes('*');

const corsMiddleware = cors({
  origin(origin, callback) {
    // Non-browser clients (curl, server-to-server) send no Origin — allow them.
    if (!origin || allowAny || env.allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin not allowed by CORS: ${origin}`));
  },
  credentials: true,
});

// Allow the host platform to frame the chat page. We deliberately do NOT send
// X-Frame-Options: DENY; instead scope framing via CSP frame-ancestors.
function frameHeaders(req, res, next) {
  const ancestors = allowAny ? '*' : env.allowedOrigins.join(' ');
  res.setHeader('Content-Security-Policy', `frame-ancestors ${ancestors}`);
  next();
}

module.exports = { corsMiddleware, frameHeaders };
