-- FixLens Supabase Postgres + pgvector Initialization Migration
create extension if not exists "pgcrypto";
create extension if not exists "vector";

create table if not exists public.manuals (
  id text primary key,
  title text not null,
  category text not null default 'Hardware',
  manufacturer text not null default 'Generic',
  page_count integer not null default 1,
  storage_path text,
  is_preseeded boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.manual_chunks (
  id uuid primary key default gen_random_uuid(),
  manual_id text not null references public.manuals(id) on delete cascade,
  page_number integer not null,
  content text not null,
  embedding vector(768),
  created_at timestamptz not null default now()
);

create index if not exists manual_chunks_embedding_idx
  on public.manual_chunks
  using hnsw (embedding vector_cosine_ops);

