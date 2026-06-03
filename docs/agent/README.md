# Zenatta Zoho Learning Agent

An AI chat assistant that helps students of the **Zenatta development course** with
questions about course classes/lessons and their exercises. It is delivered as an
**embeddable page (iframe)** inside a third-party course platform; the host page tells
the embed which module/video/class the student is viewing, and the agent answers with
that context.

The agent uses **hybrid retrieval** — it always injects the current class/module content
plus any attached exercises, and additionally runs **RAG** (vector search) over the rest
of the course for related questions. It runs on **Claude** (Anthropic) with prompt
caching, backed by **Postgres + pgvector**.

This app lives in a monorepo alongside the existing Zoho CRM widget (which is untouched).

```
agent/
  backend/     Express API (Node + JS): chat (SSE), conversations, context, health
  ingestion/   CLI pipeline: load → chunk → embed (Voyage) → store
  frontend/    Embeddable React (CRA + MUI) chat page
data/
  seed/        Small fixtures for local testing (course.json)
  raw/         Drop zone for provided course/zobot content (gitignored)
```

## Prerequisites
- Node.js 18+ (20/22 recommended)
- Postgres 14+ with the **pgvector** extension installed
  (`CREATE EXTENSION vector;` — the migration runs this for you, but the extension
  must be available to the server, e.g. `apt install postgresql-16-pgvector`)
- An **Anthropic API key** (chat) and a **Voyage AI API key** (embeddings)

## 1. Backend
```bash
cd agent/backend
cp .env.example .env        # fill in DATABASE_URL, ANTHROPIC_API_KEY, VOYAGE_API_KEY, ALLOWED_ORIGINS
npm install
npm run migrate             # create tables + pgvector
npm run seed                # OPTIONAL: load taxonomy fixtures (no embeddings) for a quick API test
npm run dev                 # http://localhost:4000
```
Check health: `curl localhost:4000/api/health` → `{ "status":"ok","db":true,"pgvector":true }`

Default chat model is `claude-sonnet-4-6` (set `CHAT_MODEL`). Upgrade to
`claude-opus-4-8` for higher quality.

## 2. Ingestion (full RAG)
Place provided content under `data/raw/course` (and `data/raw/zobot`). The pipeline
accepts a `course.json` manifest (preferred), markdown with frontmatter, PDFs, CSVs,
and txt files.
```bash
cd agent/ingestion
cp .env.example .env        # same DATABASE_URL + VOYAGE_API_KEY as backend
npm install
# Ingest the seed fixtures end-to-end (requires a Voyage key):
npm run ingest -- --dir ../../data/seed
# Re-ingest real content, wiping the course first:
npm run ingest -- --dir ../../data/raw/course --course zenatta-dev --reset
```
Verify: `SELECT source_type, count(*) FROM content_chunks GROUP BY source_type;`

## 3. Frontend (embed)
```bash
cd agent/frontend
cp .env.example .env        # REACT_APP_API_BASE (empty = same origin), REACT_APP_ALLOWED_HOST_ORIGINS
npm install
npm start                   # http://localhost:3000
# open with context: http://localhost:3000/?courseSlug=zenatta-dev&moduleSlug=modulo-2&classSlug=aula-3
# simulate the host platform (live postMessage): http://localhost:3000/host-harness.html
```
For production, `npm run build` and either serve `agent/frontend/build` via nginx, or
copy it so the backend serves it (the backend already serves `../frontend/build` at `/`).

## API
- `GET  /api/health` — liveness + DB/pgvector check
- `POST /api/chat` — **SSE**; body `{ message, context:{courseSlug,moduleSlug,classSlug,videoRef}, conversationId?, userToken? }`; events `meta` → `delta`… → `done` (or `error`)
- `GET  /api/conversations/:id/messages` — history (rehydrate on reload)
- `POST /api/conversations` — explicit start (optional)
- `GET  /api/context/resolve?courseSlug&moduleSlug&classSlug` — titles for the UI header

Example:
```bash
curl -N -X POST localhost:4000/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"Resuma a aula atual","context":{"courseSlug":"zenatta-dev","moduleSlug":"modulo-2","classSlug":"aula-3"}}'
```

## Deployment (VPS)
- Run migrations: `node src/db/migrate.js`
- Start backend under pm2: `pm2 start ecosystem.config.js && pm2 save`
- Put nginx in front for TLS; for SSE set `proxy_buffering off;` on the `/api/chat` location
- Set `ALLOWED_ORIGINS` to the course-platform origin(s); the backend sets
  `Content-Security-Policy: frame-ancestors <origins>` so the host can iframe the page
- Keep `ANTHROPIC_API_KEY` / `VOYAGE_API_KEY` only in `agent/backend/.env` (never in the frontend)

## Security notes
- API keys are server-side only.
- CORS + CSP `frame-ancestors` restrict callers/embedders to `ALLOWED_ORIGINS`.
- Rate limiting: 60 req/min general, 15 req/min on `/api/chat`, keyed by student token or IP.
- Optional student auth: set `USER_TOKEN_SECRET` (host mints an HS256 JWT with `sub`);
  set `REQUIRE_AUTH=true` to require it. Exercise solutions are kept server-side and the
  agent is instructed to give hints before full solutions.
