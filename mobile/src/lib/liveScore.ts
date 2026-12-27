// Marcador en vivo en la barra de arriba (solo Android, con el APK que trae modules/live-score).
// En la web, en iPhone y en un APK anterior `liveScore` es null y no se muestra nada de esto.
import { requireOptionalNativeModule } from "expo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { getPushToken, registerForPush } from "./notifications";
import { supabase } from "./supabase";
import { statusEs } from "./time";
import type { Competition, SportEvent } from "./types";

interface LiveScoreNative {
  support(): { chip: boolean; allowed: boolean };
  show(json: string): Promise<boolean>;
  allow(id: string): void;
  stop(id: string): void;
  stopped(): string[];
  openSettings(): void;
}

export const liveScore = Platform.OS === "android" ? requireOptionalNativeModule<LiveScoreNative>("LiveScore") : null;

const SPORT: Record<string, string> = { nfl: "football", nba: "basketball", mlb: "baseball" };
export const canFollowLive = (event: SportEvent, comp?: Competition) =>
  !!liveScore && !!SPORT[event.league_id] && !!comp && ["scheduled", "live", "delayed"].includes(comp.status);

/** Lo muestra al momento de tocar el botón; después lo actualiza el servidor (_shared/livescore.ts). */
function firstCard(event: SportEvent, comp: Competition) {
  const side = (h: string) => comp.competitors?.find((k) => k.home_away === h);
  const a = side("away"), b = side("home");
  if (comp.status !== "live" || !a?.teams || !b?.teams) return null;
  const x = String(Number(a.score ?? 0)), y = String(Number(b.score ?? 0));
  return {
    id: event.id, seq: 1, state: "live", sport: SPORT[event.league_id], route: `/event/${event.id}`,
    title: `${a.teams.abbreviation} ${x} - ${y} ${b.teams.abbreviation}`,
    text: statusEs(comp.status_detail) || "En vivo", big: "", sub: `${event.league_id.toUpperCase()} · En vivo`,
    chip: `${x}-${y}`, top: x, bottom: y, logos: [a.teams.logo_url, b.teams.logo_url].filter(Boolean),
  };
}

const KEY = ["live-follows"];

/** Partidos que sigue este teléfono. */
function useFollows() {
  return useQuery({
    queryKey: KEY,
    enabled: !!liveScore,
    queryFn: async () => {
      const token = await getPushToken();
      if (!token) return [];
      const { data, error } = await supabase.from("live_follows").select("event_id").eq("token", token);
      if (error) throw error;
      return data.map((r) => r.event_id as string);
    },
  });
}

export function useLiveFollow(event: SportEvent, comp: Competition | undefined, userId?: string) {
  const qc = useQueryClient();
  const follows = useFollows();
  const following = !!follows.data?.includes(event.id);
  const toggle = useMutation({
    mutationFn: async (on: boolean) => {
      if (!liveScore || !userId) throw new Error("Inicia sesión para seguir un partido.");
      if (!on) {
        liveScore.stop(event.id);
        const token = await getPushToken();
        const { error } = await supabase.from("live_follows").delete().eq("event_id", event.id).eq("token", token ?? "");
        if (error) throw new Error(error.message);
        return;
      }
      const push = await registerForPush(userId); // pide permiso y guarda el teléfono
      if (!push.ok) throw new Error(push.message);
      const token = await getPushToken();
      if (!token) throw new Error("No se pudo identificar este teléfono. Inténtalo de nuevo.");
      const { error } = await supabase.from("live_follows").insert({ token, event_id: event.id });
      if (error?.code === "PGRST205" || error?.code === "42P01") throw new Error("Falta activar el marcador en vivo en el servidor.");
      if (error && error.code !== "23505") throw new Error(error.message);
      liveScore.allow(event.id);
      const card = comp && firstCard(event, comp);
      if (card) await liveScore.show(JSON.stringify(card)).catch(() => false);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
  return { following, loading: follows.isLoading, toggle };
}

/** Lo que se quitó desde la notificación se borra también en el servidor, al abrir la app o volver a ella. */
export function useLiveScoreSync(userId?: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!liveScore || !userId) return;
    const sync = async () => {
      const ids = liveScore.stopped();
      const token = ids.length ? await getPushToken() : null;
      if (!token) return;
      await supabase.from("live_follows").delete().eq("token", token).in("event_id", ids);
      qc.invalidateQueries({ queryKey: KEY });
    };
    sync().catch(() => {});
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") sync().catch(() => {}); });
    return () => sub.remove();
  }, [userId, qc]);
}
