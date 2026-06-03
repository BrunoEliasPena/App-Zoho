'use strict';

const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

// Validate the host-supplied student token, if any. The course platform is
// expected to mint a JWT signed with the shared USER_TOKEN_SECRET (HS256),
// carrying at least a `sub` (student id). The token may arrive as a Bearer
// header, or as `userToken` in the JSON body / query string (iframe-friendly).
//
// Behaviour:
//   - REQUIRE_AUTH=false (default): anonymous sessions allowed; a valid token,
//     if present, still populates req.student.
//   - REQUIRE_AUTH=true: a valid token is mandatory; otherwise 401.
function authenticate(req, res, next) {
  const raw = extractToken(req);

  if (raw && env.userTokenSecret) {
    try {
      const payload = jwt.verify(raw, env.userTokenSecret);
      req.student = { id: String(payload.sub || payload.userId || payload.id), claims: payload };
    } catch (err) {
      if (env.requireAuth) {
        return res.status(401).json({ error: 'Token de usuário inválido.' });
      }
      // Otherwise ignore an invalid token and continue anonymously.
    }
  }

  if (env.requireAuth && !req.student) {
    return res.status(401).json({ error: 'Autenticação obrigatória.' });
  }

  return next();
}

function extractToken(req) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) return header.slice(7);
  if (req.body && req.body.userToken) return req.body.userToken;
  if (req.query && req.query.userToken) return String(req.query.userToken);
  return null;
}

module.exports = { authenticate };
