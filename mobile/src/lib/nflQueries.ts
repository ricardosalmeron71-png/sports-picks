// Hooks de React Query para la sección NFL.
import { useQueries, useQuery } from "@tanstack/react-query";
import * as nfl from "./nfl";

const MIN = 60_000;

export const useNflNow = () => useQuery({ queryKey: ["nfl", "now"], queryFn: nfl.fetchCurrent, staleTime: 5 * MIN });

export const useNflStandings = (season?: number) =>
  useQuery({ queryKey: ["nfl", "standings", season], enabled: !!season, queryFn: () => nfl.fetchStandings(season!), staleTime: 5 * MIN });

/** Una semana. Las que tienen juegos en curso se refrescan solas. */
export const useNflWeek = (season?: number, seasonType = 2, week?: number) =>
  useQuery({
    queryKey: ["nfl", "week", season, seasonType, week],
    enabled: !!season && !!week,
    queryFn: () => nfl.fetchWeek(season!, seasonType, week!),
    staleTime: MIN,
    refetchInterval: (q) => (q.state.data?.some((g) => g.state === "in") ? 20_000 : false),
  });

/** Todas las semanas de temporada regular hasta `upTo` (para gráficas de la temporada). */
export function useNflSeasonGames(season?: number, upTo?: number) {
  return useQueries({
    queries: Array.from({ length: season && upTo ? upTo : 0 }, (_, i) => ({
      queryKey: ["nfl", "week", season, 2, i + 1],
      queryFn: () => nfl.fetchWeek(season!, 2, i + 1),
      staleTime: i + 1 < upTo! ? 6 * 60 * MIN : MIN,
    })),
    combine: (rs) => ({ games: rs.flatMap((r) => r.data ?? []), isLoading: rs.some((r) => r.isLoading) }),
  });
}

export const useNflPlayoffs = (season?: number, live = false) =>
  useQuery({
    queryKey: ["nfl", "playoffs", season],
    enabled: !!season,
    queryFn: () => nfl.fetchPlayoffs(season!),
    staleTime: live ? MIN : 24 * 60 * MIN,
    refetchInterval: (q) => (live && q.state.data?.some((g) => g.state === "in") ? 20_000 : false),
  });

export const useNflTeamStats = (season?: number) =>
  useQuery({ queryKey: ["nfl", "teamstats", season], enabled: !!season, queryFn: () => nfl.fetchTeamStats(season!), staleTime: 30 * MIN });

export const useNflLeaders = (season: number | undefined, def: nfl.LeaderDef) =>
  useQuery({ queryKey: ["nfl", "leaders", season, def.key], enabled: !!season, queryFn: () => nfl.fetchLeaders(season!, def), staleTime: 30 * MIN });

export const useNflOdds = (season?: number) =>
  useQuery({ queryKey: ["nfl", "odds", season], enabled: !!season, queryFn: () => nfl.fetchOdds(season!), staleTime: 30 * MIN });
