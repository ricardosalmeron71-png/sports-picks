// Noticias y lesiones de ESPN: a quién le interesa cada una y qué cambió desde la última revisión.
// Lógica pura (sin base de datos) para poder probarla.
type Any = any; // eslint-disable-line

/** Id numérico de cada liga en ESPN: en el feed de MLB también vienen equipos de otras ligas con los mismos ids. */
const LEAGUE_NUM: Record<string, string> = { nfl: "28", nba: "46", mlb: "10" };
const TEAM_LEAGUES = ["nfl", "nba", "mlb"];
export const hasInjuries = (league: string) => TEAM_LEAGUES.includes(league);

export interface Fav { user_id: string; kind: "team" | "athlete"; id: string; league_id: string; external_id: string; name: string; nick: string | null }
export interface Article {
  id: string; title: string; summary: string; image: string | null; url: string; published_at: string;
  teams: string[]; athletes: string[]; video: boolean;
}

export function parseArticles(d: Any, league: string): Article[] {
  return (d?.articles ?? []).flatMap((a: Any): Article[] => {
    const url = a.links?.mobile?.href ?? a.links?.web?.href;
    const published = a.published ?? a.lastModified;
    if (!a.id || !a.headline || !published || !/^https:\/\//.test(url ?? "")) return [];
    const cats: Any[] = a.categories ?? [];
    const ids = (type: string, key: string) => [...new Set(cats.filter((c) => c.type === type && c[key]).map((c) => String(c[key])))];
    const own = (c: Any) => !LEAGUE_NUM[league] || String(c.uid ?? "").includes(`~l:${LEAGUE_NUM[league]}~`);
    return [{
      id: String(a.id), title: a.headline, summary: a.description ?? "", image: a.images?.find((i: Any) => i.url)?.url ?? null, url, published_at: published,
      teams: [...new Set(cats.filter((c) => c.type === "team" && c.teamId && own(c)).map((c) => String(c.teamId)))],
      athletes: ids("athlete", "athleteId"),
      video: a.type === "Media",
    }];
  });
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const says = (text: string, name: string | null) => !!name && norm(name).length > 2 && ` ${norm(text)} `.includes(` ${norm(name)} `);
const lastName = (n: string) => n.replace(/\s+(jr|sr|ii|iii)\.?$/i, "").split(/\s+/).pop()!;

/** ¿La noticia es de este favorito? Las notas generales (etiquetadas con media liga) solo cuentan si lo nombran en el título. */
export function isAbout(a: Article, f: Fav): boolean {
  const text = `${a.title}. ${a.summary}`;
  if (f.kind === "team") {
    if (a.video) return false; // clips de jugadas: serían decenas por juego
    return (a.teams.includes(f.external_id) && (a.teams.length <= 4 || says(a.title, f.nick))) || says(a.title, f.name);
  }
  if (a.video && TEAM_LEAGUES.includes(f.league_id)) return false;
  if (a.athletes.includes(f.external_id) && a.athletes.length <= 4) return true;
  // En F1 no hay dos pilotos con el mismo apellido, y ESPN casi nunca los etiqueta ("Checo Pérez")
  return says(text, f.name) || (f.league_id === "f1" && says(text, lastName(f.name)));
}

export interface Notice { user_id: string; kind: "news" | "injury"; title: string; body: string; data: Record<string, unknown>; dedupe: string }
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** Avisos de noticias: como mucho `max` por persona en cada revisión; las demás se juntan en uno. */
export function newsNotices(articles: (Article & { league_id: string })[], favs: Fav[], max = 3): Notice[] {
  const out: Notice[] = [];
  for (const user of new Set(favs.map((f) => f.user_id))) {
    const mine = favs.filter((f) => f.user_id === user);
    const hits = articles.map((a) => ({ a, who: mine.filter((f) => f.league_id === a.league_id && isAbout(a, f)) })).filter((x) => x.who.length)
      .sort((x, y) => y.a.published_at.localeCompare(x.a.published_at));
    const single = hits.length === max + 1 ? hits : hits.slice(0, max); // "1 noticia más" no ahorra nada
    for (const { a, who } of single) {
      out.push({
        user_id: user, kind: "news", title: `📰 ${who.slice(0, 2).map((f) => f.name).join(" y ")}`, body: clip(a.title, 160),
        data: { route: `/news/${a.id}`, ...(a.image ? { image: a.image } : {}) }, dedupe: `news:${a.id}`,
      });
    }
    const rest = hits.slice(single.length);
    if (rest.length) {
      out.push({
        user_id: user, kind: "news", title: `📰 ${rest.length} noticias más de tus favoritos`, body: clip(rest.map((r) => r.a.title).slice(0, 2).join(" · "), 160),
        data: { route: `/league/${rest[0].a.league_id}?tab=news` }, dedupe: `news+:${rest[0].a.id}`,
      });
    }
  }
  return out;
}

// ---------- lesiones ----------

const STATUS: Record<string, [string, string]> = {
  Out: ["🚑", "fuera"], Doubtful: ["⚠️", "muy dudoso"], Questionable: ["⚠️", "en duda"], "Day-To-Day": ["⚠️", "día a día"],
  "Injured Reserve": ["🚑", "a reserva de lesionados"], Suspension: ["⛔", "suspendido"],
};
const PART: Record<string, string> = {
  knee: "rodilla", ankle: "tobillo", hamstring: "isquiotibiales", concussion: "conmoción", quadriceps: "cuádriceps", quad: "cuádriceps", shoulder: "hombro",
  groin: "ingle", foot: "pie", neck: "cuello", back: "espalda", ribs: "costillas", rib: "costillas", calf: "pantorrilla", wrist: "muñeca", elbow: "codo",
  thumb: "pulgar", achilles: "tendón de Aquiles", abdomen: "abdomen", hand: "mano", oblique: "oblicuo", hip: "cadera", illness: "enfermedad", toe: "dedo del pie",
  heel: "talón", finger: "dedo", leg: "pierna", "lower leg": "pierna", pectoral: "pectoral", forearm: "antebrazo", biceps: "bíceps", triceps: "tríceps",
  eye: "ojo", chest: "pecho", head: "cabeza", thigh: "muslo", glute: "glúteo", arm: "brazo", personal: "asunto personal", rest: "descanso",
  "coach's decision": "decisión del entrenador", "not injury related": "no es lesión",
};

/** s = estado, n = nombre, t = equipo, p = parte del cuerpo (en español, si se conoce) */
export interface InjuryRow { s: string; n: string; t: string; p?: string }
export type InjurySnapshot = Record<string, InjuryRow>;

export function parseInjurySnapshot(d: Any): { now: InjurySnapshot; active: Set<string> } {
  const now: InjurySnapshot = {};
  const active = new Set<string>();
  for (const t of d?.injuries ?? []) {
    for (const i of t.injuries ?? []) {
      const href = (i.athlete?.links ?? []).map((l: Any) => String(l.href)).find((h: string) => /\/id\/\d+/.test(h)) ?? "";
      const id = i.athlete?.id ? String(i.athlete.id) : href.match(/\/id\/(\d+)/)?.[1];
      if (!id) continue;
      if (i.status === "Active") active.add(id);
      else if (STATUS[i.status] && !now[id]) {
        const p = PART[String(i.details?.type ?? "").toLowerCase()];
        now[id] = { s: i.status, n: i.athlete.displayName, t: String(t.id ?? t.team?.id ?? ""), ...(p ? { p } : {}) };
      }
    }
  }
  return { now, active };
}

export interface InjuryChange { athlete: string; team: string; name: string; icon: string; text: string }
export function injuryChanges(prev: InjurySnapshot, now: InjurySnapshot, active: Set<string>): InjuryChange[] {
  const out: InjuryChange[] = [];
  for (const [id, r] of Object.entries(now)) {
    if (prev[id]?.s === r.s) continue;
    out.push({ athlete: id, team: r.t, name: r.n, icon: STATUS[r.s][0], text: STATUS[r.s][1] + (r.p ? ` (${r.p})` : "") });
  }
  for (const [id, r] of Object.entries(prev)) {
    if (!now[id]) out.push({ athlete: id, team: r.t, name: r.n, icon: "✅", text: active.has(id) ? "ya puede jugar" : "salió del reporte de lesionados" });
  }
  return out;
}

/** Un aviso por equipo (con todos sus cambios juntos) y uno propio por cada jugador que se sigue. */
export function injuryNotices(league: string, changes: InjuryChange[], favs: Fav[], stamp: string): Notice[] {
  const out: Notice[] = [];
  const mine = favs.filter((f) => f.league_id === league);
  const followed = (u: string) => new Set(mine.filter((f) => f.user_id === u && f.kind === "athlete").map((f) => f.external_id));
  for (const f of mine) {
    if (f.kind === "athlete") {
      const c = changes.find((x) => x.athlete === f.external_id);
      if (c) out.push({ user_id: f.user_id, kind: "injury", title: `${c.icon} ${c.name}`, body: c.text[0].toUpperCase() + c.text.slice(1), data: { route: `/athlete/${f.id}` }, dedupe: `inj:${league}:a${c.athlete}:${stamp}` });
      continue;
    }
    const own = followed(f.user_id);
    const list = changes.filter((c) => c.team === f.external_id && !own.has(c.athlete));
    if (!list.length) continue;
    const lines = list.slice(0, 5).map((c) => `${c.icon} ${c.name}: ${c.text}`);
    if (list.length > 5) lines.push(`y ${list.length - 5} más`);
    out.push({ user_id: f.user_id, kind: "injury", title: `🏥 Lesiones · ${f.name}`, body: lines.join("\n"), data: { route: `/team/${f.id}` }, dedupe: `inj:${league}:t${f.external_id}:${stamp}` });
  }
  return out;
}
