-- ─── Course taxonomy ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS courses (
  id          BIGSERIAL PRIMARY KEY,
  slug        TEXT UNIQUE NOT NULL,
  title       TEXT NOT NULL,
  description TEXT,
  language    TEXT DEFAULT 'pt-BR',
  created_at  TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS modules (
  id        BIGSERIAL PRIMARY KEY,
  course_id BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  slug      TEXT NOT NULL,            -- host platform's module identifier
  title     TEXT NOT NULL,
  position  INT,
  summary   TEXT,
  UNIQUE (course_id, slug)
);

CREATE TABLE IF NOT EXISTS classes (  -- a.k.a. lessons / videos
  id         BIGSERIAL PRIMARY KEY,
  module_id  BIGINT NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  slug       TEXT NOT NULL,           -- host platform's class/video id
  title      TEXT NOT NULL,
  position   INT,
  video_ref  TEXT,                    -- external video id/url from host
  transcript TEXT,                    -- full lesson text/transcript
  summary    TEXT,
  UNIQUE (module_id, slug)
);

CREATE TABLE IF NOT EXISTS exercises (
  id        BIGSERIAL PRIMARY KEY,
  class_id  BIGINT REFERENCES classes(id) ON DELETE CASCADE,
  module_id BIGINT REFERENCES modules(id) ON DELETE CASCADE,  -- exercises can be module-level
  slug      TEXT,
  title     TEXT NOT NULL,
  prompt    TEXT NOT NULL,            -- the exercise statement
  solution  TEXT,                     -- reference solution (kept server-side; gate exposure)
  position  INT
);

-- ─── Embedded content chunks ─────────────────────────────────────────────────
-- One row per chunk of ANY source (transcript, summary, exercise, zobot doc).
CREATE TABLE IF NOT EXISTS content_chunks (
  id          BIGSERIAL PRIMARY KEY,
  course_id   BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  module_id   BIGINT REFERENCES modules(id) ON DELETE SET NULL,
  class_id    BIGINT REFERENCES classes(id) ON DELETE SET NULL,
  exercise_id BIGINT REFERENCES exercises(id) ON DELETE SET NULL,
  source_type TEXT NOT NULL,          -- 'transcript' | 'summary' | 'exercise' | 'zobot' | 'other'
  source_ref  TEXT,                   -- original file path / record id for traceability
  chunk_index INT NOT NULL,
  content     TEXT NOT NULL,
  token_count INT,
  metadata    JSONB DEFAULT '{}'::jsonb,
  embedding   VECTOR(1024),           -- Voyage voyage-3 dims = 1024
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- Approximate nearest-neighbour index for cosine similarity.
CREATE INDEX IF NOT EXISTS content_chunks_embedding_idx
  ON content_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS content_chunks_module_idx ON content_chunks(module_id);
CREATE INDEX IF NOT EXISTS content_chunks_class_idx  ON content_chunks(class_id);
CREATE INDEX IF NOT EXISTS content_chunks_source_idx ON content_chunks(source_type);

-- ─── Conversation history ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS conversations (
  id            BIGSERIAL PRIMARY KEY,
  external_user TEXT,                 -- student id/token from host (nullable if anonymous)
  course_id     BIGINT REFERENCES courses(id),
  module_slug   TEXT,                 -- context at conversation start
  class_slug    TEXT,
  created_at    TIMESTAMPTZ DEFAULT now(),
  last_active   TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id              BIGSERIAL PRIMARY KEY,
  conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL,      -- 'user' | 'assistant'
  content         TEXT NOT NULL,
  context_module  TEXT,               -- module/class active for THIS turn
  context_class   TEXT,
  retrieved_ids   BIGINT[],           -- chunk ids used (for eval/debug)
  token_usage     JSONB,              -- input/output/cache tokens from API response
  created_at      TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conv_idx ON messages(conversation_id, created_at);
