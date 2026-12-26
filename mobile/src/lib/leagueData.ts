// NBA y MLB directo de ESPN: posiciones por división, estadísticas por equipo, líderes, playoffs y probabilidades.
import { type Any, get, type LeaderDef, type NflTeam, num, parseLeaders, parseTeamStats, teamOf } from "./nfl";

export type HubLeague = "nba" | "mlb";
const PATH: Record<HubLeague, string> = { nba: "basketball/nba", mlb: "baseball/mlb" };
const site = (l: HubLeague) => `https://site.api.espn.com/apis/site/v2/sports/${PATH[l]}`;
const stats = (l: HubLeague) => `https://site.web.api.espn.com/apis/common/v3/sports/${PATH[l]}/statistics`;

export interface Row {
  team: NflTeam;
  conf: string; // Este / Oeste · Americana / Nacional
  division: string;
  seed: number;
  w: number;
  l: number;
  pct: number;
  gb: string;
  diff: number;
  streak: string;
  home: string;
  road: string;
  last10: string;
  clinch: string;
}

const CONF: Record<string, string> = { "Eastern Conference": "Este", "Western Conference": "Oeste", "American League": "Americana", "National League": "Nacional" };
const DIV: Record<string, string> = {
  Atlantic: "Atlántico", Central: "Central", Southeast: "Sureste", Northwest: "Noroeste", Pacific: "Pacífico", Southwest: "Suroeste",
  "American League East": "Americana Este", "American League Central": "Americana Central", "American League West": "Americana Oeste",
  "National League East": "Nacional Este", "National League Central": "Nacional Central", "National League West": "Nacional Oeste",
};
export const CONFS: Record<HubLeague, [string, string]> = { nba: ["Este", "Oeste"], mlb: ["Americana", "Nacional"] };

export function parseRows(d: Any): Row[] {
  const out: Row[] = [];
  for (const c of d?.children ?? []) {
    for (const div of c.children?.length ? c.children : [c]) {
      for (const e of div.standings?.entries ?? []) {
        const s: Record<string, string> = {};
        for (const x of e.stats ?? []) s[x.name] = String(x.displayValue ?? "");
        out.push({
          team: teamOf(e.team), conf: CONF[c.name] ?? c.name, division: DIV[div.name] ?? div.name,
          seed: num(s.playoffSeed), w: num(s.wins), l: num(s.losses), pct: num(s.winPercent), gb: s.divisionGamesBehind ?? s.gamesBehind ?? "-",
          diff: num(s.pointDifferential), streak: s.streak ?? "", home: s.Home ?? "-", road: s.Road ?? "-", last10: s["Last Ten Games"] ?? "-", clinch: s.clincher ?? "",
        });
      }
    }
  }
  return out;
}

export const fetchRows = async (l: HubLeague, season?: number) =>
  parseRows(await get(`https://site.api.espn.com/apis/v2/sports/${PATH[l]}/standings?level=3${season ? `&season=${season}` : ""}`));

/** Temporada con datos: si la nueva todavía no empieza (MLB en invierno), usa la anterior. */
export async function fetchSeason(l: HubLeague) {
  const d = await get(`${site(l)}/scoreboard`);
  const year = num(d.leagues?.[0]?.season?.year);
  const type = num(d.season?.type ?? d.leagues?.[0]?.season?.type?.type);
  const started = type >= 2 && (await fetchRows(l, year).catch(() => [])).some((r) => r.w + r.l > 0);
  return { season: started ? year : year - 1, over: !started || type === 4, playoffs: started && type === 3 };
}

export const fetchLeagueStats = async (l: HubLeague, season: number) => parseTeamStats(await get(`${stats(l)}/byteam?season=${season}&seasontype=2`));

export interface LeagueLeaderDef extends LeaderDef { asc?: boolean }
export const LEAGUE_LEADERS: Record<HubLeague, LeagueLeaderDef[]> = {
  nba: [
    { key: "pts", label: "Puntos", category: "offensive", sort: "offensive.avgPoints" },
    { key: "reb", label: "Rebotes", category: "general", sort: "general.avgRebounds" },
    { key: "ast", label: "Asistencias", category: "offensive", sort: "offensive.avgAssists" },
    { key: "stl", label: "Robos", category: "defensive", sort: "defensive.avgSteals" },
    { key: "blk", label: "Tapones", category: "defensive", sort: "defensive.avgBlocks" },
    { key: "3pm", label: "Triples", category: "offensive", sort: "offensive.avgThreePointFieldGoalsMade" },
    { key: "fg", label: "% de campo", category: "offensive", sort: "offensive.fieldGoalPct" },
    { key: "ft", label: "% tiros libres", category: "offensive", sort: "offensive.freeThrowPct" },
    { key: "dd", label: "Dobles-dobles", category: "general", sort: "general.doubleDouble" },
    { key: "td", label: "Triples-dobles", category: "general", sort: "general.tripleDouble" },
  ],
  mlb: [
    { key: "hr", label: "Jonrones", category: "batting", sort: "batting.homeRuns" },
    { key: "avg", label: "Promedio", category: "batting", sort: "batting.avg" },
    { key: "rbi", label: "Impulsadas", category: "batting", sort: "batting.RBIs" },
    { key: "ops", label: "OPS", category: "batting", sort: "batting.OPS" },
    { key: "h", label: "Hits", category: "batting", sort: "batting.hits" },
    { key: "sb", label: "Bases robadas", category: "batting", sort: "batting.stolenBases" },
    { key: "war", label: "WAR", category: "batting", sort: "batting.WARBR" },
    { key: "era", label: "Efectividad", category: "pitching", sort: "pitching.ERA", asc: true },
    { key: "k", label: "Ponches", category: "pitching", sort: "pitching.strikeouts" },
    { key: "w", label: "Ganados", category: "pitching", sort: "pitching.wins" },
    { key: "sv", label: "Salvados", category: "pitching", sort: "pitching.saves" },
    { key: "whip", label: "WHIP", category: "pitching", sort: "pitching.WHIP", asc: true },
  ],
};

export const fetchLeagueLeaders = async (l: HubLeague, season: number, def: LeagueLeaderDef, limit = 15) =>
  parseLeaders(
    await get(`${stats(l)}/byathlete?season=${season}&seasontype=2&category=${def.category}&sort=${encodeURIComponent(`${def.sort}:${def.asc ? "asc" : "desc"}`)}&limit=${limit}`),
    def.sort,
  );

// ---------- playoffs: series ----------

export interface SeriesSide { abbr: string; logo: string; wins: number; winner: boolean }
export interface Series { key: string; round: number; conf?: string; a: SeriesSide; b: SeriesSide; first: string; done: boolean }

export const ROUNDS: Record<HubLeague, string[]> = {
  nba: ["", "1ra ronda", "Semifinal conf.", "Final conf.", "Finales NBA"],
  mlb: ["", "Comodines", "Divisional", "Campeonato", "Serie Mundial"],
};

export function roundOf(l: HubLeague, headline: string): { round: number; conf?: string } | null {
  const h = headline.toLowerCase();
  if (l === "nba") {
    const conf = h.startsWith("east") ? "Este" : h.startsWith("west") ? "Oeste" : undefined;
    if (/nba finals/.test(h)) return { round: 4 };
    if (!conf) return null;
    return { round: /1st round|first round/.test(h) ? 1 : /semifinal/.test(h) ? 2 : /final/.test(h) ? 3 : 0, conf };
  }
  const conf = h.startsWith("al") ? "Americana" : h.startsWith("nl") ? "Nacional" : undefined;
  if (/world series/.test(h)) return { round: 4 };
  if (!conf) return null;
  return { round: /^.lwc|wild ?card/.test(h) ? 1 : /^.lds|division/.test(h) ? 2 : /^.lcs|championship/.test(h) ? 3 : 0, conf };
}

/** Agrupa los juegos de postemporada en series y las acomoda para que el cuadro se lea de corrido. */
export function parseSeries(l: HubLeague, events: Any[]): Series[][] {
  const m = new Map<string, Series>();
  for (const e of [...events].sort((x, y) => String(x.date).localeCompare(String(y.date)))) {
    if (num(e.season?.type) !== 3) continue;
    const c = e.competitions?.[0];
    const at = roundOf(l, c?.notes?.[0]?.headline ?? "");
    const ks: Any[] = c?.competitors ?? [];
    if (!at?.round || ks.length !== 2 || ks.some((k) => !k.team?.abbreviation || k.team.abbreviation === "TBD" || num(k.team.id) < 0)) continue;
    const ids = ks.map((k) => String(k.team.id)).sort();
    const key = `${at.round}-${ids.join("-")}`;
    const side = (k: Any): SeriesSide => ({ abbr: k.team.abbreviation, logo: k.team.logo ?? "", wins: 0, winner: false });
    const s = m.get(key) ?? { key, ...at, a: side(ks[0]), b: side(ks[1]), first: e.date, done: false };
    if (c.status?.type?.state === "post") for (const k of ks) if (k.winner) (s.a.abbr === k.team.abbreviation ? s.a : s.b).wins++;
    m.set(key, s);
    const need = Math.floor(num(c.series?.totalCompetitions) / 2) + 1;
    if (need > 1 && Math.max(s.a.wins, s.b.wins) >= need) s.done = true;
    else if (num(c.series?.totalCompetitions) === 1 && s.a.wins + s.b.wins === 1) s.done = true;
    if (s.done) (s.a.wins > s.b.wins ? s.a : s.b).winner = true;
  }
  const rounds = [1, 2, 3, 4].map((r) => [...m.values()].filter((s) => s.round === r).sort((x, y) => (x.conf ?? "").localeCompare(y.conf ?? "") || x.first.localeCompare(y.first)));
  for (let r = 3; r > 0; r--) {
    const order = rounds[r].flatMap((s) => [s.a.abbr, s.b.abbr]);
    const pos = (s: Series) => { const i = order.findIndex((t) => t === s.a.abbr || t === s.b.abbr); return i < 0 ? 99 : i; };
    if (order.length) rounds[r - 1].sort((x, y) => pos(x) - pos(y));
  }
  return rounds;
}

export async function fetchSeries(l: HubLeague, season: number): Promise<Series[][]> {
  const months = l === "mlb" ? [9, 10, 11] : season === 2020 ? [8, 9, 10] : [4, 5, 6, 7];
  const pages = await Promise.all(months.map((mo) => get(`${site(l)}/scoreboard?dates=${season}${String(mo).padStart(2, "0")}&limit=600`).catch(() => ({ events: [] }))));
  return parseSeries(l, pages.flatMap((p: Any) => p.events ?? []));
}

// ---------- probabilidades NBA (BPI) ----------

export interface NbaOdds { team: NflTeam; wins: number; playoffs: number; semis: number; conf: number; finals: number; title: number }

const pct = (v: unknown) => {
  const s = String(v ?? "");
  if (s.startsWith("<")) return 0.05;
  if (s.startsWith(">")) return 99.95;
  return num(s.replace("%", ""));
};

export function parseNbaOdds(d: Any): NbaOdds[] {
  const names: Record<string, string[]> = {};
  for (const c of d?.categories ?? []) names[c.name] = c.names;
  return (d?.teams ?? []).map((t: Any) => {
    const v = (cat: string, k: string) => t.categories?.find((c: Any) => c.name === cat)?.totals?.[names[cat]?.indexOf(k) ?? -1];
    return {
      team: teamOf(t.team), wins: num(v("projections", "projectedw")), playoffs: pct(v("playoffs", "probmakeplayoffs")), semis: pct(v("playoffs", "probmakeconfsemi")),
      conf: pct(v("playoffs", "probmakeconfchamp")), finals: pct(v("playoffs", "probmaketitlegame")), title: pct(v("playoffs", "probwintitle")),
    };
  });
}

export const fetchNbaOdds = async (season: number) =>
  parseNbaOdds(await get(`https://site.web.api.espn.com/apis/fitt/v3/sports/basketball/nba/powerindex?region=us&lang=en&season=${season}&limit=50`));
