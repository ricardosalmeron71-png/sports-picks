-- Marcador en vivo en la barra de arriba (Android).
-- Sale solo en los juegos de NFL, NBA y MLB de los equipos que sigues; también se puede poner o quitar en cada partido.
-- sync-live manda las actualizaciones cada 20 s y borra la fila al terminar el juego.

alter table public.profiles add column if not exists notify_live_bar boolean not null default true;
-- Teléfonos con el APK que sabe mostrarlo (la app lo marca al abrirse)
alter table public.push_tokens add column if not exists live_score boolean not null default false;

create table if not exists public.live_follows (
  token      text not null references public.push_tokens(token) on delete cascade,
  event_id   uuid not null references public.events(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  auto       boolean not null default false, -- lo puso el servidor por un equipo favorito
  muted      boolean not null default false, -- "Dejar de seguir": no vuelve a salir en este juego
  created_at timestamptz not null default now(),
  last_key   text,                           -- lo último que se mandó, para no repetir
  sent_at    timestamptz,
  primary key (token, event_id)
);
create index if not exists live_follows_event_idx on public.live_follows(event_id);
create index if not exists live_follows_user_idx on public.live_follows(user_id);

alter table public.live_follows enable row level security;
drop policy if exists "ver lo que sigo" on public.live_follows;
create policy "ver lo que sigo" on public.live_follows for select to authenticated using (user_id = auth.uid());
-- Solo con un teléfono propio
drop policy if exists "seguir en vivo" on public.live_follows;
create policy "seguir en vivo" on public.live_follows for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.push_tokens t where t.token = live_follows.token and t.user_id = auth.uid()));
drop policy if exists "poner o quitar" on public.live_follows;
create policy "poner o quitar" on public.live_follows for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.push_tokens t where t.token = live_follows.token and t.user_id = auth.uid()));

revoke all on public.live_follows from anon, authenticated;
grant select on public.live_follows to authenticated;
grant insert (token, event_id, muted), update (token, event_id, muted) on public.live_follows to authenticated;
grant all on public.live_follows to service_role;

-- Agrega los juegos en vivo de los equipos favoritos y quita los que ya no lo son. La llama sync-live.
create or replace function public.auto_live_follows() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from live_follows l
  where l.auto and not l.muted and not exists (
    select 1 from competitions c
    join competitors k on k.competition_id = c.id
    join favorites f on f.team_id = k.team_id and f.user_id = l.user_id
    join profiles p on p.id = f.user_id and p.notify_live_bar
    where c.event_id = l.event_id);

  insert into live_follows (token, event_id, user_id, auto)
  select distinct t.token, c.event_id, t.user_id, true
  from competitions c
  join competitors k on k.competition_id = c.id
  join favorites f on f.team_id = k.team_id
  join profiles p on p.id = f.user_id and p.notify_live_bar
  join push_tokens t on t.user_id = f.user_id and t.live_score
  where c.status = 'live' and c.league_id in ('nfl', 'nba', 'mlb')
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.auto_live_follows() from public, anon, authenticated;
grant execute on function public.auto_live_follows() to service_role;
