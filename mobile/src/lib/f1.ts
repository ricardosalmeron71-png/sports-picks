// Fórmula 1: campeonatos y circuitos (ESPN) y duelos entre compañeros (Jolpica, resultados oficiales).
import { type Any, get, num } from "./nfl";
import { hex, vivid } from "./theme";

const SITE = "https://site.api.espn.com/apis/site/v2/sports/racing/f1";
const CORE = "https://sports.core.api.espn.com/v2/sports/racing/leagues/f1";
const JOLPICA = "https://api.jolpi.ca/ergast/f1";

export interface ChampRow { id: string; name: string; short: string; image: string | null; flag: string | null; color: string; rank: number; points: number; byRace: { gp: string; pts: number }[] }
export interface Championship { drivers: ChampRow[]; teams: ChampRow[] }

export function parseChampionship(d: Any): Championship {
  const rows = (name: RegExp): ChampRow[] => {
    const c = (d?.children ?? []).find((x: Any) => name.test(x.name));
    return (c?.standings?.entries ?? []).map((e: Any) => {
      const who = e.athlete ?? e.team ?? {};
      const val = (n: string) => num(e.stats?.find((s: Any) => s.name === n)?.displayValue);
      return {
        id: String(who.id), name: who.displayName ?? who.name, short: who.shortDisplayName ?? who.shortName ?? who.abbreviation ?? who.displayName,
        image: who.headshot?.href ?? null, flag: who.flag?.href ?? null, color: vivid(who.color), rank: val("rank"),
        points: val("championshipPts") || val("points"),
        byRace: (e.stats ?? []).filter((s: Any) => s.played).map((s: Any) => ({ gp: s.name, pts: num(s.displayValue) })),
      };
    }).sort((a: ChampRow, b: ChampRow) => a.rank - b.rank);
  };
  return { drivers: rows(/driver/i), teams: rows(/constructor/i) };
}

export const fetchChampionship = async (season: number) =>
  parseChampionship(await get(`https://site.api.espn.com/apis/v2/sports/racing/f1/standings?season=${season}`));

// ---------- calendario y circuitos ----------

export interface GrandPrix { id: string; name: string; date: string; end: string; state: "pre" | "in" | "post"; circuitId: string; circuit: string; city: string; country: string }

export const parseCalendar = (d: Any): GrandPrix[] =>
  (d?.events ?? []).map((e: Any) => {
    const cs: Any[] = e.competitions ?? [];
    return {
      id: String(e.id), name: e.shortName ?? e.name, date: e.date, end: cs.at(-1)?.date ?? e.endDate ?? e.date,
      state: e.status?.type?.state ?? "pre", circuitId: String(e.circuit?.id ?? ""), circuit: e.circuit?.fullName ?? "",
      city: e.circuit?.address?.city ?? "", country: e.circuit?.address?.country ?? "",
    };
  });

export const fetchCalendar = async (season: number) => parseCalendar(await get(`${SITE}/scoreboard?dates=${season}&limit=60`));

export interface Circuit { name: string; length: string; distance: string; laps: number; turns: number; clockwise: boolean; since: number; recordTime: string; recordYear: number; recordDriver: string; map: string | null; photo: string | null }

export async function fetchCircuit(id: string): Promise<Circuit> {
  const c = await get(`${CORE}/circuits/${id}`);
  const ref = String(c.fastestLapDriver?.$ref ?? "").replace(/^http:/, "https:").replace(".pvt", ".com");
  const driver = ref.startsWith("https://sports.core.api.espn.com/") ? await get(ref).catch(() => null) : null;
  const img = (rel: string, ext: string) => c.diagrams?.find((x: Any) => x.rel?.includes(rel) && x.href?.endsWith(ext))?.href ?? null;
  return {
    name: c.fullName, length: c.length ?? "", distance: c.distance ?? "", laps: num(c.laps), turns: num(c.turns), clockwise: !/counter/i.test(c.direction ?? ""),
    since: num(c.established), recordTime: c.fastestLapTime ?? "", recordYear: num(c.fastestLapYear), recordDriver: driver?.displayName ?? "",
    map: img("circuit", ".jpg"), photo: img("day", ".jpg"),
  };
}

// ---------- compañeros de equipo ----------

const COUNTRY: Record<string, string> = {
  Australia: "Australia", China: "China", Japan: "Japón", Bahrain: "Baréin", "Saudi Arabia": "Arabia Saudita", USA: "EE. UU.", "United States": "EE. UU.", Canada: "Canadá", Monaco: "Mónaco",
  Spain: "España", Austria: "Austria", UK: "Gran Bretaña", Britain: "Gran Bretaña", "Great Britain": "Gran Bretaña", "United Kingdom": "Gran Bretaña", England: "Gran Bretaña", Belgium: "Bélgica", Hungary: "Hungría", Netherlands: "Países Bajos", Italy: "Italia",
  Azerbaijan: "Azerbaiyán", Singapore: "Singapur", Malaysia: "Malasia", Mexico: "México", Brazil: "Brasil", Qatar: "Catar", UAE: "Abu Dabi", "United Arab Emirates": "Abu Dabi", Portugal: "Portugal", Turkey: "Turquía", "Türkiye": "Turquía",
};
export const countryEs = (c: string) => COUNTRY[c] ?? c;
const gpName = (r: Any) => { const l = r.Circuit?.Location ?? {}; return ["USA", "Spain"].includes(l.country) ? l.locality : countryEs(l.country ?? r.raceName); };

export interface Constructor { id: string; name: string; points: number; wins: number; position: number; color: string }
export const TEAM_COLORS: Record<string, string> = {
  mercedes: "00D2BE", ferrari: "EF1A2D", red_bull: "4781D7", mclaren: "FF8000", aston_martin: "229971", alpine: "00A1E8", williams: "1868DB",
  rb: "6C98FF", haas: "B6BABD", audi: "F50537", cadillac: "C8AA6E", sauber: "01C00E",
};

export async function fetchConstructors(season: number): Promise<Constructor[]> {
  const d = await get(`${JOLPICA}/${season}/constructorstandings.json`);
  return (d.MRData?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings ?? []).map((x: Any) => ({
    id: x.Constructor.constructorId, name: x.Constructor.constructorId === "rb" ? "Racing Bulls" : x.Constructor.name.replace(/ F1 Team$/, ""), points: num(x.points), wins: num(x.wins), position: num(x.position), color: hex(TEAM_COLORS[x.Constructor.constructorId], "#22D3EE"),
  }));
}

export interface MateStats { id: string; name: string; code: string; races: number; points: number; best: number; podiums: number; wins: number; dnf: number; avgFinish: number; avgGrid: number; aheadRace: number; aheadQuali: number }
export interface Duel { a: MateStats; b: MateStats; rounds: { gp: string; a: number | null; b: number | null }[]; others: string[] }

/** Compara a los dos pilotos que más corrieron juntos. Solo cuentan carreras y clasificaciones donde estuvieron los dos. */
export function parseDuel(results: Any, qualifying: Any): Duel | null {
  const races: Any[] = results?.MRData?.RaceTable?.Races ?? [];
  const quali: Any[] = qualifying?.MRData?.RaceTable?.Races ?? [];
  const count = new Map<string, { n: number; d: Any }>();
  for (const r of races) for (const x of r.Results ?? []) count.set(x.Driver.driverId, { n: (count.get(x.Driver.driverId)?.n ?? 0) + 1, d: x.Driver });
  const top = [...count.values()].sort((x, y) => y.n - x.n);
  if (top.length < 2) return null;
  const finished = (x: Any) => /^\d+$/.test(x?.positionText ?? "");
  const make = (me: string, other: string, d: Any): MateStats => {
    const mine = races.flatMap((r) => (r.Results ?? []).filter((x: Any) => x.Driver.driverId === me));
    const fin = mine.filter(finished);
    const grid = mine.map((x) => num(x.grid)).filter((g) => g > 0);
    const both = (list: Any[], key: string) => list.map((r) => [r[key]?.find((x: Any) => x.Driver.driverId === me), r[key]?.find((x: Any) => x.Driver.driverId === other)]).filter(([x, y]) => x && y);
    const avg = (v: number[]) => (v.length ? v.reduce((p, q) => p + q, 0) / v.length : 0);
    return {
      id: me, name: `${d.givenName} ${d.familyName}`, code: d.code ?? d.familyName.slice(0, 3).toUpperCase(), races: mine.length,
      points: mine.reduce((p, x) => p + num(x.points), 0), best: fin.length ? Math.min(...fin.map((x) => num(x.position))) : 0,
      podiums: fin.filter((x) => num(x.position) <= 3).length, wins: fin.filter((x) => num(x.position) === 1).length, dnf: mine.length - fin.length,
      avgFinish: avg(fin.map((x) => num(x.position))), avgGrid: avg(grid),
      aheadRace: both(races, "Results").filter(([x, y]) => num(x.position) < num(y.position)).length,
      aheadQuali: both(quali, "QualifyingResults").filter(([x, y]) => num(x.position) < num(y.position)).length,
    };
  };
  const [p, q] = [top[0].d, top[1].d];
  const pos = (r: Any, id: string) => { const x = r.Results?.find((y: Any) => y.Driver.driverId === id); return finished(x) ? num(x.position) : null; };
  return {
    a: make(p.driverId, q.driverId, p), b: make(q.driverId, p.driverId, q),
    rounds: races.map((r) => ({ gp: gpName(r), a: pos(r, p.driverId), b: pos(r, q.driverId) })),
    others: top.slice(2).map((x) => `${x.d.givenName} ${x.d.familyName}`),
  };
}

export async function fetchDuel(season: number, constructor: string) {
  const base = `${JOLPICA}/${season}/constructors/${constructor}`;
  const [r, q] = await Promise.all([get(`${base}/results.json?limit=100`), get(`${base}/qualifying.json?limit=100`)]);
  return parseDuel(r, q);
}

/** Última temporada con carreras corridas: en enero y febrero sigue siendo la del año pasado. */
export const F1_SEASON = new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear();
