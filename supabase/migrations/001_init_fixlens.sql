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

create table if not exists public.sessions (
  id text primary key,
  user_id uuid references auth.users(id) on delete set null,
  is_guest boolean not null default true,
  title text not null,
  device_mode text not null default 'web',
  provider_mode text not null default 'gemini_live',
  status text not null default 'active',
  pairing_code text not null unique,
  active_manual_id text references public.manuals(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.repair_steps (
  id text primary key,
  session_id text not null references public.sessions(id) on delete cascade,
  step_index integer not null,
  instruction text not null,
  verification_criteria text not null,
  status text not null default 'pending',
  manual_citation jsonb,
  verified_snapshot_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.spatial_annotations (
  id text primary key,
  session_id text not null references public.sessions(id) on delete cascade,
  ymin integer not null,
  xmin integer not null,
  ymax integer not null,
  xmax integer not null,
  label text not null,
  kind text not null default 'bbox',
  severity text not null default 'info',
  created_at timestamptz not null default now()
);

create table if not exists public.action_tickets (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.sessions(id) on delete cascade,
  ticket_type text not null,
  payload jsonb not null default '{}'::jsonb,
  pdf_url text,
  created_at timestamptz not null default now()
);

-- Vector similarity helper for page-cited RAG queries
create or replace function public.match_manual_chunks(
  query_embedding vector(768),
  target_manual_id text default null,
  match_count integer default 3
)
returns table (
  manual_id text,
  page_number integer,
  content text,
  similarity float
)
language sql stable
as $$
  select
    mc.manual_id,
    mc.page_number,
    mc.content,
    1 - (mc.embedding <=> query_embedding) as similarity
  from public.manual_chunks mc
  where target_manual_id is null or mc.manual_id = target_manual_id
  order by mc.embedding <=> query_embedding
  limit match_count;
$$;

-- Row Level Security supporting Guest Sessions + Optional Supabase Auth
alter table public.manuals enable row level security;
alter table public.manual_chunks enable row level security;
alter table public.sessions enable row level security;
alter table public.repair_steps enable row level security;
alter table public.spatial_annotations enable row level security;
alter table public.action_tickets enable row level security;

create policy "Public read preseeded manuals" on public.manuals
  for select using (true);
create policy "Public read manual chunks" on public.manual_chunks
  for select using (true);
create policy "Guest or owner access sessions" on public.sessions
  for all using (is_guest = true or auth.uid() = user_id);
