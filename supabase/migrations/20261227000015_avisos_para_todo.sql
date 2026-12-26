-- Avisos para todo: noticias y lesiones de mis favoritos, recordatorio antes del juego, cambios de horario,
-- carreras (MLB), cuartos (NBA), campeón de la semana y quiniela por cerrar.
-- Se puede correr más de una vez sin problema.

alter table public.profiles add column if not exists notify_news     boolean not null default true;
alter table public.profiles add column if not exists notify_injuries boolean not null default true;
alter table public.profiles add column if not exists notify_reminder boolean not null default true; -- recordatorios y cambios de horario
alter table public.profiles add column if not exists notify_scores   boolean not null default true; -- carreras y cuartos

-- Noticias ya procesadas por sync-news (también las lee la app al abrir el aviso)
create table if not exists public.news_items (
  id           text primary key,          -- id de ESPN
  league_id    text not null references public.leagues(id) on delete cascade,
  title        text not null,
  summary      text,
  image        text,
  url          text not null,
  published_at timestamptz not null,
  created_at   timestamptz not null default now()
);
create index if not exists news_items_created_idx on public.news_items(created_at);
alter table public.news_items enable row level security;
drop policy if exists "noticias lectura" on public.news_items;
create policy "noticias lectura" on public.news_items for select to authenticated using (true);
revoke all on public.news_items from anon, authenticated;
grant select on public.news_items to authenticated;

-- Última foto de cada fuente (p. ej. lesiones por liga) para avisar solo lo que cambió. Interna.
create table if not exists public.feed_state (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.feed_state enable row level security;
revoke all on public.feed_state from anon, authenticated;
grant all on public.news_items, public.feed_state to service_role;

-- ---------------------------------------------------------------------
-- Preferencias
-- ---------------------------------------------------------------------
create or replace function public.enqueue_notification(
  p_user uuid, p_kind text, p_title text, p_body text, p_data jsonb, p_dedupe text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  pr profiles;
begin
  select * into pr from profiles where id = p_user;
  if not found then return; end if;
  if (p_kind = 'game_start' and not pr.notify_game_start)
     or (p_kind = 'final' and not pr.notify_final)
     or (p_kind = 'lead_change' and not pr.notify_lead_change)
     or (p_kind = 'pick_result' and not pr.notify_pick_result)
     or (p_kind = 'group' and not pr.notify_group)
     or (p_kind = 'play' and not pr.notify_plays)
     or (p_kind = 'chat' and not pr.notify_chat)
     or (p_kind = 'news' and not pr.notify_news)
     or (p_kind = 'injury' and not pr.notify_injuries)
     or (p_kind in ('reminder', 'schedule') and not pr.notify_reminder)
     or (p_kind = 'score' and not pr.notify_scores) then
    return;
  end if;
  insert into notifications (user_id, kind, title, body, data, dedupe_key)
  values (p_user, p_kind, p_title, p_body, coalesce(p_data, '{}'::jsonb), p_dedupe)
  on conflict do nothing;
end $$;
revoke execute on function public.enqueue_notification(uuid, text, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.enqueue_notification(uuid, text, text, text, jsonb, text) to service_role;

-- ---------------------------------------------------------------------
-- Textos
-- ---------------------------------------------------------------------
-- 'sáb 9 ene · 2:30 pm' en la zona del usuario
create or replace function public.when_es(p_ts timestamptz, p_offset int) returns text
language sql immutable set search_path = public as $$
  select (array['dom','lun','mar','mié','jue','vie','sáb'])[extract(dow from t)::int + 1] || ' ' || extract(day from t)::int || ' '
         || (array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'])[extract(month from t)::int]
         || ' · ' || to_char(t, 'FMHH12:MI') || case when extract(hour from t) < 12 then ' am' else ' pm' end
  from (select (p_ts at time zone 'UTC') + make_interval(mins => coalesce(p_offset, -420)) as t) x;
$$;

-- 'Top 5th' → 'Alta 5ª'
create or replace function public.inning_es(p text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
    '^Top', 'Alta', 'i'), '^(Bottom|Bot)', 'Baja', 'i'), '^(Middle|Mid)', 'Media', 'i'), '^End', 'Fin', 'i'), '(\d+)(st|nd|rd|th)\M', '\1ª', 'gi');
$$;

-- Nombre de una competencia: 'DAL vs WSH', o 'Abu Dhabi Grand Prix · Carrera'
create or replace function public.competition_name(p_competition uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when l.kind = 'racing' and c.label is not null then e.name || ' · ' || case c.label
           when 'Race' then 'Carrera' when 'Qual' then 'Clasificación' when 'SR' then 'Sprint' when 'SS' then 'Clasificación sprint'
           else regexp_replace(c.label, '^FP', 'Práctica ') end
         else coalesce(nullif(competition_title(c.id), ''), e.name) end
  from competitions c join events e on e.id = c.event_id join leagues l on l.id = c.league_id
  where c.id = p_competition;
$$;

-- Marcador. En carreras, el podio (antes salían los 22 pilotos)
create or replace function public.competition_scoreline(p_competition uuid) returns text
language sql stable security definer set search_path = public as $$
  with x as (
    select coalesce(t.abbreviation, a.short_name, a.display_name) as n, c.score, c.home_away, c.order_index, count(*) over () as total
    from competitors c
    left join teams t on t.id = c.team_id
    left join athletes a on a.id = c.athlete_id
    where c.competition_id = p_competition)
  select case when max(total) > 2
    then string_agg(case order_index when 1 then '🥇 ' when 2 then '🥈 ' else '🥉 ' end || n, ' · ' order by order_index) filter (where order_index between 1 and 3)
    else string_agg(n || ' ' || coalesce(trim_scale(score)::text, '-'), ' · '
                    order by case home_away when 'away' then 0 when 'home' then 1 else 2 end, order_index) end
  from x;
$$;

-- En carreras: ' · S. Pérez: 12º' de los pilotos que sigue el usuario y no subieron al podio
create or replace function public.favorite_places(p_competition uuid, p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(string_agg(' · ' || coalesce(a.short_name, a.display_name) || ': ' || c.order_index || 'º', '' order by c.order_index), '')
  from competitors c join athletes a on a.id = c.athlete_id
  join favorites f on f.athlete_id = c.athlete_id and f.user_id = p_user
  where c.competition_id = p_competition and c.order_index > 3
    and (select count(*) from competitors x where x.competition_id = p_competition) > 2;
$$;
revoke execute on function public.favorite_places(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Inicio, cambio de líder, cancelado/pospuesto y final
-- ---------------------------------------------------------------------
create or replace function public.on_competition_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  aud record;
  v_title text := competition_name(new.id);
  v_route jsonb := jsonb_build_object('route', '/event/' || new.event_id, 'competitionId', new.id);
  v_kind sport_kind;
  v_leader text;
begin
  -- 1) Comenzó
  if new.status = 'live' and old.status is distinct from 'live' and old.status <> 'final' then
    for aud in select * from competition_audience(new.id) loop
      perform enqueue_notification(aud.user_id, 'game_start', '🔴 EN VIVO: ' || v_title,
        case when aud.has_pick then 'Tu pick está en juego. ¡Síguelo en vivo!' else 'Ya comenzó. Toca para ver el marcador.' end,
        v_route, 'start:' || new.id);
    end loop;
  end if;

  -- 2) Cambio de líder en momentos clave (último cuarto / últimas entradas): mis picks y mis favoritos
  if new.status = 'live' and new.leader_competitor_id is not null
     and old.leader_competitor_id is not null
     and new.leader_competitor_id is distinct from old.leader_competitor_id then
    select kind into v_kind from leagues where id = new.league_id;
    if v_kind = 'team' and (
         (new.league_id in ('nfl', 'nba') and coalesce(new.period, 0) >= 4)
      or (new.league_id = 'mlb' and coalesce(new.period, 0) >= 7)) then
      select coalesce(t.display_name, a.display_name) into v_leader
      from competitors c left join teams t on t.id = c.team_id left join athletes a on a.id = c.athlete_id
      where c.id = new.leader_competitor_id;
      for aud in select * from competition_audience(new.id) loop
        perform enqueue_notification(aud.user_id, 'lead_change', '⚡ Cambio de líder: ' || v_title,
          v_leader || ' toma la ventaja · ' || competition_scoreline(new.id) || coalesce(' (' || nullif(inning_es(new.status_detail), '') || ')', ''),
          v_route, 'lead:' || new.id || ':' || new.leader_competitor_id || ':' || coalesce(new.status_detail, ''));
      end loop;
    end if;
  end if;

  -- 3) Pospuesto
  if new.status = 'postponed' and old.status not in ('postponed', 'final', 'canceled') and new.starts_at > now() - interval '12 hours' then
    for aud in select * from competition_audience(new.id) loop
      perform enqueue_notification(aud.user_id, 'schedule', '⛔ Pospuesto: ' || v_title,
        'Te aviso cuando tenga nueva fecha.', v_route, 'ppd:' || new.id || ':' || new.starts_at::date);
    end loop;
  end if;

  -- 4) Final → calificar picks y notificar
  if new.status in ('final', 'canceled') and old.status is distinct from new.status then
    -- peleas viejas que se cierran por limpieza (canceladas): se califican, pero sin aviso
    for aud in select * from competition_audience(new.id)
               where not has_pick and (new.status = 'final' or new.starts_at > now() - interval '12 hours') loop
      if new.status = 'canceled' then
        perform enqueue_notification(aud.user_id, 'schedule', '🚫 Cancelado: ' || v_title, 'Ya no se va a disputar.', v_route, 'cancel:' || new.id);
      else
        perform enqueue_notification(aud.user_id, 'final', '🏁 Final: ' || v_title,
          coalesce(competition_scoreline(new.id), '') || favorite_places(new.id, aud.user_id) ||
            case when new.result_method is not null then ' · ' || new.result_method ||
              coalesce(' R' || new.result_round, '') else '' end,
          v_route, 'final:' || new.id);
      end if;
    end loop;
    perform grade_competition(new.id);
  end if;

  return null;
end $$;

-- ---------------------------------------------------------------------
-- Cambio de horario (en peleas no: la hora de cada una es solo estimada)
-- ---------------------------------------------------------------------
create or replace function public.on_time_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  aud record;
begin
  if abs(extract(epoch from new.starts_at - old.starts_at)) < 1200
     or new.starts_at not between now() and now() + interval '10 days'
     or (select kind from leagues where id = new.league_id) = 'combat' then return null; end if;
  for aud in select a.user_id, p.utc_offset_minutes from competition_audience(new.id) a join profiles p on p.id = a.user_id loop
    perform enqueue_notification(aud.user_id, 'schedule', '🕒 Nuevo horario: ' || competition_name(new.id),
      when_es(new.starts_at, aud.utc_offset_minutes), jsonb_build_object('route', '/event/' || new.event_id, 'competitionId', new.id),
      'time:' || new.id || ':' || extract(epoch from new.starts_at)::bigint);
  end loop;
  return null;
end $$;
drop trigger if exists competitions_time_change on public.competitions;
create trigger competitions_time_change after update of starts_at on public.competitions for each row
when (old.starts_at is distinct from new.starts_at and new.status = 'scheduled') execute function public.on_time_change();

-- ---------------------------------------------------------------------
-- NBA: al terminar cada cuarto · MLB: cada vez que alguien anota
-- ---------------------------------------------------------------------
create or replace function public.on_quarter_end() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  aud record;
  v_tied boolean;
  v_what text;
begin
  select count(distinct score) = 1 into v_tied from competitors where competition_id = new.id;
  v_what := case
    when new.status_detail ~* '^half' then 'Medio tiempo'
    when new.period = 1 then 'Fin del 1er cuarto'
    when new.period = 3 then 'Fin del 3er cuarto'
    when new.period >= 4 and v_tied then '¡Hay tiempo extra!'
  end;
  if v_what is null then return null; end if;
  for aud in select * from competition_audience(new.id) loop
    perform enqueue_notification(aud.user_id, 'score', '🏀 ' || v_what || ': ' || competition_name(new.id), competition_scoreline(new.id),
      jsonb_build_object('route', '/event/' || new.event_id, 'competitionId', new.id), 'quarter:' || new.id || ':' || new.period);
  end loop;
  return null;
end $$;
drop trigger if exists competitions_quarter_end on public.competitions;
create trigger competitions_quarter_end after update of status_detail on public.competitions for each row
when (new.league_id = 'nba' and new.status = 'live' and old.status_detail is distinct from new.status_detail and new.status_detail ~* '^(end of|half)')
execute function public.on_quarter_end();

create or replace function public.on_run_scored() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  comp competitions;
  aud record;
  v_runs int := (new.score - coalesce(old.score, 0))::int;
begin
  select * into comp from competitions where id = new.competition_id;
  if comp.league_id <> 'mlb' or comp.status <> 'live' then return null; end if;
  for aud in select * from competition_audience(comp.id) loop
    perform enqueue_notification(aud.user_id, 'score',
      '⚾ ¡' || case when v_runs = 1 then 'Carrera' else v_runs || ' carreras' end || ' de ' || (select coalesce(abbreviation, display_name) from teams where id = new.team_id) || '!',
      competition_scoreline(comp.id) || coalesce(' · ' || nullif(inning_es(comp.status_detail), ''), ''),
      jsonb_build_object('route', '/event/' || comp.event_id, 'competitionId', comp.id), 'run:' || new.id || ':' || trim_scale(new.score));
  end loop;
  return null;
end $$;
drop trigger if exists competitors_run_scored on public.competitors;
create trigger competitors_run_scored after update of score on public.competitors for each row
when (new.team_id is not null and new.score > coalesce(old.score, 0)) execute function public.on_run_scored();

-- ---------------------------------------------------------------------
-- Recordatorio: juega un favorito en una hora (sin las prácticas de F1)
-- ---------------------------------------------------------------------
create or replace function public.notify_upcoming() returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select distinct c.id, c.event_id, c.starts_at, f.user_id, p.utc_offset_minutes, v.name as venue
    from competitions c
    join competitors k on k.competition_id = c.id
    join favorites f on f.team_id = k.team_id or f.athlete_id = k.athlete_id
    join profiles p on p.id = f.user_id and p.notify_favorites and p.notify_reminder
    join events e on e.id = c.event_id
    left join venues v on v.id = e.venue_id
    where c.status = 'scheduled' and c.starts_at between now() + interval '15 minutes' and now() + interval '61 minutes'
      and coalesce(c.label, '') !~ '^FP'
  loop
    perform enqueue_notification(r.user_id, 'reminder',
      '⏰ En ' || case when r.starts_at > now() + interval '52 minutes' then '1 hora' else (5 * round(extract(epoch from r.starts_at - now()) / 300))::int || ' min' end || ': ' || competition_name(r.id),
      when_es(r.starts_at, r.utc_offset_minutes) || coalesce(' · ' || r.venue, ''),
      jsonb_build_object('route', '/event/' || r.event_id, 'competitionId', r.id), 'soon:' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.notify_upcoming() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Grupos: campeón de la semana (martes) y quiniela de playoffs por cerrar
-- ---------------------------------------------------------------------
create or replace function public.notify_week_champions(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_week date := pick_week(p_now) - 7;
  g record;
  m record;
  n int := 0;
begin
  for g in
    with t as (
      select p.group_id, p.user_id, sum(p.points) as pts, count(*) filter (where p.status = 'won') as won, count(*) filter (where p.status = 'lost') as lost
      from picks p join competitions c on c.id = p.competition_id
      where p.status <> 'pending' and c.starts_at between p_now - interval '16 days' and p_now and pick_week(c.starts_at) = v_week
      group by 1, 2),
    r as (select *, rank() over (partition by group_id order by pts desc, won desc, lost) as pos from t)
    select gr.id, gr.name, string_agg(coalesce(pr.display_name, pr.username, 'Alguien'), ' y ' order by pr.display_name) as who,
           array_agg(r.user_id) as winners, max(r.pts) as pts, max(r.won) as won, max(r.lost) as lost
    from r join groups gr on gr.id = r.group_id join profiles pr on pr.id = r.user_id
    where r.pos = 1 and r.pts > 0
    group by gr.id, gr.name
  loop
    for m in select user_id from group_members where group_id = g.id loop
      perform enqueue_notification(m.user_id, 'group',
        case when m.user_id = any (g.winners) then '👑 ¡Ganaste la semana en ' || g.name || '!' else '👑 Campeón de la semana en ' || g.name end,
        g.who || ' · ' || trim_scale(g.pts) || ' pts (' || g.won || '-' || g.lost || ')',
        jsonb_build_object('route', '/group/' || g.id), 'champ:' || g.id || ':' || v_week);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.notify_week_champions(timestamptz) from public, anon, authenticated;

create or replace function public.notify_bracket_closing() returns int
language plpgsql security definer set search_path = public as $$
declare
  v_season int;
  v_start timestamptz;
  v_day boolean;
  m record;
  n int := 0;
begin
  select season_year, min(starts_at) into v_season, v_start from events
  where league_id = 'nfl' and season_type = 3 and season_year >= extract(year from now() - interval '6 months')::int
  group by season_year order by season_year limit 1;
  if v_start is null or v_start not between now() and now() + interval '3 days' then return 0; end if;
  v_day := v_start < now() + interval '24 hours';
  for m in
    select gm.user_id, g.id, g.name, p.utc_offset_minutes from group_members gm
    join groups g on g.id = gm.group_id join profiles p on p.id = gm.user_id
    where (coalesce(cardinality(g.leagues), 0) = 0 or 'nfl' = any (g.leagues))
      and not exists (select 1 from group_brackets b where b.group_id = g.id and b.user_id = gm.user_id and b.season = v_season)
  loop
    perform enqueue_notification(m.user_id, 'group',
      case when v_day then '⏳ Último día para tu quiniela' else '🏆 Llena tu quiniela de playoffs' end,
      m.name || ' · cierra ' || when_es(v_start, m.utc_offset_minutes),
      jsonb_build_object('route', '/group/bracket?id=' || m.id), 'bracket:' || m.id || ':' || v_season || case when v_day then ':1' else ':3' end);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.notify_bracket_closing() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Horarios (UTC). Noticias y lesiones: cada 10 min de 7 am a 11 pm UTC-7, para no despertar a nadie.
-- ---------------------------------------------------------------------
select cron.schedule('sync-news', '*/10 14-23,0-5 * * *',
  $$ select public.call_edge_function('sync-news') where exists (select 1 from public.favorites) $$);
select cron.schedule('notify-upcoming', '*/5 * * * *', $$ select public.notify_upcoming() $$);
select cron.schedule('notify-week-champions', '4 16 * * 2', $$ select public.notify_week_champions() $$);
select cron.schedule('notify-bracket-closing', '12 15-23,0-4 * * *', $$ select public.notify_bracket_closing() $$);
