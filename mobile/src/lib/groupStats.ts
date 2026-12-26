// Competencia del grupo calculada con los picks ya calificados: tabla semanal, campeones, rachas e insignias.

export interface GradedPick {
  user_id: string;
  status: "won" | "lost" | "push" | "void";
  points: number;
  odds_price: number | null;
  is_lock?: boolean;
  starts_at: string;
}
export interface WeekScore { user: string; points: number; won: number; lost: number }
export interface Badge { icon: string; name: string; why: string }
export interface MemberStats { user: string; streak: number; best: number; titles: number; badges: Badge[] }

const DAY = 86400_000;
/** Semana de martes a lunes en UTC-7 (igual que pick_week en la base): devuelve el martes, aaaa-mm-dd. */
export function pickWeek(iso: string | number): string {
  const local = new Date(new Date(iso).getTime() - 7 * 3600_000);
  const sinceTuesday = (local.getUTCDay() + 5) % 7;
  return new Date(local.getTime() - sinceTuesday * DAY).toISOString().slice(0, 10);
}

export function weekTable(picks: GradedPick[], week: string): WeekScore[] {
  const m = new Map<string, WeekScore>();
  for (const p of picks) {
    if (pickWeek(p.starts_at) !== week) continue;
    const s = m.get(p.user_id) ?? { user: p.user_id, points: 0, won: 0, lost: 0 };
    s.points += Number(p.points);
    if (p.status === "won") s.won++;
    if (p.status === "lost") s.lost++;
    m.set(p.user_id, s);
  }
  return [...m.values()].sort((a, b) => b.points - a.points || b.won - a.won || a.lost - b.lost);
}

const same = (a: WeekScore, b: WeekScore) => a.points === b.points && a.won === b.won && a.lost === b.lost;

/** Campeones de las semanas ya cerradas, la más reciente primero. Si empatan en todo, comparten el título. */
export function champions(picks: GradedPick[], now = Date.now()): { week: string; winners: WeekScore[] }[] {
  const current = pickWeek(now);
  return [...new Set(picks.map((p) => pickWeek(p.starts_at)))].filter((w) => w < current).sort().reverse().flatMap((week) => {
    const t = weekTable(picks, week);
    if (!t.length || t[0].points <= 0) return [];
    return [{ week, winners: t.filter((x) => same(x, t[0])) }];
  });
}

export const BADGES: Badge[] = [
  { icon: "👑", name: "Rey de la semana", why: "Ganó una semana del grupo" },
  { icon: "🔥", name: "En llamas", why: "5 o más aciertos seguidos ahora mismo" },
  { icon: "💯", name: "Semana perfecta", why: "Acertó todo en una semana (mínimo 5 picks)" },
  { icon: "🎯", name: "Francotirador", why: "65% o más de aciertos con al menos 20 picks" },
  { icon: "🐶", name: "Cazasorpresas", why: "3 aciertos con momio de +150 o más" },
  { icon: "⭐", name: "Palabra de honor", why: "3 picks de confianza acertados" },
  { icon: "🏟️", name: "Veterano", why: "100 picks calificados" },
  { icon: "🧊", name: "Congelado", why: "5 o más fallos seguidos ahora mismo" },
];

export function memberStats(picks: GradedPick[], now = Date.now()): MemberStats[] {
  const champs = champions(picks, now);
  return [...new Set(picks.map((p) => p.user_id))].map((user) => {
    const mine = picks.filter((p) => p.user_id === user && (p.status === "won" || p.status === "lost")).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    let streak = 0; // positivo = aciertos seguidos, negativo = fallos seguidos
    let best = 0;
    for (const p of mine) {
      streak = p.status === "won" ? Math.max(0, streak) + 1 : Math.min(0, streak) - 1;
      best = Math.max(best, streak);
    }
    const won = mine.filter((p) => p.status === "won");
    const titles = champs.filter((c) => c.winners.some((w) => w.user === user)).length;
    const perfect = [...new Set(mine.map((p) => pickWeek(p.starts_at)))].some((w) => {
      const s = weekTable(mine, w)[0];
      return w < pickWeek(now) && s.lost === 0 && s.won >= 5;
    });
    const earned: Record<string, boolean> = {
      "👑": titles > 0, "🔥": streak >= 5, "💯": perfect, "🎯": mine.length >= 20 && won.length / mine.length >= 0.65,
      "🐶": won.filter((p) => (p.odds_price ?? 0) >= 150).length >= 3, "⭐": won.filter((p) => p.is_lock).length >= 3,
      "🏟️": mine.length >= 100, "🧊": streak <= -5,
    };
    return { user, streak, best, titles, badges: BADGES.filter((b) => earned[b.icon]) };
  });
}
