// Marcador en vivo en la barra de arriba (Android). Manda mensajes silenciosos que la app
// convierte en una notificación fija; ver mobile/modules/live-score.
import { chunk, type DB } from "./db.ts";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CLOCK_EVERY = 60_000; // el reloj solo, a lo más una vez por minuto; el marcador, al momento
const KEEP_ALIVE = 8 * 60_000; // la notificación caduca a los 30 min sin noticias
const SPORT: Record<string, string> = { nfl: "football", nba: "basketball", mlb: "baseball" };
const LEAGUE: Record<string, string> = { nfl: "NFL", nba: "NBA", mlb: "MLB" };

// deno-lint-ignore no-explicit-any
type Any = any;

export interface LiveCard {
  id: string; seq: number; state: "live" | "final" | "off"; title: string; text: string; big: string; sub: string;
  chip: string; top: string; bottom: string; sport: string; route: string; logos: string[];
}

/** "8:40 - 4th" → "4º cuarto · 8:40"; "Top 5th" → "Alta de la 5ª". */
export function clockEs(league: string, detail: string | null | undefined): string {
  const s = (detail ?? "").trim();
  if (!s) return "En vivo";
  if (/^half/i.test(s)) return "Medio tiempo";
  if (/rain delay/i.test(s)) return "Retraso por lluvia";
  if (/delay/i.test(s)) return "Retrasado";
  const inning = s.match(/^(top|bot|bottom|mid|middle|end)\s+(?:of\s+)?(?:the\s+)?(\d+)/i);
  if (league === "mlb" && inning) {
    const k = inning[1].toLowerCase();
    const w = k === "top" ? "Alta" : k.startsWith("bot") ? "Baja" : k.startsWith("mid") ? "Mitad" : "Fin";
    return `${w} de la ${inning[2]}ª`;
  }
  const period = (p: string) => (/ot/i.test(p) ? "Tiempo extra" : `${parseInt(p)}º cuarto`);
  const end = s.match(/^end of (?:the )?(\d)(?:st|nd|rd|th)/i);
  if (end) return `Fin del ${end[1]}º cuarto`;
  if (/^end of/i.test(s)) return "Fin del tiempo extra";
  const clock = s.match(/^([\d:.]+)\s*-\s*(\d(?:st|nd|rd|th)|\d?OT)/i);
  if (clock) return `${period(clock[2])} · ${clock[1]}`;
  return s;
}

const small = (url: string | null | undefined) => {
  const img = url?.match(/^https:\/\/a\.espncdn\.com(\/i\/.+)$/)?.[1];
  return img ? `https://a.espncdn.com/combiner/i?img=${img}&w=120&h=120` : "";
};

/** Lo que va en la notificación, o null si el partido todavía no empieza. */
export function liveCard(ev: Any, seq = Date.now()): LiveCard | null {
  const sport = SPORT[ev?.league_id];
  const c = ev?.competitions?.[0];
  if (!sport || !c) return null;
  const side = (h: string) => (c.competitors ?? []).find((k: Any) => k.home_away === h);
  const a = side("away"), b = side("home");
  if (!a?.teams || !b?.teams) return null;
  const base = { id: ev.id, seq, sport, route: `/event/${ev.id}`, logos: [small(a.teams.logo_url), small(b.teams.logo_url)] };
  const gone = c.status === "postponed" || c.status === "canceled";
  if (gone) return { ...base, state: "off", title: "", text: "", big: "", sub: "", chip: "", top: "", bottom: "" };
  const over = c.status === "final";
  if (!over && c.status !== "live" && !(c.status === "delayed" && a.score !== null)) return null;
  const x = String(Number(a.score ?? 0)), y = String(Number(b.score ?? 0));
  const s = c.situation ?? {};
  const clock = over ? "Terminó el partido" : clockEs(ev.league_id, c.status_detail);
  const more: string[] = [];
  if (!over && ev.league_id === "mlb" && s.outs !== undefined && /^(top|bot)/i.test(c.status_detail ?? "")) {
    const on = [s.onFirst && "1ª", s.onSecond && "2ª", s.onThird && "3ª"].filter(Boolean);
    more.push(`${s.outs} out${s.outs === 1 ? "" : "s"}`, on.length ? `en base: ${on.join(", ")}` : "bases vacías");
  }
  if (!over && ev.league_id === "nfl" && s.possession) {
    const has = [a, b].find((k) => String(k.teams.external_id) === String(s.possession));
    if (has) more.push(`🏈 ${has.teams.abbreviation}${s.isRedZone ? " en zona roja" : ""}`);
  }
  const text = [clock, ...more].join(" · ");
  const parts = Math.max(a.linescores?.length ?? 0, b.linescores?.length ?? 0);
  const line = (k: Any) => `${k.teams.abbreviation}  ${(k.linescores ?? []).map((v: Any) => (typeof v === "object" ? v?.value ?? v?.displayValue ?? "-" : v)).join("  ")}`;
  return {
    ...base,
    state: over ? "final" : "live",
    title: `${a.teams.abbreviation} ${x} - ${y} ${b.teams.abbreviation}`,
    text,
    big: parts > 1 ? `${text}\n${line(a)}\n${line(b)}` : text,
    sub: `${LEAGUE[ev.league_id]} · ${over ? "Final" : "En vivo"}`,
    chip: `${x}-${y}`,
    top: x,
    bottom: y,
  };
}

/** ¿Toca mandar? El marcador y el periodo, al momento; el reloj y lo demás, cada minuto. */
export function shouldSend(card: LiveCard, lastKey: string | null, sentAt: string | null, now = Date.now()): string | null {
  const main = `${card.state}|${card.chip}|${card.text.split(" · ")[0]}`;
  const key = `${main}#${card.text}`;
  if (!lastKey || !sentAt) return key;
  const age = now - Date.parse(sentAt);
  if (lastKey.split("#")[0] !== main) return key;
  if (lastKey !== key && age >= CLOCK_EVERY) return key;
  return age >= KEEP_ALIVE ? key : null;
}

/** Actualiza el marcador en los teléfonos que siguen cada partido (solos, por sus equipos favoritos, o a mano). */
export async function pushLiveScores(db: DB): Promise<{ sent: number; failed: number }> {
  const { error: e0 } = await db.rpc("auto_live_follows");
  if (e0) throw new Error(e0.message);
  const { data: follows, error } = await db.from("live_follows").select("token, event_id, muted, last_key, sent_at");
  if (error) throw new Error(error.message);
  if (!follows?.length) return { sent: 0, failed: 0 };
  const { data: events, error: e2 } = await db.from("events").select(
    `id, league_id, starts_at, competitions(id, order_index, status, status_detail, situation,
      competitors(home_away, score, linescores, teams(external_id, abbreviation, logo_url)))`,
  ).in("id", [...new Set(follows.map((f: Any) => f.event_id))]);
  if (e2) throw new Error(e2.message);
  const now = Date.now();
  const byId = new Map((events ?? []).map((e: Any) => [e.id, e]));
  const out: { f: Any; key: string; card: LiveCard }[] = [];
  const stale: Any[] = [];
  for (const f of follows as Any[]) {
    const ev = byId.get(f.event_id);
    // Red de seguridad: nada se queda siguiendo un juego de hace más de un día
    if (!ev || now - Date.parse(ev.starts_at) > 30 * 3600_000) {
      stale.push(f);
      continue;
    }
    if (f.muted) continue;
    const card = liveCard(ev, now);
    const key = card && shouldSend(card, f.last_key, f.sent_at, now);
    if (card && key) out.push({ f, key, card });
  }

  let sent = 0, failed = 0;
  const badTokens: string[] = [];
  const done: Any[] = [...stale];
  for (const part of chunk(out, 100)) {
    let tickets: Any[] = [];
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(Deno.env.get("EXPO_ACCESS_TOKEN") ? { Authorization: `Bearer ${Deno.env.get("EXPO_ACCESS_TOKEN")}` } : {}),
        },
        // Sin título ni texto: es solo datos y la app decide cómo mostrarlo
        body: JSON.stringify(part.map(({ f, card }) => ({ to: f.token, data: { liveScore: card }, priority: "high", ttl: card.state === "live" ? 300 : 7200 }))),
      });
      if (res.ok) tickets = (await res.json()).data ?? [];
      else console.error("live", res.status, (await res.text()).slice(0, 300));
    } catch (e) {
      console.error("live", e);
    }
    await Promise.all(part.map(async ({ f, key, card }, i) => {
      const t = tickets[i];
      if (t?.status !== "ok") {
        failed++; // se intenta otra vez en 20 s
        if (t?.details?.error === "DeviceNotRegistered") badTokens.push(f.token);
        return;
      }
      sent++;
      if (card.state !== "live") done.push(f);
      else await db.from("live_follows").update({ last_key: key, sent_at: new Date(now).toISOString() }).eq("token", f.token).eq("event_id", f.event_id);
    }));
  }
  await Promise.all(done.map((f) => db.from("live_follows").delete().eq("token", f.token).eq("event_id", f.event_id)));
  if (badTokens.length) await db.from("push_tokens").delete().in("token", [...new Set(badTokens)]);
  return { sent, failed };
}
