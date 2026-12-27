// Lo que muestran los widgets de Android (mobile/modules/live-score) y de iPhone (mobile/public/widget-ios.js).
import type { DB } from "./db.ts";
import { clockEs } from "./livescore.ts";

// deno-lint-ignore no-explicit-any
type Any = any;
const H = 3600_000;
const EMOJI: Record<string, string> = { nfl: "🏈", nba: "🏀", mlb: "⚾", ufc: "🥊", boxing: "🥊", f1: "🏎️" };
const TEAM_LEAGUES = ["nfl", "nba", "mlb"];
const F1: Record<string, string> = { qual: "Clasificación", race: "Carrera", sprint: "Sprint", ss: "Clasificación sprint", sq: "Clasificación sprint" };

export interface WidgetSide { n: string; s: string; l: string; w: boolean }
export interface WidgetGame {
  id: string; route: string; league: string; emoji: string; state: "live" | "pre" | "final";
  detail: string; name: string; short: string; a: WidgetSide | null; b: WidgetSide | null;
}
export interface WidgetFeed { title: string; at: string; next: number; games: WidgetGame[] }

// ---- Llave personal: sirve solo para leer el widget, sin dar acceso a la cuenta ----
async function sign(uid: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`widget:${uid}`)));
  return [...mac.slice(0, 20)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export const widgetKey = async (uid: string, secret: string) => `${uid}.${await sign(uid, secret)}`;
export async function widgetUser(key: string | null, secret: string): Promise<string | null> {
  const m = key?.match(/^([0-9a-f-]{36})\.([0-9a-f]{40})$/);
  if (!m) return null;
  const good = await sign(m[1], secret);
  let diff = 0;
  for (let i = 0; i < good.length; i++) diff |= good.charCodeAt(i) ^ m[2].charCodeAt(i);
  return diff === 0 ? m[1] : null;
}

/** "Hoy 6:20 pm", "Mañana 11:00 am", "Dom 3 ene 11:00 am" en la zona de cada quien. */
export function whenEs(iso: string, offsetMin: number, now = Date.now()): string {
  const local = (t: number) => new Date(t + offsetMin * 60_000);
  const d = local(Date.parse(iso)), day = (x: Date) => Math.floor(x.getTime() / (24 * H));
  const h = d.getUTCHours(), time = `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
  const diff = day(d) - day(local(now));
  if (diff === 0) return `Hoy ${time}`;
  if (diff === 1) return `Mañana ${time}`;
  if (diff === -1) return `Ayer ${time}`;
  const wd = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][d.getUTCDay()];
  const mo = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][d.getUTCMonth()];
  return `${wd} ${d.getUTCDate()} ${mo} ${time}`;
}

const image = (url: string | null | undefined) => {
  const img = url?.match(/^https:\/\/a\.espncdn\.com(\/i\/.+)$/)?.[1]?.replace(/(\/teamlogos\/(?:nfl|nba|mlb)\/)500\//, "$1500-dark/");
  return img ? `https://a.espncdn.com/combiner/i?img=${img}&w=96&h=96` : "";
};

export function widgetGame(c: Any, favAthletes: Set<string>, offset: number, now = Date.now()): WidgetGame | null {
  const ev = c.events, lg = c.league_id as string;
  if (!ev || c.status === "canceled" || c.status === "postponed") return null;
  const state = c.status === "final" ? "final" : c.status === "scheduled" ? "pre" : "live";
  const ks: Any[] = c.competitors ?? [];
  const base = { id: c.id, route: `/event/${c.event_id}`, league: lg, emoji: EMOJI[lg] ?? "", state } as const;
  const when = whenEs(c.starts_at ?? ev.starts_at, offset, now);

  if (TEAM_LEAGUES.includes(lg)) {
    const side = (h: string): WidgetSide | null => {
      const k = ks.find((x) => x.home_away === h);
      return k?.teams ? { n: k.teams.abbreviation ?? k.teams.name, s: state === "pre" ? "" : String(Number(k.score ?? 0)), l: image(k.teams.logo_url), w: !!k.is_winner } : null;
    };
    const a = side("away"), b = side("home");
    if (!a || !b) return null;
    const detail = state === "pre" ? when : state === "final" ? "Final" : clockEs(lg, c.status_detail);
    const short = state === "pre" ? `${a.n} @ ${b.n} ${when}` : `${a.n} ${a.s}-${b.s} ${b.n}`;
    return { ...base, detail, name: `${a.n} @ ${b.n}`, short, a, b };
  }

  if (lg === "f1") {
    const session = F1[String(c.label ?? "").toLowerCase()];
    if (!session) return null; // sin prácticas
    const places = ks.filter((k) => favAthletes.has(k.athlete_id) && k.order_index > 0)
      .sort((x, y) => x.order_index - y.order_index).map((k) => `${k.athletes?.short_name ?? k.athletes?.display_name} ${k.order_index}º`);
    const detail = [session, state === "pre" ? when : state === "live" ? "en vivo" : places.length ? "" : "final", state === "pre" ? "" : places.join(", ")].filter(Boolean).join(" · ");
    const name = String(ev.short_name ?? ev.name);
    return { ...base, detail, name, short: `${name} ${state === "pre" ? when : places.join(", ")}`.trim(), a: null, b: null };
  }

  // UFC y box: la pelea de quien sigues
  const [x, y] = [...ks].sort((p, q) => p.order_index - q.order_index);
  const fighter = (k: Any): WidgetSide | null => {
    if (!k?.athletes) return null;
    const last = String(k.athletes.short_name ?? k.athletes.display_name).replace(/^\S\.\s*/, "");
    return { n: last, s: "", l: image(k.athletes.headshot_url), w: !!k.is_winner };
  };
  const a = fighter(x), b = fighter(y);
  if (!a || !b) return null;
  const won = a.w ? a.n : b.w ? b.n : "";
  const detail = state === "pre" ? when : state === "live" ? "En vivo" : won ? `Ganó ${won}${c.result_method ? ` · ${c.result_method}` : ""}` : "Terminó";
  return { ...base, detail, name: `${a.n} vs ${b.n}`, short: `${a.n} vs ${b.n} ${state === "pre" ? when : detail}`, a, b };
}

/** En vivo primero, luego lo que acaba de terminar y después lo que viene. */
export function pickGames(list: { g: WidgetGame; t: number }[], max = 8): WidgetGame[] {
  const by = (s: string, dir: number) => list.filter((x) => x.g.state === s).sort((p, q) => dir * (p.t - q.t)).map((x) => x.g);
  return [...by("live", 1), ...by("final", -1).slice(0, 2), ...by("pre", 1)].slice(0, max);
}

export async function widgetFeed(db: DB, uid: string, now = Date.now()): Promise<WidgetFeed | null> {
  const [p, f] = await Promise.all([
    db.from("profiles").select("utc_offset_minutes").eq("id", uid).maybeSingle(),
    db.from("favorites").select("team_id, athlete_id").eq("user_id", uid),
  ]);
  if (p.error || f.error) throw new Error((p.error ?? f.error)!.message);
  if (!p.data) return null;
  const teams = (f.data ?? []).map((x: Any) => x.team_id).filter(Boolean);
  const athletes = (f.data ?? []).map((x: Any) => x.athlete_id).filter(Boolean);
  const mine = teams.length + athletes.length > 0;
  const from = new Date(now - 14 * H).toISOString(), to = new Date(now + 9 * 24 * H).toISOString();

  // Primero cuáles juegos son; después sus dos lados completos
  const find = (col: "team_id" | "athlete_id", ids: string[]) =>
    ids.length ? db.from("competitors").select("competition_id, competitions!competitors_competition_id_fkey!inner(starts_at)").in(col, ids)
      .gte("competitions.starts_at", from).lte("competitions.starts_at", to).limit(200) : Promise.resolve({ data: [], error: null });
  let q = db.from("competitions").select(`id, event_id, league_id, label, status, status_detail, starts_at, result_method,
    events!inner(name, short_name, starts_at),
    competitors!competitors_competition_id_fkey(team_id, athlete_id, home_away, order_index, score, is_winner, teams(name, abbreviation, logo_url), athletes(short_name, display_name, headshot_url))`);
  if (mine) {
    const r = await Promise.all([find("team_id", teams), find("athlete_id", athletes)]);
    for (const x of r) if (x.error) throw new Error(x.error.message);
    const ids = [...new Set(r.flatMap((x) => (x.data ?? []) as Any[]).sort((x, y) => x.competitions.starts_at < y.competitions.starts_at ? -1 : 1).map((x) => x.competition_id))];
    q = q.in("id", ids.slice(0, 40));
  } else {
    q = q.in("league_id", TEAM_LEAGUES).gte("starts_at", new Date(now - 4 * H).toISOString()).lte("starts_at", to).order("starts_at").limit(12);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const offset = p.data.utc_offset_minutes ?? -420, fav = new Set<string>(athletes);
  const list = (data ?? []).flatMap((c: Any) => {
    const g = widgetGame(c, fav, offset, now), t = Date.parse(c.starts_at ?? c.events.starts_at);
    // Un juego "programado" de hace horas ya no es próximo (dato atrasado de la fuente)
    return g && !(g.state === "pre" && t < now - 3 * H) ? [{ g, t }] : [];
  });
  const games = pickGames(list);
  const start = Math.min(...list.filter((x) => x.g.state === "pre" && x.t > now).map((x) => x.t));
  const live = games.some((g) => g.state === "live");
  // Segundos para volver a preguntar: 5 min en vivo; si no, al empezar el siguiente o cada 30 min
  const next = live ? 300 : Math.round(Math.max(120, Math.min(1800, (start - now) / 1000 + 90)));
  return { title: mine ? "Mis equipos" : "Próximos juegos", at: whenEs(new Date(now).toISOString(), offset, now).replace("Hoy ", ""), next, games };
}
