// Noticias en español, lesiones y detalle completo de un partido, directo de ESPN (sin base de datos).
import { type Any, get, num } from "./nfl";
import { vivid } from "./theme";
import type { LeagueId } from "./types";

const SITE = "https://site.api.espn.com/apis/site/v2/sports";
export const ESPN_PATH: Partial<Record<LeagueId, string>> = {
  nfl: "football/nfl", nba: "basketball/nba", mlb: "baseball/mlb", ufc: "mma/ufc", f1: "racing/f1",
};
export const hasNews = (l: LeagueId) => !!ESPN_PATH[l]; // ESPN no publica noticias de box por esta vía
export const hasInjuries = (l: LeagueId) => l === "nfl" || l === "nba" || l === "mlb";

// ---------- noticias ----------

export interface NewsItem { id: string; title: string; summary: string; image: string | null; url: string; date: string; teams: string[] }

// En el feed de MLB también vienen equipos de otras ligas con los mismos ids (1 = Orioles y República Dominicana)
const LEAGUE_NUM: Partial<Record<LeagueId, string>> = { nfl: "28", nba: "46", mlb: "10" };

export function parseNews(d: Any, league: LeagueId): NewsItem[] {
  const own = (c: Any) => !LEAGUE_NUM[league] || String(c.uid ?? "").includes(`~l:${LEAGUE_NUM[league]}~`);
  return (d?.articles ?? []).flatMap((a: Any) => {
    const url = a.links?.mobile?.href ?? a.links?.web?.href;
    if (!a.headline || !/^https:\/\//.test(url ?? "")) return [];
    return [{
      id: String(a.id ?? url),
      title: a.headline,
      summary: a.description ?? "",
      image: a.images?.find((i: Any) => i.url)?.url ?? null,
      url,
      date: a.published ?? a.lastModified,
      teams: (a.categories ?? []).filter((c: Any) => c.type === "team" && c.teamId && own(c)).map((c: Any) => String(c.teamId)),
    }];
  });
}

export const fetchNews = async (league: LeagueId, limit = 40) =>
  parseNews(await get(`${SITE}/${ESPN_PATH[league]}/news?limit=${limit}&lang=es&region=mx`), league);

// ---------- lesiones ----------

export type InjuryLevel = "out" | "doubt" | "reserve";
export interface Injury {
  id: string;
  athleteId: string | null; // id de ESPN
  name: string;
  headshot: string | null;
  pos: string;
  status: string; // ya en español
  level: InjuryLevel;
  what: string;
  returns: string | null;
  comment: string;
  date: string | null;
  health: boolean; // false = decisión del entrenador, asunto personal, suspensión…
}
export interface TeamInjuries { teamId: string; name: string; list: Injury[] }

const STATUS: Record<string, [string, InjuryLevel]> = {
  Out: ["Fuera", "out"],
  Doubtful: ["Muy dudoso", "doubt"],
  Questionable: ["En duda", "doubt"],
  "Day-To-Day": ["Día a día", "doubt"],
  "Injured Reserve": ["Reserva de lesionados", "reserve"],
  Suspension: ["Suspendido", "out"],
};
const PART: Record<string, string> = {
  knee: "Rodilla", ankle: "Tobillo", hamstring: "Isquiotibiales", concussion: "Conmoción", quadriceps: "Cuádriceps", quad: "Cuádriceps",
  shoulder: "Hombro", groin: "Ingle", foot: "Pie", neck: "Cuello", back: "Espalda", ribs: "Costillas", rib: "Costillas", calf: "Pantorrilla",
  wrist: "Muñeca", personal: "Asunto personal", elbow: "Codo", thumb: "Pulgar", achilles: "Tendón de Aquiles", abdomen: "Abdomen",
  hand: "Mano", oblique: "Oblicuo", hip: "Cadera", illness: "Enfermedad", toe: "Dedo del pie", teeth: "Dientes", heel: "Talón", finger: "Dedo",
  leg: "Pierna", "lower leg": "Pierna", pectoral: "Pectoral", forearm: "Antebrazo", biceps: "Bíceps", triceps: "Tríceps", lat: "Dorsal",
  orbital: "Órbita del ojo", eye: "Ojo", undisclosed: "Sin detallar", "coach's decision": "Decisión del entrenador", chest: "Pecho",
  head: "Cabeza", nose: "Nariz", jaw: "Mandíbula", suspension: "Suspensión", rest: "Descanso", core: "Abdomen", thigh: "Muslo", glute: "Glúteo",
  "not injury related": "No es lesión", acl: "ligamento cruzado", mcl: "ligamento medial", meniscus: "menisco", arm: "Brazo", side: "Costado", collarbone: "Clavícula", migraine: "Migraña", shin: "Espinilla", "ac joint": "articulación AC", "acl + mcl": "ligamentos cruzado y medial",
};
const SIDE: Record<string, string> = { Left: "izq.", Right: "der." };
const NOT_HEALTH = /coach|personal|rest|suspen|not injury/i;
const part = (t?: string) => (t ?? "").split(" - ").map((p) => PART[p.toLowerCase()] ?? p).join(" · ");
const RANK: Record<InjuryLevel, number> = { out: 0, doubt: 1, reserve: 2 };

export function parseInjuries(d: Any): TeamInjuries[] {
  return (d?.injuries ?? []).map((t: Any) => ({
    teamId: String(t.id ?? t.team?.id ?? ""),
    name: t.displayName ?? t.team?.displayName ?? "",
    list: (t.injuries ?? []).flatMap((i: Any): Injury[] => {
      const st = STATUS[i.status];
      if (!st || !i.athlete) return []; // "Active" = ya puede jugar
      const href = (i.athlete.links ?? []).map((l: Any) => String(l.href)).find((h: string) => /\/id\/\d+/.test(h)) ?? "";
      const ret = i.details?.returnDate;
      return [{
        id: String(i.id ?? i.athlete.displayName),
        athleteId: i.athlete.id ? String(i.athlete.id) : href.match(/\/id\/(\d+)/)?.[1] ?? null,
        name: i.athlete.displayName,
        headshot: i.athlete.headshot?.href ?? null,
        pos: i.athlete.position?.abbreviation ?? "",
        status: st[0],
        level: st[1],
        what: [part(i.details?.type), SIDE[i.details?.side]].filter(Boolean).join(" "),
        returns: ret && Date.parse(ret) > Date.now() ? ret : null,
        comment: i.shortComment ?? "",
        date: i.date ?? null,
        health: !NOT_HEALTH.test(i.details?.type ?? ""),
      }];
    }).sort((a: Injury, b: Injury) => RANK[a.level] - RANK[b.level] || Number(b.health) - Number(a.health) || Number(b.pos === "QB") - Number(a.pos === "QB")),
  }));
}

export const fetchInjuries = async (league: LeagueId) => parseInjuries(await get(`${SITE}/${ESPN_PATH[league]}/injuries`));

/** Los que importan antes de un pick: fuera o en duda por salud (sin reserva de lesionados). */
export const relevant = (t?: TeamInjuries) => (t?.list ?? []).filter((i) => i.health && i.level !== "reserve");

// ---------- partido completo ----------

export interface SummaryTeam { id: string; abbr: string; name: string; logo: string; color: string }
export interface StatLine { label: string; away: string; home: string; a: number; b: number; lower: boolean }
export interface DrivePlay { id: string; text: string; clock: string; period: number; scoring: boolean }
export interface Drive { id: string; team: string; result: string; score: boolean; text: string; from: number; to: number; period: number; clock: string; plays: DrivePlay[] }
export interface PlayerTable { key: string; label: string; columns: string[]; rows: { id: string; name: string; headshot: string | null; stats: string[] }[] }
export interface Summary {
  state: "pre" | "in" | "post";
  home: SummaryTeam;
  away: SummaryTeam;
  win: { home: number; period: number; text?: string }[]; // 0–100
  projection: { home: number; away: number } | null;
  stats: StatLine[];
  drives: Drive[];
  players: Record<string, PlayerTable[]>; // por id de equipo
  injuries: TeamInjuries[];
  form: Record<string, { result: string; score: string; vs: string; logo: string }[]>;
  weather: { temp: number; gust: number; rain: number } | null;
}

type StatDef = [key: string, label: string, lower?: boolean];
const STATS: Record<string, StatDef[]> = {
  nfl: [
    ["totalYards", "Yardas totales"], ["netPassingYards", "Yardas por pase"], ["rushingYards", "Yardas por tierra"], ["yardsPerPlay", "Yardas por jugada"],
    ["firstDowns", "Primeros y diez"], ["thirdDownEff", "Tercera oportunidad"], ["fourthDownEff", "Cuarta oportunidad"], ["redZoneAttempts", "Zona roja"],
    ["possessionTime", "Tiempo de posesión"], ["turnovers", "Pérdidas de balón", true], ["sacksYardsLost", "Capturas recibidas", true], ["totalPenaltiesYards", "Castigos-yardas", true],
    // antes del partido: promedios de la temporada
    ["totalPointsPerGame", "Puntos por juego"], ["yardsPerGame", "Yardas por juego"], ["passingYardsPerGame", "Pase por juego"], ["rushingYardsPerGame", "Tierra por juego"],
    ["totalPointsPerGameAllowed", "Puntos permitidos", true], ["yardsPerGameAllowed", "Yardas permitidas", true], ["passingYardsPerGameAllowed", "Pase permitido", true], ["rushingYardsPerGameAllowed", "Tierra permitida", true],
  ],
  nba: [
    ["fieldGoalPct", "% de campo"], ["threePointFieldGoalPct", "% de triples"], ["threePointFieldGoalsMade-threePointFieldGoalsAttempted", "Triples"], ["freeThrowPct", "% tiros libres"],
    ["totalRebounds", "Rebotes"], ["offensiveRebounds", "Rebotes ofensivos"], ["assists", "Asistencias"], ["steals", "Robos"], ["blocks", "Tapones"],
    ["pointsInPaint", "Puntos en la pintura"], ["fastBreakPoints", "Contraataque"], ["largestLead", "Mayor ventaja"], ["totalTurnovers", "Pérdidas", true], ["fouls", "Faltas", true],
    ["avgPoints", "Puntos por juego"], ["avgPointsAgainst", "Puntos permitidos", true], ["avgRebounds", "Rebotes por juego"], ["avgAssists", "Asistencias por juego"], ["avgSteals", "Robos por juego"], ["avgBlocks", "Tapones por juego"], ["avgTotalTurnovers", "Pérdidas por juego", true],
  ],
  mlb: [
    ["batting.hits", "Hits"], ["batting.homeRuns", "Jonrones"], ["batting.doubles", "Dobles"], ["batting.RBIs", "Impulsadas"], ["batting.walks", "Bases por bolas"],
    ["batting.strikeouts", "Ponches recibidos", true], ["batting.stolenBases", "Bases robadas"], ["batting.runnersLeftOnBase", "Dejados en base", true],
    ["batting.avg", "Promedio de bateo"], ["batting.OPS", "OPS"], ["pitching.strikeouts", "Ponches lanzados"], ["pitching.pitches", "Lanzamientos"], ["fielding.errors", "Errores", true],
  ],
};

/** "6-11" → proporción, "31:20" → segundos, "11-94" (castigos) → primer número */
function weight(v: string, key: string): number {
  if (/^\d+:\d+$/.test(v)) return Number(v.split(":")[0]) * 60 + Number(v.split(":")[1]);
  const m = v.match(/^(\d+)[-/](\d+)$/);
  if (m) return /Eff|Attempts|Attempted/.test(key) ? Number(m[1]) / Math.max(1, Number(m[2])) : Number(m[1]);
  return num(v);
}

const DRIVE_ES: Record<string, string> = {
  Touchdown: "Touchdown", "Field Goal": "Gol de campo", Punt: "Despeje", Fumble: "Balón suelto perdido", Interception: "Intercepción",
  Downs: "Perdió en 4ta", "Missed FG": "Gol de campo fallado", "End of Half": "Fin de la mitad", "End of Game": "Fin del juego", Safety: "Safety",
  "Interception Touchdown": "Intercepción para TD", "Fumble Return Touchdown": "Fumble devuelto para TD", "Blocked Punt": "Despeje bloqueado",
  "Blocked FG": "Gol de campo bloqueado", "Punt Return Touchdown": "Despeje devuelto para TD", "Fumble Touchdown": "Fumble para TD",
};
const CAT_ES: Record<string, string> = {
  passing: "Pase", rushing: "Carrera", receiving: "Recepción", fumbles: "Fumbles", defensive: "Defensa", interceptions: "Intercepciones",
  kickReturns: "Dev. de patada", puntReturns: "Dev. de despeje", kicking: "Pateo", punting: "Despejes", batting: "Bateo", pitching: "Pitcheo",
};
const COL_ES: Record<string, string> = { STL: "ROB", BLK: "TAP", TO: "PÉR", PF: "FAL", FG: "TC", "3PT": "3P", FT: "TL", SACKS: "CAP", TGTS: "OBJ", CAR: "ACA" };

const bestTeam = (k: Any): SummaryTeam => ({
  id: String(k?.team?.id ?? ""),
  abbr: k?.team?.abbreviation ?? "",
  name: k?.team?.displayName ?? "",
  logo: k?.team?.logo ?? k?.team?.logos?.[0]?.href ?? "",
  color: vivid(k?.team?.color, k?.team?.alternateColor),
});

export function parseSummary(d: Any, league: string): Summary {
  const comp = d?.header?.competitions?.[0];
  const H = comp?.competitors?.find((k: Any) => k.homeAway === "home");
  const A = comp?.competitors?.find((k: Any) => k.homeAway === "away");
  const home = bestTeam(H);
  const away = bestTeam(A);
  if (home.color === away.color) away.color = "#F472B6";
  const st = comp?.status?.type?.state;

  // Jugada → periodo, para marcar los cuartos en la gráfica
  const rawDrives: Any[] = [...(d?.drives?.previous ?? [])];
  if (d?.drives?.current && !rawDrives.some((x) => x.id === d.drives.current.id)) rawDrives.push(d.drives.current);
  const plays = new Map<string, Any>();
  for (const p of [...rawDrives.flatMap((x) => x.plays ?? []), ...(d?.plays ?? [])]) plays.set(String(p.id), p);
  let period = 1;
  const win = (d?.winprobability ?? []).map((w: Any) => {
    const p = plays.get(String(w.playId));
    period = num(p?.period?.number) || period;
    return { home: num(w.homeWinPercentage) * 100, period, text: p?.text };
  });

  const raw = (side: string): Record<string, string> => {
    const t = (d?.boxscore?.teams ?? []).find((x: Any) => x.homeAway === side);
    const out: Record<string, string> = {};
    for (const s of t?.statistics ?? []) {
      if (s.stats) for (const x of s.stats) out[`${s.name}.${x.name}`] = String(x.displayValue ?? "");
      else out[s.name] = String(s.displayValue ?? "");
    }
    return out;
  };
  const [sa, sh] = [raw("away"), raw("home")];
  const stats = (STATS[league] ?? []).flatMap(([key, label, lower]): StatLine[] =>
    sa[key] && sh[key] ? [{ label, away: sa[key], home: sh[key], a: weight(sa[key], key), b: weight(sh[key], key), lower: !!lower }] : []);

  const players: Record<string, PlayerTable[]> = {};
  for (const t of d?.boxscore?.players ?? []) {
    players[String(t.team?.id)] = (t.statistics ?? []).flatMap((c: Any): PlayerTable[] => {
      const cols: string[] = c.labels ?? c.names ?? [];
      const rows = (c.athletes ?? []).filter((a: Any) => a.stats?.length && !a.didNotPlay).map((a: Any) => ({
        id: String(a.athlete?.id), name: a.athlete?.shortName ?? a.athlete?.displayName ?? "", headshot: a.athlete?.headshot?.href ?? null, stats: a.stats.map(String),
      }));
      const key = c.name ?? c.type ?? "all";
      return rows.length ? [{ key, label: CAT_ES[key] ?? "Jugadores", columns: cols.map((x) => COL_ES[x] ?? x), rows }] : [];
    });
  }

  const form: Summary["form"] = {};
  for (const t of d?.lastFiveGames ?? []) {
    form[String(t.team?.id)] = (t.events ?? []).map((e: Any) => ({ result: e.gameResult ?? "", score: e.score ?? "", vs: e.opponent?.abbreviation ?? "", logo: e.opponentLogo ?? "" }));
  }
  const p = d?.predictor;
  const w = d?.gameInfo?.weather;
  return {
    state: st === "post" ? "post" : st === "in" ? "in" : "pre",
    home, away, win, stats, players, form,
    projection: p?.homeTeam?.gameProjection ? { home: num(p.homeTeam.gameProjection), away: num(p.awayTeam?.gameProjection) } : null,
    drives: rawDrives.map((x) => ({
      id: String(x.id),
      team: String(x.team?.id ?? ((x.team?.abbreviation === home.abbr) ? home.id : away.id)),
      result: DRIVE_ES[x.displayResult] ?? x.displayResult ?? "En curso",
      score: !!x.isScore,
      text: String(x.description ?? "").replace(/\bplays?\b/, "jugadas").replace(/\byards?\b/, "yardas"),
      from: num(x.start?.yardLine),
      to: num(x.end?.yardLine ?? x.start?.yardLine),
      period: num(x.start?.period?.number),
      clock: x.start?.clock?.displayValue ?? "",
      plays: (x.plays ?? []).map((y: Any) => ({ id: String(y.id), text: y.text ?? "", clock: y.clock?.displayValue ?? "", period: num(y.period?.number), scoring: !!y.scoringPlay })),
    })),
    injuries: parseInjuries(d),
    weather: w && w.temperature !== undefined ? { temp: num(w.temperature), gust: num(w.gust), rain: num(w.precipitation) } : null,
  };
}

export const fetchSummary = async (league: LeagueId, eventId: string) =>
  parseSummary(await get(`${SITE}/${ESPN_PATH[league]}/summary?event=${encodeURIComponent(eventId)}`), league);
