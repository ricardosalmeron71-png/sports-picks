-- =====================================================================
-- Estado de eventos: una cartelera/Gran Premio ya terminado no debe quedarse "en vivo"
-- para siempre porque ESPN quitó una pelea (cancelada) que en la base quedó "programada".
-- =====================================================================

-- Información adicional del evento (p. ej. descripción de la función de box con la coestelar)
alter table public.events add column if not exists description text;

create or replace function public.compute_event_status(p_event uuid) returns game_status
language sql stable security definer set search_path = public as $$
  select case
    when bool_or(status = 'live') then 'live'
    when bool_and(status = 'canceled') then 'canceled'
    when bool_and(status in ('final', 'canceled')) then 'final'
    when bool_and(status = 'postponed') then 'postponed'
    -- en curso: algo ya terminó y queda algo por jugarse pronto (cartelera a la mitad, fin de semana de F1)
    when bool_or(status in ('final', 'canceled'))
         and bool_or(status in ('scheduled', 'delayed') and starts_at > now() - interval '12 hours') then 'live'
    when bool_or(status in ('final', 'canceled')) then 'final'
    else 'scheduled'
  end::game_status
  from competitions where event_id = p_event;
$$;

create or replace function public.rollup_event_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_status game_status := compute_event_status(new.event_id);
begin
  update events set status = v_status where id = new.event_id and status is distinct from v_status;
  return null;
end $$;

create or replace function public.on_competition_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  aud record;
  v_title text;
  v_route jsonb;
  v_kind sport_kind;
  v_leader text;
begin
  v_title := nullif(competition_title(new.id), '');
  if v_title is null then
    select name into v_title from events where id = new.event_id;
  end if;
  if new.label is not null and (select kind from leagues where id = new.league_id) = 'racing' then
    v_title := (select name from events where id = new.event_id) || ' · ' || new.label;
  end if;
  v_route := jsonb_build_object('route', '/event/' || new.event_id, 'competitionId', new.id);

  -- 1) Comenzó
  if new.status = 'live' and old.status is distinct from 'live' and old.status <> 'final' then
    for aud in select * from competition_audience(new.id) loop
      perform enqueue_notification(aud.user_id, 'game_start', '🔴 EN VIVO: ' || v_title,
        case when aud.has_pick then 'Tu pick está en juego. ¡Síguelo en vivo!' else 'Ya comenzó. Toca para ver el marcador.' end,
        v_route, 'start:' || new.id);
    end loop;
  end if;

  -- 2) Cambio de líder en momentos clave (último cuarto / últimas entradas)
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
      for aud in select * from competition_audience(new.id) where has_pick loop
        perform enqueue_notification(aud.user_id, 'lead_change', '⚡ Cambio de líder: ' || v_title,
          v_leader || ' toma la ventaja · ' || competition_scoreline(new.id) || ' (' || coalesce(new.status_detail, '') || ')',
          v_route, 'lead:' || new.id || ':' || new.leader_competitor_id || ':' || coalesce(new.status_detail, ''));
      end loop;
    end if;
  end if;

  -- 3) Final → calificar picks y notificar
  if new.status in ('final', 'canceled') and old.status is distinct from new.status then
    -- peleas viejas que se cierran por limpieza (canceladas): se califican, pero sin aviso de "Final"
    for aud in select * from competition_audience(new.id)
               where not has_pick and (new.status = 'final' or new.starts_at > now() - interval '12 hours') loop
      perform enqueue_notification(aud.user_id, 'final', '🏁 Final: ' || v_title,
        coalesce(competition_scoreline(new.id), '') ||
          case when new.result_method is not null then ' · ' || new.result_method ||
            coalesce(' R' || new.result_round, '') else '' end,
        v_route, 'final:' || new.id);
    end loop;
    perform grade_competition(new.id);
  end if;

  return null;
end $$;


-- Limpieza: peleas que ESPN quitó de una cartelera ya terminada → canceladas (sus picks se anulan),
-- y eventos "en vivo" sin nada en vivo → se recalculan.
create or replace function public.refresh_stale_events() returns int
language plpgsql security definer set search_path = public as $$
declare
  n int := 0;
  r record;
begin
  update competitions c set status = 'canceled', status_detail = 'Cancelada'
  from leagues l
  where l.id = c.league_id and l.kind = 'combat'
    and c.status = 'scheduled'
    and c.starts_at < now() - interval '12 hours'
    and exists (select 1 from competitions o where o.event_id = c.event_id and o.id <> c.id and o.status = 'final');
  get diagnostics n = row_count;

  for r in select id from events where status in ('live', 'scheduled', 'delayed') and starts_at < now() - interval '6 hours' loop
    update events set status = compute_event_status(r.id) where id = r.id and status is distinct from compute_event_status(r.id);
  end loop;
  return n;
end $$;
revoke execute on function public.refresh_stale_events() from public, anon, authenticated;

select cron.schedule('refresh-stale-events', '37 * * * *', $$ select public.refresh_stale_events() $$);

select public.refresh_stale_events();
