-- Kahf Greens Site Visit Survey — Supabase schema (free tier)
-- Run once: Supabase Dashboard → SQL Editor → New query → paste all → Run.
-- Safe to re-run: uses IF NOT EXISTS / ON CONFLICT where possible.

create extension if not exists pgcrypto;

-- ============ Tables ============
create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete set null,
  client_name text default '',
  phone text default '',
  email text default '',
  property_type text default '',
  community text default '',
  address text default '',
  visit_date timestamptz,
  status text not null default 'scheduled'
    check (status in ('scheduled','visited','quote_sent','won','lost')),
  scope jsonb not null default '[]'::jsonb,        -- ticked scope items
  survey jsonb not null default '{}'::jsonb,       -- pre-visit survey answers
  checklists jsonb not null default '{}'::jsonb,   -- {before:{...}, onsite:{...}}
  measurements jsonb not null default '[]'::jsonb, -- [{label,value,unit}]
  boq jsonb not null default '[]'::jsonb,          -- [{item,qty,unit,spec}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.visit_notes (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.visit_media (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null references public.visits(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('photo','voice')),
  storage_path text not null,
  caption text default '',
  mime_type text default '',
  size_bytes bigint,
  created_at timestamptz not null default now()
);

create index if not exists visits_updated_idx on public.visits (updated_at desc);
create index if not exists visit_notes_visit_idx on public.visit_notes (visit_id, created_at);
create index if not exists visit_media_visit_idx on public.visit_media (visit_id, created_at);

-- ============ updated_at trigger ============
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists visits_set_updated_at on public.visits;
create trigger visits_set_updated_at
  before update on public.visits
  for each row execute function public.set_updated_at();

-- ============ Row Level Security ============
-- Only logged-in team users (Supabase Auth) can touch anything.
-- The public anon key alone grants nothing without a login.
alter table public.visits enable row level security;
alter table public.visit_notes enable row level security;
alter table public.visit_media enable row level security;

do $$
declare t text;
begin
  foreach t in array array['visits','visit_notes','visit_media'] loop
    execute format('drop policy if exists "%s_team_select" on public.%I', t, t);
    execute format('drop policy if exists "%s_team_insert" on public.%I', t, t);
    execute format('drop policy if exists "%s_team_update" on public.%I', t, t);
    execute format('drop policy if exists "%s_team_delete" on public.%I', t, t);
    execute format('create policy "%s_team_select" on public.%I for select to authenticated using (true)', t, t);
    execute format('create policy "%s_team_insert" on public.%I for insert to authenticated with check (true)', t, t);
    execute format('create policy "%s_team_update" on public.%I for update to authenticated using (true) with check (true)', t, t);
    execute format('create policy "%s_team_delete" on public.%I for delete to authenticated using (true)', t, t);
  end loop;
end $$;

-- ============ Private storage bucket for photos + voice notes ============
insert into storage.buckets (id, name, public)
values ('visit-media', 'visit-media', false)
on conflict (id) do update set public = false;

drop policy if exists "visit_media_team_select" on storage.objects;
drop policy if exists "visit_media_team_insert" on storage.objects;
drop policy if exists "visit_media_team_update" on storage.objects;
drop policy if exists "visit_media_team_delete" on storage.objects;

create policy "visit_media_team_select" on storage.objects
  for select to authenticated using (bucket_id = 'visit-media');
create policy "visit_media_team_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'visit-media');
create policy "visit_media_team_update" on storage.objects
  for update to authenticated using (bucket_id = 'visit-media') with check (bucket_id = 'visit-media');
create policy "visit_media_team_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'visit-media');

-- Done. Next: create team users in Authentication → Users,
-- and turn OFF public sign-ups (Authentication → Providers → Email).
