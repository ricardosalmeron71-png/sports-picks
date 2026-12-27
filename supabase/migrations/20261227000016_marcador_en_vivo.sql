-- Marcador en vivo en la barra de arriba (Android): qué teléfono sigue qué partido.
-- La app agrega o quita filas; sync-live manda las actualizaciones y las borra al terminar el juego.

create table if not exists public.live_follows (
  token      text not null references public.push_tokens(token) on delete cascade,
  event_id   uuid not null references public.events(id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_key   text,          -- lo último que se mandó, para no repetir
  sent_at    timestamptz,
  primary key (token, event_id)
);
create index if not exists live_follows_event_idx on public.live_follows(event_id);
create index if not exists live_follows_user_idx on public.live_follows(user_id);

alter table public.live_follows enable row level security;
drop policy if exists "ver lo que sigo" on public.live_follows;
create policy "ver lo que sigo" on public.live_follows for select to authenticated using (user_id = auth.uid());
drop policy if exists "dejar de seguir" on public.live_follows;
create policy "dejar de seguir" on public.live_follows for delete to authenticated using (user_id = auth.uid());
-- Solo con un teléfono propio
drop policy if exists "seguir en vivo" on public.live_follows;
create policy "seguir en vivo" on public.live_follows for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.push_tokens t where t.token = live_follows.token and t.user_id = auth.uid()));

revoke all on public.live_follows from anon, authenticated;
grant select, delete on public.live_follows to authenticated;
grant insert (token, event_id) on public.live_follows to authenticated;
grant all on public.live_follows to service_role;
