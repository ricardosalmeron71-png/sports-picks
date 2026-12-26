-- Más competencia en los grupos: pick de confianza (vale doble) y quiniela de playoffs.
-- Se puede correr más de una vez sin problema.

-- ---------------------------------------------------------------------
-- 1) Pick de confianza: uno por semana (martes a lunes, hora UTC-7) en cada grupo
-- ---------------------------------------------------------------------
alter table public.picks add column if not exists is_lock boolean not null default false;
alter table public.picks add column if not exists lock_week date;

create or replace function public.pick_week(p_ts timestamptz) returns date
language sql immutable set search_path = public as $$
  -- se resta un día para que la semana empiece en martes: así el lunes por la noche de NFL cuenta en su semana
  select (date_trunc('week', (p_ts at time zone 'UTC') - interval '7 hours' - interval '1 day') + interval '1 day')::date;
$$;

create or replace function public.set_pick_lock() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  new.lock_week := null;
  if new.is_lock then
    if new.pick_type <> 'winner' then raise exception 'El pick de confianza solo aplica al ganador'; end if;
    select pick_week(starts_at) into new.lock_week from competitions where id = new.competition_id;
    if exists (select 1 from picks where group_id = new.group_id and user_id = new.user_id and is_lock and lock_week = new.lock_week) then
      raise exception 'Ya usaste tu pick de confianza de esta semana ⭐';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists picks_set_lock on public.picks;
create trigger picks_set_lock before insert on public.picks for each row execute function public.set_pick_lock();
create unique index if not exists picks_one_lock_uq on public.picks(group_id, user_id, lock_week) where is_lock;
grant insert (is_lock) on public.picks to authenticated;

-- Misma calificación de siempre, pero el pick de confianza cuenta doble
create or replace function public.grade_competition(p_competition uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  comp competitions;
  pk record;
  sel competitors;
  opp competitors;
  total_score numeric;
  any_winner boolean;
  v_status pick_status;
  v_points numeric;
  v_scoring jsonb;
  v_base numeric;
  v_method text;
  n int := 0;
begin
  select * into comp from competitions where id = p_competition;
  if comp.status not in ('final', 'canceled', 'postponed') then return 0; end if;

  select bool_or(is_winner) into any_winner from competitors where competition_id = p_competition;
  select sum(score) into total_score from competitors where competition_id = p_competition;
  v_method := case
    when comp.result_method ilike '%ko%' then 'KO/TKO'
    when comp.result_method ilike '%sub%' then 'Submission'
    when comp.result_method ilike '%dec%' then 'Decision'
    else null end;

  for pk in
    select p.*, g.scoring from picks p join groups g on g.id = p.group_id
    where p.competition_id = p_competition and p.status = 'pending'
  loop
    v_status := 'void';
    sel := null; opp := null;
    if pk.selection_competitor_id is not null then
      select * into sel from competitors where id = pk.selection_competitor_id;
      select * into opp from competitors where competition_id = p_competition and id <> sel.id
        order by order_index limit 1;
    end if;

    if comp.status = 'canceled' then
      v_status := 'void';
    elsif comp.status = 'postponed' then
      continue;  -- se califica cuando se juegue
    elsif pk.pick_type = 'winner' then
      if coalesce(any_winner, false) then
        v_status := case when sel.is_winner then 'won' else 'lost' end;
      elsif sel.score is not null and opp.score is not null then
        v_status := case when sel.score > opp.score then 'won'
                         when sel.score < opp.score then 'lost' else 'push' end;
      else
        v_status := 'push';  -- empate / sin decisión
      end if;
    elsif pk.pick_type = 'spread' then
      if sel.score is null or opp.score is null then v_status := 'void';
      else
        v_status := case when sel.score + pk.line > opp.score then 'won'
                         when sel.score + pk.line < opp.score then 'lost' else 'push' end;
      end if;
    elsif pk.pick_type = 'total' then
      if total_score is null then v_status := 'void';
      elsif total_score = pk.line then v_status := 'push';
      elsif (pk.selection_value = 'over') = (total_score > pk.line) then v_status := 'won';
      else v_status := 'lost';
      end if;
    elsif pk.pick_type = 'method' then
      if not coalesce(sel.is_winner, false) then
        v_status := case when coalesce(any_winner, false) then 'lost' else 'push' end;
      elsif v_method is null then v_status := 'void';
      else v_status := case when v_method = pk.selection_value then 'won' else 'lost' end;
      end if;
    elsif pk.pick_type = 'podium' then
      v_status := case when sel.order_index between 1 and 3 then 'won' else 'lost' end;
    end if;

    v_scoring := pk.scoring;
    if v_scoring->>'mode' = 'units' then
      v_points := case v_status
        when 'won' then round(american_to_profit(pk.odds_price) * coalesce(pk.confidence, 1), 2)
        when 'lost' then -1 * coalesce(pk.confidence, 1)
        else 0 end;
    else
      v_base := coalesce((v_scoring->>(pk.pick_type::text))::numeric, 1);
      v_points := case when v_status = 'won' then
        v_base + case when coalesce((v_scoring->>'underdog_bonus')::boolean, false) and pk.odds_price > 100
                      then round((pk.odds_price - 100) / 100.0, 1) else 0 end
        else 0 end;
    end if;

    -- Pick de confianza: vale doble (en modo unidades también se pierde doble)
    if pk.is_lock then v_points := v_points * 2; end if;

    update picks set status = v_status, points = v_points, graded_at = now() where id = pk.id;
    n := n + 1;

    perform enqueue_notification(
      pk.user_id, 'pick_result',
      case v_status when 'won' then '✅ ¡Pick ganador!' when 'lost' then '❌ Pick perdido'
                    when 'push' then '➖ Pick empatado (push)' else '⚪ Pick anulado' end,
      coalesce(competition_scoreline(p_competition), '') ||
        case when v_status = 'won' then ' · +' || trim_scale(v_points)::text || ' pts' else '' end,
      jsonb_build_object('route', '/event/' || comp.event_id, 'competitionId', p_competition, 'groupId', pk.group_id),
      'pick:' || pk.id);
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- 2) Quiniela de playoffs de la NFL: un cuadro por persona, grupo y temporada
-- ---------------------------------------------------------------------
create table if not exists public.group_brackets (
  group_id    uuid not null references public.groups(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  season      int  not null check (season between 2026 and 2100),
  picks       jsonb not null check (jsonb_typeof(picks) = 'object' and pg_column_size(picks) < 4000),
  tiebreak    int  not null check (tiebreak between 0 and 200),   -- puntos totales del Super Bowl
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (group_id, user_id, season)
);

-- Se cierra cuando empieza el primer juego de playoffs
create or replace function public.bracket_locked(p_season int) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(min(starts_at) <= now(), false) from events
  where league_id = 'nfl' and season_year = p_season and season_type = 3;
$$;

drop trigger if exists group_brackets_touch on public.group_brackets;
create trigger group_brackets_touch before update on public.group_brackets for each row execute function public.touch_updated_at();

alter table public.group_brackets enable row level security;
revoke all on public.group_brackets from anon, authenticated;
grant select, insert, update on public.group_brackets to authenticated;

drop policy if exists "ver quinielas" on public.group_brackets;
create policy "ver quinielas" on public.group_brackets for select to authenticated
  using (user_id = auth.uid() or (is_group_member(group_id) and bracket_locked(season)));
drop policy if exists "crear mi quiniela" on public.group_brackets;
create policy "crear mi quiniela" on public.group_brackets for insert to authenticated
  with check (user_id = auth.uid() and is_group_member(group_id) and not bracket_locked(season));
drop policy if exists "editar mi quiniela" on public.group_brackets;
create policy "editar mi quiniela" on public.group_brackets for update to authenticated
  using (user_id = auth.uid() and not bracket_locked(season))
  with check (user_id = auth.uid() and is_group_member(group_id) and not bracket_locked(season));

-- Quién ya llenó la suya (sin mostrar qué eligió hasta que se cierre)
create or replace function public.group_bracket_status(p_group uuid, p_season int)
returns table (user_id uuid, display_name text, avatar_url text, filled boolean)
language sql stable security definer set search_path = public as $$
  select m.user_id, coalesce(p.display_name, p.username), p.avatar_url,
         exists (select 1 from group_brackets b where b.group_id = m.group_id and b.user_id = m.user_id and b.season = p_season)
  from group_members m join profiles p on p.id = m.user_id
  where m.group_id = p_group and is_group_member(p_group)
  order by 2;
$$;
revoke all on function public.group_bracket_status(uuid, int) from public, anon;
grant execute on function public.group_bracket_status(uuid, int) to authenticated;
revoke all on function public.bracket_locked(int) from public, anon;
grant execute on function public.bracket_locked(int) to authenticated;
