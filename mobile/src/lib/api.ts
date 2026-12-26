// Capa de datos: consultas a Supabase + caché con React Query.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";
import type {
  AppNotification, Athlete, GameEvent, AthleteHistoryRow, Competition, Group, LeaderboardRow, League, LeagueId, Odds,
  OddsHistory, PickType, Profile, SportEvent, Standing, Team, TeamFormRow, TimelineRow, UfcChampion, UfcRanking, UfcReign, UserPick,
} from "./types";
import type { GradedPick } from "./groupStats";

// Los tipos inferidos por supabase-js desde el string de select no coinciden 1:1 con
// nuestros tipos de dominio (relaciones 1:1 se infieren como arreglos), así que se tipa aquí.
const unwrap = <T>({ data, error }: { data: unknown; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data as T;
};

// Selección estándar de un evento con todo lo necesario para pintar tarjetas
export const EVENT_SELECT = `
  id, external_id, league_id, name, short_name, starts_at, status, season_year, season_type, week, broadcasts,
  venues(id, name, city, state, country, indoor),
  leagues(id, name, short_name, kind, logo_url, color, sort_order),
  competitions(
    id, event_id, league_id, label, card_segment, order_index, is_main_event, is_title_fight, starts_at, status,
    status_detail, period, clock, scheduled_rounds, result_method, result_round, result_time, situation, updated_at,
    competitors(
      id, competition_id, team_id, athlete_id, home_away, order_index, score, is_winner, record_summary, linescores, stats, leaders,
      teams(id, external_id, league_id, name, display_name, abbreviation, logo_url, color, alt_color, record_summary),
      athletes(id, league_id, display_name, short_name, headshot_url, flag_url, country, record_summary, weight_class, height, reach, stance, age)
    )
  )`;

// ---------------------------------------------------------------------
// Ligas / eventos
// ---------------------------------------------------------------------
export function useLeagues() {
  return useQuery({
    queryKey: ["leagues"],
    staleTime: 3600_000,
    queryFn: async () => unwrap<League[]>(await supabase.from("leagues").select("*").eq("active", true).order("sort_order")),
  });
}

export function useEvents(opts: { leagues?: LeagueId[]; from: string; to: string; status?: string[]; limit?: number }) {
  return useQuery({
    queryKey: ["events", opts],
    queryFn: async () => {
      let q = supabase.from("events").select(EVENT_SELECT).gte("starts_at", opts.from).lte("starts_at", opts.to)
        .order("starts_at").limit(opts.limit ?? 200);
      if (opts.leagues?.length) q = q.in("league_id", opts.leagues);
      if (opts.status?.length) q = q.in("status", opts.status);
      return sortEvents(unwrap<SportEvent[]>(await q));
    },
  });
}

export function useLiveEvents() {
  return useQuery({
    queryKey: ["events", "live"],
    refetchInterval: 60_000, // red de seguridad; los cambios llegan por Realtime
    queryFn: async () =>
      sortEvents(unwrap<SportEvent[]>(await supabase.from("events").select(EVENT_SELECT).eq("status", "live").order("starts_at"))),
  });
}

export function useEvent(id?: string) {
  return useQuery({
    queryKey: ["event", id],
    enabled: !!id,
    queryFn: async () => {
      const ev = unwrap<SportEvent>(
        await supabase.from("events").select(EVENT_SELECT.replace("situation, updated_at,", "situation, updated_at, odds(*),")).eq("id", id!).single(),
      );
      return sortEvents([ev])[0];
    },
  });
}

/** Descripción del evento (box). Consulta aparte y tolerante: si la columna aún no existe, devuelve null. */
export function useEventDescription(id?: string) {
  return useQuery({
    queryKey: ["event_description", id],
    enabled: !!id,
    staleTime: 3600_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("description").eq("id", id!).maybeSingle();
      return error ? null : ((data as { description?: string | null } | null)?.description ?? null);
    },
  });
}

export function useOddsHistory(competitionId?: string) {
  return useQuery({
    queryKey: ["odds_history", competitionId],
    enabled: !!competitionId,
    queryFn: async () =>
      unwrap<OddsHistory[]>(
        await supabase.from("odds_history").select("bookmaker, market, outcome, price, point, recorded_at")
          .eq("competition_id", competitionId!).order("recorded_at").limit(1000),
      ),
  });
}

function sortEvents(evs: SportEvent[]) {
  for (const e of evs) {
    e.competitions?.sort((a, b) => a.order_index - b.order_index);
    for (const c of e.competitions ?? []) {
      c.competitors?.sort((a, b) => {
        // visitante primero (convención de EE.UU.), luego orden
        const w = (x: typeof a) => (x.home_away === "away" ? 0 : x.home_away === "home" ? 1 : 2);
        return w(a) - w(b) || a.order_index - b.order_index;
      });
    }
  }
  return evs;
}

// ---------------------------------------------------------------------
// Equipos / atletas / clasificaciones
// ---------------------------------------------------------------------
export function useTeam(id?: string) {
  return useQuery({
    queryKey: ["team", id],
    enabled: !!id,
    queryFn: async () => unwrap<Team>(await supabase.from("teams").select("*").eq("id", id!).single()),
  });
}

export function useTeams(leagueId?: LeagueId) {
  return useQuery({
    queryKey: ["teams", leagueId],
    enabled: !!leagueId,
    staleTime: 3600_000,
    queryFn: async () => unwrap<Team[]>(await supabase.from("teams").select("*").eq("league_id", leagueId!).order("display_name")),
  });
}

export function useTeamForm(teamId?: string, limit = 10) {
  return useQuery({
    queryKey: ["team_form", teamId, limit],
    enabled: !!teamId,
    queryFn: async () => unwrap<TeamFormRow[]>(await supabase.rpc("team_form", { p_team: teamId, p_limit: limit })),
  });
}

export function useRoster(teamId?: string) {
  return useQuery({
    queryKey: ["roster", teamId],
    enabled: !!teamId,
    queryFn: async () =>
      unwrap<Athlete[]>(await supabase.from("athletes").select("*").eq("team_id", teamId!).eq("active", true).order("position").order("display_name")),
  });
}

/** Próximas competencias de un equipo o atleta */
export function useUpcomingFor(kind: "team" | "athlete", id?: string) {
  return useQuery({
    queryKey: ["upcoming", kind, id],
    enabled: !!id,
    queryFn: async () => {
      const col = kind === "team" ? "team_id" : "athlete_id";
      const rows = unwrap<{ competitions: { event_id: string; starts_at: string; status: string } }[]>(
        await supabase.from("competitors").select("competitions!inner(event_id, starts_at, status)").eq(col, id!)
          .in("competitions.status", ["scheduled", "live"]).limit(20),
      );
      const ids = [...new Set(rows.map((r) => r.competitions.event_id))];
      if (!ids.length) return [] as SportEvent[];
      return sortEvents(unwrap<SportEvent[]>(await supabase.from("events").select(EVENT_SELECT).in("id", ids).order("starts_at").limit(5)));
    },
  });
}

export function useAthlete(id?: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ["athlete", id],
    enabled: !!id,
    queryFn: async () => {
      // 1) Lo que hay en BD (rápido)
      const base = unwrap<Athlete>(
        await supabase.from("athletes").select("*, teams(id, display_name, logo_url, abbreviation, color)").eq("id", id!).single(),
      );
      // 2) Enriquecer en segundo plano (stats + gamelog desde ESPN, cacheado 12 h en el servidor)
      supabase.functions.invoke("athlete-profile", { body: { athleteId: id } }).then(({ data }) => {
        if (data?.athlete && !data.cached) qc.setQueryData(["athlete", id], { ...base, ...data.athlete, teams: base.teams });
      });
      return base;
    },
  });
}

export function useAthleteHistory(id?: string) {
  return useQuery({
    queryKey: ["athlete_history", id],
    enabled: !!id,
    queryFn: async () => unwrap<AthleteHistoryRow[]>(await supabase.rpc("athlete_history", { p_athlete: id, p_limit: 40 })),
  });
}

export function useLeagueAthletes(leagueId?: LeagueId) {
  return useQuery({
    queryKey: ["league_athletes", leagueId],
    enabled: !!leagueId,
    queryFn: async () =>
      unwrap<Athlete[]>(
        await supabase.from("athletes").select("*").eq("league_id", leagueId!).eq("active", true)
          .not("headshot_url", "is", null).order("updated_at", { ascending: false }).limit(300),
      ),
  });
}

/** Buscador de peleadores/atletas por nombre (toda la liga, no solo los primeros 300). */
export function useAthleteSearch(leagueId: LeagueId | undefined, q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: ["athlete_search", leagueId, term],
    enabled: !!leagueId && term.length >= 2,
    staleTime: 60_000,
    queryFn: async () => {
      const like = `%${term.replace(/[%_,()]/g, " ").replace(/\s+/g, "%")}%`;
      return unwrap<Athlete[]>(
        await supabase.from("athletes").select("*").eq("league_id", leagueId!)
          .or(`display_name.ilike.${like},full_name.ilike.${like},nickname.ilike.${like}`)
          .order("headshot_url", { ascending: true, nullsFirst: false }).limit(60),
      );
    },
  });
}

const ATH_MINI = "athletes(id, display_name, headshot_url, record_summary)";

/** Rankings UFC (libra por libra y por división). Fuente: Wikipedia, vía sync-ufc-rankings. */
export function useUfcRankings() {
  return useQuery({
    queryKey: ["ufc_rankings"],
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: async () =>
      unwrap<UfcRanking[]>(await supabase.from("ufc_rankings").select(`*, ${ATH_MINI}`).order("list").order("pos")),
  });
}

export function useUfcChampions() {
  return useQuery({
    queryKey: ["ufc_champions"],
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: async () =>
      unwrap<UfcChampion[]>(await supabase.from("ufc_champions").select(`*, ${ATH_MINI}`).order("sort_order")),
  });
}

export function useUfcReigns() {
  return useQuery({
    queryKey: ["ufc_title_reigns"],
    staleTime: 30 * 60_000,
    retry: 1,
    queryFn: async () =>
      unwrap<UfcReign[]>(await supabase.from("ufc_title_reigns").select(`*, ${ATH_MINI}`).order("division_slug").order("seq")),
  });
}

/** Títulos que ha tenido un peleador (para su ficha). */
export function useAthleteTitles(athleteId?: string) {
  return useQuery({
    queryKey: ["athlete_titles", athleteId],
    enabled: !!athleteId,
    retry: 0,
    queryFn: async () => {
      const r = await supabase.from("ufc_title_reigns").select("*").eq("athlete_id", athleteId!).order("won_on");
      return r.error ? [] : (r.data as UfcReign[]);
    },
  });
}

export function useStandings(leagueId?: LeagueId) {
  return useQuery({
    queryKey: ["standings", leagueId],
    enabled: !!leagueId,
    queryFn: async () => {
      const rows = unwrap<Standing[]>(
        await supabase.from("standings")
          .select("*, teams(id, display_name, abbreviation, logo_url, color), athletes(id, display_name, headshot_url, flag_url)")
          .eq("league_id", leagueId!).order("season_year", { ascending: false }).order("rank"),
      );
      const season = rows[0]?.season_year;
      return rows.filter((r) => r.season_year === season);
    },
  });
}

export function useHeadToHead(a?: string, b?: string) {
  return useQuery({
    queryKey: ["h2h", a, b],
    enabled: !!a && !!b,
    queryFn: async () =>
      unwrap<{ competition_id: string; event_id: string; starts_at: string; a_score: number | null; b_score: number | null; winner: "a" | "b" | "draw"; method: string | null }[]>(
        await supabase.rpc("head_to_head", { p_a: a, p_b: b, p_limit: 20 }),
      ),
  });
}

export async function searchAll(q: string) {
  const term = `%${q.trim()}%`;
  const [teams, athletes] = await Promise.all([
    supabase.from("teams").select("id, league_id, display_name, abbreviation, logo_url, color").ilike("display_name", term).limit(15),
    supabase.from("athletes").select("id, league_id, display_name, headshot_url, position, weight_class, record_summary, teams(abbreviation, logo_url)")
      .ilike("display_name", term).limit(25),
  ]);
  return { teams: (teams.data ?? []) as Partial<Team>[], athletes: (athletes.data ?? []) as unknown as Partial<Athlete>[] };
}

// ---------------------------------------------------------------------
// Grupos / picks
// ---------------------------------------------------------------------
export function useMyGroups(userId?: string) {
  return useQuery({
    queryKey: ["groups", userId],
    enabled: !!userId,
    queryFn: async () => {
      const rows = unwrap<{ role: string; groups: Group }[]>(
        await supabase.from("group_members").select("role, groups(*)").eq("user_id", userId!),
      );
      return rows.map((r) => ({ ...r.groups, role: r.role }));
    },
  });
}

export function useGroup(id?: string) {
  return useQuery({
    queryKey: ["group", id],
    enabled: !!id,
    queryFn: async () => unwrap<Group>(await supabase.from("groups").select("*").eq("id", id!).single()),
  });
}

export function useLeaderboard(groupId?: string) {
  return useQuery({
    queryKey: ["leaderboard", groupId],
    enabled: !!groupId,
    queryFn: async () => unwrap<LeaderboardRow[]>(await supabase.from("group_leaderboard").select("*").eq("group_id", groupId!).order("rank")),
  });
}

export function useTimeline(groupId?: string, days = 30) {
  return useQuery({
    queryKey: ["timeline", groupId, days],
    enabled: !!groupId,
    queryFn: async () => unwrap<TimelineRow[]>(await supabase.rpc("group_points_timeline", { p_group: groupId, p_days: days })),
  });
}

export type PickWithContext = UserPick & {
  competitions: Pick<Competition, "id" | "event_id" | "league_id" | "starts_at" | "status" | "status_detail" | "label"> & {
    competitors: { id: string; score: number | null; is_winner: boolean | null; home_away: string | null; teams: { abbreviation: string | null; logo_url: string | null } | null; athletes: { short_name: string | null; display_name: string; headshot_url: string | null } | null }[];
  };
};

export function useGroupPicks(groupId?: string) {
  return useQuery({
    queryKey: ["group_picks", groupId],
    enabled: !!groupId,
    queryFn: async () =>
      unwrap<PickWithContext[]>(
        await supabase.from("picks").select(`*, profiles(display_name, username, avatar_url),
          competitions(id, event_id, league_id, starts_at, status, status_detail, label,
            competitors(id, score, is_winner, home_away, teams(abbreviation, logo_url), athletes(short_name, display_name, headshot_url)))`)
          .eq("group_id", groupId!).order("created_at", { ascending: false }).limit(200),
      ),
  });
}

export function usePicksForEvent(eventId?: string, competitionIds: string[] = []) {
  return useQuery({
    queryKey: ["event_picks", eventId, competitionIds.join(",")],
    enabled: !!eventId && competitionIds.length > 0,
    queryFn: async () =>
      unwrap<UserPick[]>(
        await supabase.from("picks").select("*, profiles(display_name, username, avatar_url)").in("competition_id", competitionIds),
      ),
  });
}

export function useMyActivePicks(userId?: string) {
  return useQuery({
    queryKey: ["my_active_picks", userId],
    enabled: !!userId,
    queryFn: async () =>
      unwrap<PickWithContext[]>(
        await supabase.from("picks").select(`*, competitions!inner(id, event_id, league_id, starts_at, status, status_detail, label,
            competitors(id, score, is_winner, home_away, teams(abbreviation, logo_url), athletes(short_name, display_name, headshot_url)))`)
          .eq("user_id", userId!).in("competitions.status", ["live", "scheduled"]).order("created_at", { ascending: false }).limit(50),
      ),
  });
}

export function useConsensus(competitionId?: string, groupId?: string) {
  return useQuery({
    queryKey: ["consensus", competitionId, groupId],
    enabled: !!competitionId,
    queryFn: async () =>
      unwrap<{ pick_type: PickType; selection_competitor_id: string | null; selection_value: string | null; votes: number; pct: number }[]>(
        await supabase.rpc("pick_consensus", { p_competition: competitionId, p_group: groupId ?? null }),
      ),
  });
}

export interface PickInput {
  group_id: string;
  competition_id: string;
  pick_type: PickType;
  selection_competitor_id?: string | null;
  selection_value?: string | null;
  line?: number | null;
  odds_price?: number | null;
  confidence?: number | null;
  is_lock?: boolean;
}

export interface SaveResult {
  ok: number;
  failed: { competition_id: string; message: string }[];
}

/** Los picks son definitivos: solo se insertan (la base de datos no permite editar ni borrar). */
export function useSavePicks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (picks: PickInput[]): Promise<SaveResult> => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Inicia sesión");
      const result: SaveResult = { ok: 0, failed: [] };
      for (const p of picks) {
        const { error } = await supabase.from("picks").insert({ ...p, user_id: user.id });
        if (!error) result.ok++;
        else result.failed.push({ competition_id: p.competition_id, message: error.code === "23505" ? "Ya habías guardado este pick." : error.message });
      }
      return result;
    },
    onSettled: () => {
      for (const key of ["event_picks", "group_picks", "my_active_picks", "my_picks", "my_locks", "consensus", "leaderboard"]) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Mis picks de ganador en un grupo para un conjunto de juegos */
export function useMyPicks(groupId?: string, userId?: string, competitionIds: string[] = []) {
  return useQuery({
    queryKey: ["my_picks", groupId, userId, competitionIds.join(",")],
    enabled: !!groupId && !!userId && competitionIds.length > 0,
    queryFn: async () =>
      unwrap<{ id: string; competition_id: string; selection_competitor_id: string | null; status: string; points: number; is_lock?: boolean }[]>(
        await supabase.from("picks").select("*")
          .eq("group_id", groupId!).eq("user_id", userId!).eq("pick_type", "winner").in("competition_id", competitionIds),
      ),
  });
}

/** Semanas en las que ya usé mi pick de confianza. `null` = la base todavía no tiene esta función. */
export function useMyLocks(groupId?: string, userId?: string) {
  return useQuery({
    queryKey: ["my_locks", groupId, userId],
    enabled: !!groupId && !!userId,
    queryFn: async () => {
      const { data, error } = await supabase.from("picks").select("lock_week").eq("group_id", groupId!).eq("user_id", userId!).eq("is_lock", true);
      if (error?.code === "42703" || error?.code === "PGRST204") return null;
      if (error) throw error;
      return data.map((r) => String(r.lock_week));
    },
  });
}

/** Todos los picks calificados del grupo (para la tabla semanal, rachas e insignias). */
export function useGradedPicks(groupId?: string) {
  return useQuery({
    queryKey: ["group_graded", groupId],
    enabled: !!groupId,
    queryFn: async () => {
      const out: GradedPick[] = [];
      for (let from = 0; ; from += 1000) {
        const rows = unwrap<(Omit<GradedPick, "starts_at"> & { competitions: { starts_at: string } })[]>(
          await supabase.from("picks").select("*, competitions(starts_at)").eq("group_id", groupId!).neq("status", "pending").order("id").range(from, from + 999),
        );
        out.push(...rows.map((r) => ({ user_id: r.user_id, status: r.status, points: Number(r.points), odds_price: r.odds_price, is_lock: r.is_lock, starts_at: r.competitions.starts_at })));
        if (rows.length < 1000) return out;
      }
    },
  });
}

// ---------------------------------------------------------------------
// Quiniela de playoffs
// ---------------------------------------------------------------------
export interface GroupBracket { user_id: string; picks: unknown; tiebreak: number; updated_at: string }
export interface BracketMember { user_id: string; display_name: string; avatar_url: string | null; filled: boolean }

const missing = (e: { code?: string } | null) => !!e && ["42P01", "42883", "PGRST202", "PGRST205"].includes(e.code ?? "");

/** Cuadros visibles del grupo y quién ya llenó el suyo. `null` = la base todavía no tiene esta función. */
export function useGroupBrackets(groupId?: string, season?: number) {
  return useQuery({
    queryKey: ["brackets", groupId, season],
    enabled: !!groupId && !!season,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const [b, m, l] = await Promise.all([
        supabase.from("group_brackets").select("user_id, picks, tiebreak, updated_at").eq("group_id", groupId!).eq("season", season!),
        supabase.rpc("group_bracket_status", { p_group: groupId, p_season: season }),
        supabase.rpc("bracket_locked", { p_season: season }),
      ]);
      if (missing(b.error) || missing(m.error) || missing(l.error)) return null;
      return { brackets: unwrap<GroupBracket[]>(b), members: unwrap<BracketMember[]>(m), locked: !!unwrap<boolean>(l) };
    },
  });
}

export function useSaveBracket(groupId?: string, season?: number, userId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { picks: unknown; tiebreak: number }) => {
      const { error } = await supabase.from("group_brackets").upsert({ group_id: groupId, user_id: userId, season, ...v });
      if (error) throw new Error(error.code === "42501" ? "Los playoffs ya empezaron: la quiniela está cerrada 🔒" : error.message);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["brackets", groupId, season] }),
  });
}

/** Mejor momio de ganador por competidor (para mostrarlo en los botones de pick) */
export function useBestMoneylines(competitionIds: string[] = []) {
  return useQuery({
    queryKey: ["moneylines", competitionIds.join(",")],
    enabled: competitionIds.length > 0,
    queryFn: async () => {
      const rows = unwrap<{ competitor_id: string | null; price: number }[]>(
        await supabase.from("odds").select("competitor_id, price").eq("market", "h2h").in("competition_id", competitionIds),
      );
      const best = new Map<string, number>();
      for (const r of rows) if (r.competitor_id && (!best.has(r.competitor_id) || r.price > best.get(r.competitor_id)!)) best.set(r.competitor_id, r.price);
      return best;
    },
  });
}

export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createGroup,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["groups"] }),
  });
}

export function useJoinGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: joinGroup,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["groups"] }),
  });
}

export async function createGroup(input: { name: string; description?: string; leagues: LeagueId[]; scoring: Group["scoring"]; ownerId: string }) {
  return unwrap<Group>(
    await supabase.from("groups").insert({
      name: input.name, description: input.description ?? null, leagues: input.leagues, scoring: input.scoring, owner_id: input.ownerId,
    }).select().single(),
  );
}

export async function joinGroup(code: string) {
  return unwrap<string>(await supabase.rpc("join_group", { p_invite_code: code }));
}

export function useGroupMessages(groupId?: string) {
  return useQuery({
    queryKey: ["group_messages", groupId],
    enabled: !!groupId,
    queryFn: async () =>
      unwrap<{ id: number; user_id: string; body: string; created_at: string; profiles: { display_name: string | null; avatar_url: string | null } | null }[]>(
        await supabase.from("group_messages").select("*, profiles(display_name, avatar_url)").eq("group_id", groupId!)
          .order("created_at", { ascending: false }).limit(100),
      ),
  });
}

// ---------------------------------------------------------------------
// Perfil / favoritos / notificaciones
// ---------------------------------------------------------------------
export function useProfile(userId?: string) {
  return useQuery({
    queryKey: ["profile", userId],
    enabled: !!userId,
    queryFn: async () => unwrap<Profile>(await supabase.from("profiles").select("*").eq("id", userId!).single()),
  });
}

export function useUpdateProfile(userId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Profile>) => unwrap(await supabase.from("profiles").update(patch).eq("id", userId!).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile", userId] }),
  });
}

export function useMyStats(userId?: string) {
  return useQuery({
    queryKey: ["my_stats", userId],
    enabled: !!userId,
    queryFn: async () =>
      unwrap<{ league_id: LeagueId; wins: number; losses: number; pushes: number; points: number; win_pct: number | null }[]>(
        await supabase.rpc("user_pick_stats", { p_user: userId }),
      ),
  });
}

export function useFavorites(userId?: string) {
  return useQuery({
    queryKey: ["favorites", userId],
    enabled: !!userId,
    queryFn: async () =>
      unwrap<{ team_id: string | null; athlete_id: string | null; league_id: string | null }[]>(
        await supabase.from("favorites").select("team_id, athlete_id, league_id").eq("user_id", userId!),
      ),
  });
}

export interface FavoriteItem { kind: "team" | "athlete"; id: string; league_id: LeagueId; name: string; image: string | null }

/** Equipos y deportistas que sigo, con foto, y sus próximos juegos (incluye los de hoy). */
export function useMyFavorites(userId?: string) {
  return useQuery({
    queryKey: ["favorites", userId, "full"],
    enabled: !!userId,
    refetchInterval: 60_000,
    queryFn: async () => {
      type T = { id: string; league_id: LeagueId; name: string; display_name: string; logo_url: string | null };
      type A = { id: string; league_id: LeagueId; display_name: string; headshot_url: string | null };
      const favs = unwrap<{ teams: T | null; athletes: A | null }[]>(
        await supabase.from("favorites").select("teams(id, league_id, name, display_name, logo_url), athletes(id, league_id, display_name, headshot_url)").eq("user_id", userId!).order("created_at"),
      );
      const items = favs.flatMap((f): FavoriteItem[] =>
        f.teams ? [{ kind: "team", id: f.teams.id, league_id: f.teams.league_id, name: f.teams.name || f.teams.display_name, image: f.teams.logo_url }]
        : f.athletes ? [{ kind: "athlete", id: f.athletes.id, league_id: f.athletes.league_id, name: f.athletes.display_name, image: f.athletes.headshot_url }] : []);
      if (!items.length) return { items, events: [] as SportEvent[] };
      const ids = (k: FavoriteItem["kind"]) => items.filter((i) => i.kind === k).map((i) => i.id);
      const parts = [ids("team").length ? `team_id.in.(${ids("team").join(",")})` : "", ids("athlete").length ? `athlete_id.in.(${ids("athlete").join(",")})` : ""].filter(Boolean);
      const now = Date.now();
      const rows = unwrap<{ competitions: { event_id: string; starts_at: string } }[]>(
        await supabase.from("competitors").select("competitions!inner(event_id, starts_at)").or(parts.join(","))
          .gte("competitions.starts_at", new Date(now - 12 * 3600_000).toISOString()).lte("competitions.starts_at", new Date(now + 30 * 86400_000).toISOString()).limit(400),
      );
      const events = [...new Set(rows.sort((a, b) => a.competitions.starts_at.localeCompare(b.competitions.starts_at)).map((r) => r.competitions.event_id))].slice(0, 12);
      if (!events.length) return { items, events: [] as SportEvent[] };
      return { items, events: sortEvents(unwrap<SportEvent[]>(await supabase.from("events").select(EVENT_SELECT).in("id", events).order("starts_at"))) };
    },
  });
}

export function useToggleFavorite(userId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, id, on }: { kind: "team" | "athlete"; id: string; on: boolean }) => {
      const col = kind === "team" ? "team_id" : "athlete_id";
      if (on) return unwrap(await supabase.from("favorites").insert({ user_id: userId, [col]: id }));
      return unwrap(await supabase.from("favorites").delete().eq("user_id", userId!).eq(col, id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["favorites", userId] }),
  });
}

export function useGameEvents(competitionId?: string) {
  return useQuery({
    queryKey: ["game_events", competitionId],
    enabled: !!competitionId,
    queryFn: async () =>
      unwrap<GameEvent[]>(
        await supabase.from("game_events").select("*, teams(abbreviation, logo_url, display_name)").eq("competition_id", competitionId!)
          .order("occurred_at", { ascending: false, nullsFirst: false }).order("id", { ascending: false }).limit(60),
      ),
  });
}

export function useMyPushTokens(userId?: string) {
  return useQuery({
    queryKey: ["push_tokens", userId],
    enabled: !!userId,
    queryFn: async () =>
      unwrap<{ token: string; platform: string | null; device_name: string | null; updated_at: string }[]>(
        await supabase.from("push_tokens").select("token, platform, device_name, updated_at").eq("user_id", userId!),
      ),
  });
}

export function useNotifications(userId?: string) {
  return useQuery({
    queryKey: ["notifications", userId],
    enabled: !!userId,
    queryFn: async () =>
      unwrap<AppNotification[]>(
        await supabase.from("notifications").select("id, kind, title, body, data, created_at, read_at").eq("user_id", userId!)
          .order("created_at", { ascending: false }).limit(100),
      ),
  });
}

export async function markAllRead(userId: string) {
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
}

export type { Odds };

export interface StoredNews { id: string; league_id: LeagueId; title: string; summary: string | null; image: string | null; url: string; published_at: string }
/** Noticia guardada por el servidor cuando mandó el aviso. */
export function useNewsItem(id?: string) {
  return useQuery({
    queryKey: ["news_item", id],
    enabled: !!id,
    queryFn: async () => unwrap<StoredNews | null>(await supabase.from("news_items").select("id, league_id, title, summary, image, url, published_at").eq("id", id!).maybeSingle()),
  });
}
