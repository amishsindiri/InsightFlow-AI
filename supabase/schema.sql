-- Optional: analysis metadata log only (no raw data).
create table if not exists public.analyses (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  question text,
  status text,
  sql text,
  planner text,
  dataset_name text
);
alter table public.analyses enable row level security;
create policy "anon insert only" on public.analyses for insert to anon with check (true);
