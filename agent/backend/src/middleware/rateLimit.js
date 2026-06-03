'use strict';

const rateLimit = require('express-rate-limit');

// Key by the validated student identity when present, else by IP — so a single
// student can't exhaust the shared IP budget behind a campus/NAT.
function keyGenerator(req) {
  return (req.student && req.student.id) || req.ip;
}

// General API limiter.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
});

// Stricter limiter for the LLM chat endpoint to control model spend.
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator,
  message: { error: 'Muitas perguntas em pouco tempo. Aguarde um instante e tente novamente.' },
});

module.exports = { apiLimiter, chatLimiter };
