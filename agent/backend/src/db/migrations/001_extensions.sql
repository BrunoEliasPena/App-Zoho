-- Required for vector similarity search (RAG).
-- On the VPS this requires the pgvector extension to be installed for the
-- Postgres server (e.g. `apt install postgresql-16-pgvector`).
CREATE EXTENSION IF NOT EXISTS vector;
