// Highlights en YouTube: abre una búsqueda (sin API key) del partido terminado.
import { Linking } from "react-native";
import type { Competition, SportEvent } from "./types";

export function highlightsUrl(query: string) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${query} highlights`.replace(/\s+/g, " ").trim())}`;
}

export function openHighlights(query: string) {
  Linking.openURL(highlightsUrl(query)).catch(() => {});
}

/** Texto de búsqueda según el deporte. */
export function highlightQuery(o: { league: string; away?: string; home?: string; event?: string; date?: string; extra?: string }) {
  const year = o.date ? new Date(o.date).getFullYear() : "";
  const lg: Record<string, string> = { nfl: "NFL", nba: "NBA", mlb: "MLB", ufc: "UFC", f1: "F1", boxing: "boxeo" };
  const match = o.away && o.home ? `${o.away} vs ${o.home}` : o.event ?? "";
  return [lg[o.league] ?? o.league, match, o.extra, year].filter(Boolean).join(" ");
}

/** Búsqueda para un evento/competencia guardado en la base (cualquier deporte). */
export function eventHighlightQuery(event: SportEvent, comp?: Competition) {
  const [a, b] = comp?.competitors ?? [];
  const name = (k?: typeof a) => k?.teams?.display_name ?? k?.athletes?.display_name;
  const racing = event.league_id === "f1";
  return highlightQuery({
    league: event.league_id,
    away: racing ? undefined : name(a),
    home: racing ? undefined : name(b),
    event: event.name,
    extra: racing ? comp?.label ?? undefined : event.week ? `week ${event.week}` : undefined,
    date: comp?.starts_at ?? event.starts_at,
  });
}
