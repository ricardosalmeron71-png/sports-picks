// Quiniela de playoffs de la NFL: cuadro con re-siembra (el 1 juega contra la peor semilla viva) y puntos.
import type { Conf, NflGame, StandRow } from "./nfl";

export type Round = 1 | 2 | 3 | 4;
export const ROUND_LIST: Round[] = [1, 2, 3, 4];
/** Equipos (id de ESPN) que elegiste para ganar en cada ronda. */
export type BracketPicks = Record<Round, string[]>;
export interface Match { key: string; round: Round; conf?: Conf; a: StandRow | null; b: StandRow | null } // b = local (mejor semilla)
export type Seeds = Record<Conf, StandRow[]>;

export const ROUND_POINTS: Record<Round, number> = { 1: 1, 2: 2, 3: 4, 4: 8 };
export const MAX_POINTS = 6 * 1 + 4 * 2 + 2 * 4 + 8;
export const emptyPicks = (): BracketPicks => ({ 1: [], 2: [], 3: [], 4: [] });

/** Lo que llega de la base o del teléfono puede venir incompleto. */
export function readPicks(v: unknown): BracketPicks {
  const o = (v ?? {}) as Record<string, unknown>;
  const list = (r: Round) => (Array.isArray(o[r]) ? (o[r] as unknown[]).map(String) : []);
  return { 1: list(1), 2: list(2), 3: list(3), 4: list(4) };
}

const pair = (x?: StandRow, y?: StandRow) => (x && y ? (x.seed < y.seed ? { a: y, b: x } : { a: x, b: y }) : { a: x ?? null, b: y ?? null });

export function matches(seeds: Seeds, p: BracketPicks): Match[][] {
  const out: Match[][] = [[], [], [], []];
  const champs: (StandRow | undefined)[] = [];
  for (const conf of ["AFC", "NFC"] as const) {
    const s = seeds[conf];
    const wc = [[2, 7], [3, 6], [4, 5]].map(([hi, lo]): Match => ({ key: `${conf}1${hi}`, round: 1, conf, a: s[lo - 1] ?? null, b: s[hi - 1] ?? null }));
    out[0].push(...wc);
    const alive = s.filter((t) => p[1].includes(t.team.id)).sort((x, y) => x.seed - y.seed);
    const all = alive.length === 3;
    out[1].push(
      { key: `${conf}21`, round: 2, conf, a: all ? alive[2] : null, b: s[0] ?? null },
      { key: `${conf}22`, round: 2, conf, a: all ? alive[1] : null, b: all ? alive[0] : null },
    );
    const dv = s.filter((t) => p[2].includes(t.team.id));
    out[2].push({ key: `${conf}31`, round: 3, conf, ...(dv.length === 2 ? pair(dv[0], dv[1]) : { a: null, b: null }) });
    champs.push(s.find((t) => p[3].includes(t.team.id)));
  }
  out[3].push({ key: "SB", round: 4, a: champs[0] ?? null, b: champs[1] ?? null });
  return out;
}

export const winnerOf = (m: Match, p: BracketPicks): string | null =>
  !m.a || !m.b ? null : p[m.round].includes(m.a.team.id) ? m.a.team.id : p[m.round].includes(m.b.team.id) ? m.b.team.id : null;

/** Quita lo que ya no puede pasar (cambió un ganador o se movieron las semillas). */
export function prune(seeds: Seeds, p: BracketPicks): BracketPicks {
  const next: BracketPicks = { ...p };
  for (const r of ROUND_LIST) {
    next[r] = matches(seeds, next)[r - 1].flatMap((g) => {
      if (!g.a || !g.b) return [];
      const kept = [g.a.team.id, g.b.team.id].filter((t) => next[r].includes(t));
      return kept.length === 1 ? kept : []; // si los dos ya eran ganadores, hay que volver a elegir
    });
  }
  return next;
}

export function choose(seeds: Seeds, p: BracketPicks, m: Match, team: string): BracketPicks {
  if (!m.a || !m.b) return p;
  const others = p[m.round].filter((t) => t !== m.a!.team.id && t !== m.b!.team.id);
  return prune(seeds, { ...p, [m.round]: [...others, team] });
}

export const isComplete = (p: BracketPicks) => p[1].length === 6 && p[2].length === 4 && p[3].length === 2 && p[4].length === 1;
export const countPicks = (p: BracketPicks) => ROUND_LIST.reduce((n, r) => n + p[r].length, 0);

/** Ganadores reales por ronda y equipos eliminados. */
export function results(games: NflGame[]) {
  const winners = emptyPicks();
  const out = new Set<string>();
  let superBowlTotal: number | null = null;
  for (const g of games) {
    if (g.state !== "post") continue;
    const w = g.home.winner ? g.home : g.away.winner ? g.away : null;
    if (!w) continue;
    winners[g.week as Round]?.push(w.team.id);
    out.add((w === g.home ? g.away : g.home).team.id);
    if (g.week === 4) superBowlTotal = Number(g.home.score) + Number(g.away.score);
  }
  return { winners, out, superBowlTotal };
}

/** Puntos ganados y el máximo al que todavía puede llegar. */
export function score(p: BracketPicks, r: ReturnType<typeof results>) {
  let points = 0;
  let max = 0;
  let hits = 0;
  for (const round of ROUND_LIST) for (const t of p[round]) {
    const hit = r.winners[round].includes(t);
    if (hit) { points += ROUND_POINTS[round]; hits++; }
    if (hit || !r.out.has(t)) max += ROUND_POINTS[round];
  }
  return { points, max, hits };
}
