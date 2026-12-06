-- Rankings UFC (libra por libra y por división), campeones actuales e historial de títulos.
-- Los llena la función sync-ufc-rankings (fuente: Wikipedia), una vez al día.

create table if not exists public.ufc_rankings (
  list          text not null,            -- 'p4p-men', 'p4p-women', 'heavyweight', 'womens-flyweight'…
  pos           int  not null,            -- orden dentro de la lista (0 = campeón)
  list_name     text not null,
  gender        text not null check (gender in ('M','F')),
  rank          int  not null,            -- 0 = campeón
  is_champion   boolean not null default false,
  is_interim    boolean not null default false,
  fighter_name  text not null,
  athlete_id    uuid references public.athletes(id) on delete set null,
  country       text,
  record        text,
  trend         text,
  trend_delta   int,
  weight_class  text,
  note          text,
  released_on   date,
  updated_at    timestamptz not null default now(),
  primary key (list, pos)
);

create table if not exists public.ufc_champions (
  division_slug text primary key,
  division      text not null,
  gender        text not null check (gender in ('M','F')),
  sort_order    int  not null default 0,
  champion_name text not null,
  athlete_id    uuid references public.athletes(id) on delete set null,
  country       text,
  since         date,
  defenses      int not null default 0,
  updated_at    timestamptz not null default now()
);

create table if not exists public.ufc_title_reigns (
  division_slug text not null,
  seq           int  not null,            -- orden cronológico dentro de la división
  division      text not null,
  gender        text not null check (gender in ('M','F')),
  ordinal       int,                      -- número de campeón (null = interino)
  champion_name text not null,
  athlete_id    uuid references public.athletes(id) on delete set null,
  country       text,
  defeated      text,
  is_interim    boolean not null default false,
  event         text,
  location      text,
  won_on        date,
  reign_days    int,
  defenses      int not null default 0,
  defense_list  jsonb not null default '[]',
  is_current    boolean not null default false,
  notes         text,
  updated_at    timestamptz not null default now(),
  primary key (division_slug, seq)
);

create index if not exists ufc_title_reigns_athlete on public.ufc_title_reigns (athlete_id);
create index if not exists ufc_rankings_athlete on public.ufc_rankings (athlete_id);

alter table public.ufc_rankings     enable row level security;
alter table public.ufc_champions    enable row level security;
alter table public.ufc_title_reigns enable row level security;

drop policy if exists "ufc_rankings lectura publica" on public.ufc_rankings;
drop policy if exists "ufc_champions lectura publica" on public.ufc_champions;
drop policy if exists "ufc_title_reigns lectura publica" on public.ufc_title_reigns;
create policy "ufc_rankings lectura publica" on public.ufc_rankings for select to anon, authenticated using (true);
create policy "ufc_champions lectura publica" on public.ufc_champions for select to anon, authenticated using (true);
create policy "ufc_title_reigns lectura publica" on public.ufc_title_reigns for select to anon, authenticated using (true);

grant select on public.ufc_rankings, public.ufc_champions, public.ufc_title_reigns to anon, authenticated;

-- Diario 10:05 UTC (03:05 UTC-7). Los rankings oficiales salen los martes.
select cron.schedule('sync-ufc-rankings', '5 10 * * *',
  $$ select public.call_edge_function('sync-ufc-rankings') $$);

-- Primera carga (si la función ya está desplegada; si no, la corre el cron o el workflow).
select public.call_edge_function('sync-ufc-rankings');
