-- CURRY PREDICT: complete Supabase setup. Paste into Supabase > SQL Editor > Run.
-- Safe to re-run (uses IF NOT EXISTS / DROP POLICY IF EXISTS).

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end; $$ language plpgsql;

-- 1. players
create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  player_name text not null unique,
  team text,
  position text,
  jersey_number smallint check (jersey_number between 0 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. game_statistics (shooting_percentage is field-goal %, stored 0-100)
create table if not exists public.game_statistics (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  game_date date not null,
  opponent text not null check (char_length(opponent) between 2 and 60),
  home_away text not null check (home_away in ('Home','Away')),
  points smallint not null check (points between 0 and 100),
  rebounds smallint not null check (rebounds between 0 and 40),
  assists smallint not null check (assists between 0 and 40),
  minutes_played numeric(4,1) not null check (minutes_played > 0 and minutes_played <= 60),
  shooting_percentage numeric(5,2) not null check (shooting_percentage between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (player_id, game_date)            -- prevents duplicate game records
);
create index if not exists idx_games_player_date on public.game_statistics (player_id, game_date desc);
create index if not exists idx_games_opponent on public.game_statistics (opponent);

-- 3. predictions
create table if not exists public.predictions (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players(id) on delete cascade,
  opponent text not null,
  home_away text not null check (home_away in ('Home','Away')),
  predicted_points numeric(6,2) not null,
  actual_points smallint check (actual_points between 0 and 100),
  prediction_error numeric(6,2) check (prediction_error >= 0),
  prediction_date timestamptz not null default now(),
  input_statistics jsonb not null,
  model_version text not null,
  status text not null default 'Pending' check (status in ('Pending','Completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((actual_points is null and prediction_error is null and status = 'Pending')
      or (actual_points is not null and prediction_error is not null and status = 'Completed'))
);
create index if not exists idx_pred_player_date on public.predictions (player_id, prediction_date desc);
create index if not exists idx_pred_status on public.predictions (status);

-- 4. model_evaluations (test-set metrics from a chronological split)
create table if not exists public.model_evaluations (
  id uuid primary key default gen_random_uuid(),
  model_name text not null,
  mae numeric(10,4),
  rmse numeric(10,4),
  r_squared numeric(10,4),
  training_samples integer not null check (training_samples >= 0),
  testing_samples integer not null check (testing_samples >= 0),
  evaluation_date timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists idx_eval_created on public.model_evaluations (created_at desc);

-- 5. model_coefficients
create table if not exists public.model_coefficients (
  id uuid primary key default gen_random_uuid(),
  model_version text not null,
  variable_name text not null,
  coefficient_value double precision not null,
  created_at timestamptz not null default now(),
  unique (model_version, variable_name)
);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['players','game_statistics','predictions'] loop
    execute format('drop trigger if exists trg_%1$s_updated on public.%1$s', t);
    execute format('create trigger trg_%1$s_updated before update on public.%1$s
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- Row Level Security
-- The anon (public) key may only READ. All writes go through the FastAPI backend,
-- which uses the service-role key (it bypasses RLS and must never reach the browser).
alter table public.players enable row level security;
alter table public.game_statistics enable row level security;
alter table public.predictions enable row level security;
alter table public.model_evaluations enable row level security;
alter table public.model_coefficients enable row level security;

do $$ declare t text; begin
  foreach t in array array['players','game_statistics','predictions','model_evaluations','model_coefficients'] loop
    execute format('drop policy if exists "public read %1$s" on public.%1$s', t);
    execute format('create policy "public read %1$s" on public.%1$s for select to anon, authenticated using (true)', t);
  end loop;
end $$;
-- No insert/update/delete policies exist, so anon/authenticated clients cannot modify data.

-- Seed the single tracked player. Team/position/jersey are editable; verify before presenting.
insert into public.players (player_name, team, position, jersey_number)
values ('Stephen Curry', 'Golden State Warriors', 'Point Guard', 30)
on conflict (player_name) do nothing;
