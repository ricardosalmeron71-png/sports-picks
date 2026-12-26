// Datos NFL directo de ESPN (sin base de datos): posiciones por división, partidos, playoffs,
// estadísticas por equipo y líderes. Funciones de lectura + parsers puros (probables con Node).

const SITE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";
const CORE = "https://site.api.espn.com/apis/v2/sports/football/nfl";
const WEB = "https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/statistics";

// deno-lint-ignore no-explicit-any
export type Any = any;

export type Conf = "AFC" | "NFC";

export interface NflTeam {
  id: string;
  abbr: string;
  name: string;
  short: string;
  logo: string;
}

export interface StandRow {
  team: NflTeam;
  conf: Conf;
  division: string; // "AFC East"
  w: number;
  l: number;
  t: number;
  pct: number;
  pf: number;
  pa: number;
  diff: number;
  streak: string;
  seed: number;
  clinch: string | null; // '*' mejor récord, 'z' división, 'y' comodín, 'x' playoffs, 'e' eliminado
  home: string;
  road: string;
  divRec: string;
  confRec: string;
}

export interface GameSide {
  team: NflTeam;
  score: number;
  winner: boolean;
  quarters: number[];
  record: string;
}

export interface GameLeader {
  cat: string;
  name: string;
  headshot: string | null;
  value: string;
  teamId: string;
}

export interface NflGame {
  id: string;
  season: number;
  seasonType: number; // 2 regular, 3 playoffs
  week: number;
  date: string;
  state: "pre" | "in" | "post";
  detail: string;
  home: GameSide;
  away: GameSide;
  venue: string | null;
  city: string | null;
  broadcast: string | null;
  headline: string | null;
  leaders: GameLeader[];
}

export const logoFor = (abbr: string) => `https://a.espncdn.com/i/teamlogos/nfl/500/${abbr.toLowerCase()}.png`;

/** Conferencia de cada equipo (incluye abreviaturas históricas). */
const AFC = new Set(["BUF", "MIA", "NE", "NYJ", "BAL", "CIN", "CLE", "PIT", "HOU", "IND", "JAX", "TEN", "DEN", "KC", "LV", "LAC", "OAK", "SD"]);
export const confOf = (abbr: string): Conf => (AFC.has(abbr) ? "AFC" : "NFC");

export async function get(url: string): Promise<Any> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`ESPN respondió ${r.status}`);
  return r.json();
}

export const num = (x: unknown) => {
  const n = Number(String(x ?? "").replace(/,/g, "").replace(/^\+/, ""));
  return Number.isFinite(n) ? n : 0;
};

export function teamOf(t: Any): NflTeam {
  const abbr = String(t?.abbreviation ?? "?");
  return {
    id: String(t?.id ?? ""),
    abbr,
    name: t?.displayName ?? abbr,
    short: t?.shortDisplayName ?? t?.name ?? abbr,
    logo: t?.logos?.[0]?.href ?? logoFor(abbr),
  };
}

// ---------- posiciones ----------

export function parseStandings(d: Any): StandRow[] {
  const rows: StandRow[] = [];
  for (const conf of d?.children ?? []) {
    const c: Conf = /^A/.test(conf.abbreviation ?? conf.name) ? "AFC" : "NFC";
    for (const div of conf.children ?? []) {
      for (const e of div.standings?.entries ?? []) {
        const s: Record<string, Any> = {};
        for (const x of e.stats ?? []) s[x.name] = x.displayValue;
        const w = num(s.wins), l = num(s.losses), t = num(s.ties);
        rows.push({
          team: teamOf(e.team),
          conf: c,
          division: div.name,
          w, l, t,
          pct: w + l + t ? (w + t / 2) / (w + l + t) : 0,
          pf: num(s.pointsFor),
          pa: num(s.pointsAgainst),
          diff: num(s.pointDifferential ?? s.differential),
          streak: s.streak ?? "-",
          seed: num(s.playoffSeed) || 99,
          clinch: s.clincher && s.clincher !== "-" ? String(s.clincher) : null,
          home: s.Home ?? "-",
          road: s.Road ?? "-",
          divRec: s["vs. Div."] ?? "-",
          confRec: s["vs. Conf."] ?? "-",
        });
      }
    }
  }
  return rows;
}

export const fetchStandings = async (season: number) => parseStandings(await get(`${CORE}/standings?level=3&season=${season}`));

export const byRecord = (a: StandRow, b: StandRow) => b.pct - a.pct || b.diff - a.diff;

// ---------- partidos ----------

function sideOf(k: Any): GameSide {
  return {
    team: { ...teamOf(k?.team), logo: k?.team?.logo ?? logoFor(k?.team?.abbreviation ?? "nfl") },
    score: num(k?.score?.value ?? k?.score),
    winner: !!k?.winner,
    quarters: (k?.linescores ?? []).map((q: Any) => num(q.value)),
    record: k?.records?.[0]?.summary ?? "",
  };
}

const LEADER_ES: Record<string, string> = { passingYards: "Pase", rushingYards: "Carrera", receivingYards: "Recepción" };

export function parseGames(d: Any): NflGame[] {
  const out: NflGame[] = [];
  for (const e of d?.events ?? []) {
    const c = e.competitions?.[0];
    const home = c?.competitors?.find((k: Any) => k.homeAway === "home");
    const away = c?.competitors?.find((k: Any) => k.homeAway === "away");
    if (!home || !away) continue;
    if (["AFC", "NFC"].includes(home.team?.abbreviation)) continue; // Pro Bowl
    const st = c.status?.type ?? e.status?.type;
    out.push({
      id: String(e.id),
      season: num(e.season?.year),
      seasonType: num(e.season?.type),
      week: num(e.week?.number),
      date: e.date,
      state: st?.state === "post" ? "post" : st?.state === "in" ? "in" : "pre",
      detail: st?.shortDetail ?? "",
      home: sideOf(home),
      away: sideOf(away),
      venue: c.venue?.fullName ?? null,
      city: c.venue?.address?.city ?? null,
      broadcast: c.broadcasts?.[0]?.names?.join(", ") ?? null,
      headline: c.notes?.[0]?.headline ?? null,
      leaders: (c.leaders ?? []).flatMap((cat: Any) => {
        const top = cat.leaders?.[0];
        if (!top?.athlete || !LEADER_ES[cat.name]) return [];
        return [{
          cat: LEADER_ES[cat.name],
          name: top.athlete.displayName,
          headshot: top.athlete.headshot?.href ?? top.athlete.headshot ?? null,
          value: top.displayValue,
          teamId: String(top.athlete.team?.id ?? top.team?.id ?? ""),
        }];
      }),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export const fetchCurrent = async () => {
  const d = await get(`${SITE}/scoreboard`);
  return { season: num(d.season?.year), seasonType: num(d.season?.type), week: num(d.week?.number) };
};

export const fetchWeek = async (season: number, seasonType: number, week: number) =>
  parseGames(await get(`${SITE}/scoreboard?dates=${season}&seasontype=${seasonType}&week=${week}`));

/** Todos los juegos de playoffs de una temporada (sin Pro Bowl). Ronda: 1 comodín, 2 divisional, 3 conferencia, 4 Super Bowl. */
export async function fetchPlayoffs(season: number): Promise<NflGame[]> {
  const weeks = await Promise.all([1, 2, 3, 4, 5].map((w) => fetchWeek(season, 3, w).catch(() => [] as NflGame[])));
  return weeks.flat()
    .filter((g) => g.season === season && g.seasonType === 3 && g.home.team.abbr !== "TBD" && g.away.team.abbr !== "TBD")
    .map((g) => ({ ...g, week: Math.min(g.week, 4) }));
}

// ---------- estadísticas por equipo ----------

export interface TeamStats {
  team: NflTeam;
  own: Record<string, number>; // "passing.netPassingYardsPerGame" → lo que hace el equipo
  opp: Record<string, number>; // lo que le hacen (defensa)
}

export function parseTeamStats(d: Any): TeamStats[] {
  const names: Record<string, string[]> = {};
  for (const c of d?.categories ?? []) if (c.names?.length) names[c.name] ??= c.names;
  return (d?.teams ?? []).map((t: Any) => {
    const own: Record<string, number> = {};
    const opp: Record<string, number> = {};
    for (const c of t.categories ?? []) {
      const target = /^opponent/i.test(c.displayName ?? "") ? opp : own;
      (names[c.name] ?? []).forEach((n, i) => {
        const v = c.values?.[i] ?? num(c.totals?.[i]);
        target[`${c.name}.${n}`] = Number(v);
      });
    }
    return { team: teamOf(t.team), own, opp };
  });
}

export const fetchTeamStats = async (season: number) =>
  parseTeamStats(await get(`${WEB}/byteam?season=${season}&seasontype=2`));

// ---------- líderes ----------

export interface LeaderDef {
  key: string;
  label: string;
  category: string;
  sort: string; // "passing.passingYards"
}

export const LEADERS: LeaderDef[] = [
  { key: "pyds", label: "Yardas de pase", category: "offense:passing", sort: "passing.passingYards" },
  { key: "ptd", label: "TD de pase", category: "offense:passing", sort: "passing.passingTouchdowns" },
  { key: "ryds", label: "Yardas por tierra", category: "offense:rushing", sort: "rushing.rushingYards" },
  { key: "recyds", label: "Yardas recibidas", category: "offense:receiving", sort: "receiving.receivingYards" },
  { key: "rec", label: "Recepciones", category: "offense:receiving", sort: "receiving.receptions" },
  { key: "td", label: "Touchdowns", category: "scoring:scoring", sort: "scoring.totalTouchdowns" },
  { key: "sack", label: "Capturas", category: "defense", sort: "defensive.sacks" },
  { key: "int", label: "Intercepciones", category: "defense", sort: "defensiveInterceptions.interceptions" },
  { key: "tkl", label: "Tacleadas", category: "defense", sort: "defensive.totalTackles" },
  { key: "fg", label: "Goles de campo", category: "specialTeams:kicking", sort: "kicking.fieldGoalsMade" },
];

export interface Leader {
  id: string;
  name: string;
  headshot: string | null;
  team: string;
  position: string;
  value: number;
  display: string;
}

export function parseLeaders(d: Any, sort: string): Leader[] {
  const [cat, key] = sort.split(".");
  const same = (n: string) => n.toLowerCase() === cat.toLowerCase();
  const idx = (d?.categories ?? []).find((c: Any) => same(c.name))?.names?.indexOf(key) ?? -1;
  if (idx < 0) return [];
  return (d.athletes ?? []).map((a: Any) => {
    const c = a.categories?.find((x: Any) => same(x.name));
    const display = String(c?.totals?.[idx] ?? "-");
    return {
      id: String(a.athlete.id),
      name: a.athlete.displayName,
      headshot: a.athlete.headshot?.href ?? null,
      team: a.athlete.teamShortName ?? "",
      position: a.athlete.position?.abbreviation ?? "",
      value: num(display),
      display,
    };
  });
}

export const fetchLeaders = async (season: number, def: LeaderDef, limit = 15) =>
  parseLeaders(
    await get(`${WEB}/byathlete?season=${season}&seasontype=2&category=${encodeURIComponent(def.category)}&sort=${encodeURIComponent(def.sort + ":desc")}&limit=${limit}`),
    def.sort,
  );

// ---------- playoffs proyectados ----------

export interface Picture {
  seeds: StandRow[]; // 1..7
  hunt: StandRow[]; // siguen con vida
  out: StandRow[]; // eliminados
}

export function playoffPicture(rows: StandRow[], conf: Conf): Picture {
  const list = rows.filter((r) => r.conf === conf).sort((a, b) => a.seed - b.seed || byRecord(a, b));
  return {
    seeds: list.slice(0, 7),
    hunt: list.slice(7).filter((r) => r.clinch !== "e"),
    out: list.slice(7).filter((r) => r.clinch === "e"),
  };
}

export const CLINCH_ES: Record<string, string> = {
  "*": "Mejor récord de conferencia",
  z: "Ganó su división",
  y: "Clasificó como comodín",
  x: "Clasificado a playoffs",
  e: "Eliminado",
};

export const ROUND_ES = ["", "Comodines", "Divisional", "Final de conferencia", "Super Bowl"];

// ---------- probabilidades (FPI de ESPN: simulaciones de la temporada, se actualiza a diario) ----------

export interface TeamOdds {
  team: NflTeam;
  playoffs: number; // 0..100
  division: number;
  divisional: number; // llegar a la ronda divisional
  confGame: number; // llegar a la final de conferencia
  superBowl: number; // llegar al Super Bowl
  title: number; // ganarlo
}

export interface OddsTable {
  updated: string | null;
  teams: TeamOdds[];
}

export function parseOdds(d: Any): OddsTable {
  const names: string[] = d?.categories?.find((c: Any) => c.name === "projections")?.names ?? [];
  const teams = (d?.teams ?? []).flatMap((t: Any) => {
    const values = t.categories?.find((c: Any) => c.name === "projections")?.values;
    if (!values) return [];
    const get = (n: string) => Number(values[names.indexOf(n)] ?? 0);
    return [{
      team: teamOf(t.team),
      playoffs: get("probmakeplayoffs"),
      division: get("probwindiv"),
      divisional: get("probmakedivplayoffs"),
      confGame: get("probmakeconfchamp"),
      superBowl: get("probmaketitlegame"),
      title: get("probwintitle"),
    }];
  });
  // Si ESPN cambia los nombres, mejor "sin datos" que una tabla de ceros
  return { updated: d?.lastUpdated ?? null, teams: names.includes("probmaketitlegame") ? teams : [] };
}

export const fetchOdds = async (season: number) =>
  parseOdds(await get(`https://site.web.api.espn.com/apis/fitt/v3/sports/football/nfl/powerindex?region=us&lang=en&season=${season}&limit=50`));

/** 59.2 → "59%", 6.1 → "6.1%", 0.02 → "<0.1%" */
export const fmtProb = (v: number) =>
  v <= 0 ? "0%" : v < 0.1 ? "<0.1%" : v < 10 ? `${Number(v.toFixed(1))}%` : v > 99 && v < 100 ? ">99%" : `${Math.round(v)}%`;
