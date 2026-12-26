// Hooks de React Query para los datos que vienen directo de ESPN/Jolpica (NBA, MLB, F1, noticias, lesiones, partido).
import { useQuery } from "@tanstack/react-query";
import * as espn from "./espn";
import * as f1 from "./f1";
import * as ld from "./leagueData";
import type { LeagueId } from "./types";

const MIN = 60_000;
const HOUR = 60 * MIN;

export const useNews = (league: LeagueId) =>
  useQuery({ queryKey: ["espn", "news", league], enabled: espn.hasNews(league), queryFn: () => espn.fetchNews(league), staleTime: 10 * MIN });

export const useInjuries = (league?: LeagueId) =>
  useQuery({ queryKey: ["espn", "injuries", league], enabled: !!league && espn.hasInjuries(league), queryFn: () => espn.fetchInjuries(league!), staleTime: 10 * MIN });

export const useSummary = (league: LeagueId, eventId?: string | null) =>
  useQuery({
    queryKey: ["espn", "summary", league, eventId],
    enabled: !!eventId,
    queryFn: () => espn.fetchSummary(league, eventId!),
    staleTime: 15_000,
    refetchInterval: (q) => (q.state.data?.state === "in" ? 20_000 : false),
  });

export const useLeagueSeason = (l: ld.HubLeague) => useQuery({ queryKey: ["espn", "season", l], queryFn: () => ld.fetchSeason(l), staleTime: HOUR });
export const useLeagueRows = (l: ld.HubLeague, season?: number) =>
  useQuery({ queryKey: ["espn", "rows", l, season], enabled: !!season, queryFn: () => ld.fetchRows(l, season), staleTime: 10 * MIN });
export const useLeagueStats = (l: ld.HubLeague, season?: number) =>
  useQuery({ queryKey: ["espn", "stats", l, season], enabled: !!season, queryFn: () => ld.fetchLeagueStats(l, season!), staleTime: HOUR });
export const useLeagueLeaders = (l: ld.HubLeague, season: number, def: ld.LeagueLeaderDef) =>
  useQuery({ queryKey: ["espn", "leaders", l, season, def.key], queryFn: () => ld.fetchLeagueLeaders(l, season, def), staleTime: HOUR });
export const useSeries = (l: ld.HubLeague, season?: number, live = false) =>
  useQuery({ queryKey: ["espn", "series", l, season], enabled: !!season, queryFn: () => ld.fetchSeries(l, season!), staleTime: live ? 2 * MIN : 24 * HOUR });
export const useNbaOdds = (season: number, enabled: boolean) =>
  useQuery({ queryKey: ["espn", "bpi", season], enabled, queryFn: () => ld.fetchNbaOdds(season), staleTime: HOUR });

export const useChampionship = (season: number) => useQuery({ queryKey: ["f1", "champ", season], queryFn: () => f1.fetchChampionship(season), staleTime: HOUR });
export const useCalendar = (season: number) => useQuery({ queryKey: ["f1", "cal", season], queryFn: () => f1.fetchCalendar(season), staleTime: 6 * HOUR });
export const useCircuit = (id?: string) => useQuery({ queryKey: ["f1", "circuit", id], enabled: !!id, queryFn: () => f1.fetchCircuit(id!), staleTime: 24 * HOUR });
export const useConstructors = (season: number) => useQuery({ queryKey: ["f1", "teams", season], queryFn: () => f1.fetchConstructors(season), staleTime: HOUR });
export const useDuel = (season: number, team?: string) => useQuery({ queryKey: ["f1", "duel", season, team], enabled: !!team, queryFn: () => f1.fetchDuel(season, team!), staleTime: HOUR });
