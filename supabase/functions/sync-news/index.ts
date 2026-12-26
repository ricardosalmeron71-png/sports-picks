// Noticias (en español) y lesiones de los equipos y deportistas favoritos → notificaciones.
// Lo llama el cron cada 10 min durante el día. Solo revisa las ligas donde alguien tiene un favorito.
import { adminClient, chunk, type DB, isAuthorizedCron, json, loadLeagues, track } from "../_shared/db.ts";
import { getJson, type LeagueConf } from "../_shared/espn.ts";
import { type Fav, hasInjuries, injuryChanges, injuryNotices, type InjurySnapshot, newsNotices, type Notice, parseArticles, parseInjurySnapshot } from "../_shared/news.ts";

const SITE = "https://site.api.espn.com/apis/site/v2/sports";
const HOUR = 3600_000;

async function loadFavorites(db: DB): Promise<Fav[]> {
  const { data, error } = await db.from("favorites")
    .select("user_id, teams(id, league_id, external_id, name, display_name), athletes(id, league_id, external_id, display_name)").limit(5000);
  if (error) throw error;
  // deno-lint-ignore no-explicit-any
  return (data ?? []).flatMap((f: any): Fav[] => {
    const x = f.teams ?? f.athletes;
    if (!x?.external_id) return [];
    return [{ user_id: f.user_id, kind: f.teams ? "team" : "athlete", id: x.id, league_id: x.league_id, external_id: String(x.external_id), name: x.display_name, nick: x.name ?? null }];
  });
}

async function send(db: DB, notices: Notice[]) {
  for (const n of notices) {
    const { error } = await db.rpc("enqueue_notification", { p_user: n.user_id, p_kind: n.kind, p_title: n.title, p_body: n.body, p_data: n.data, p_dedupe: n.dedupe });
    if (error) throw error;
  }
}

async function news(db: DB, leagues: LeagueConf[], favs: Fav[]): Promise<number> {
  const found = (await Promise.all(leagues.map(async (l) => {
    const d = await getJson(`${SITE}/${l.espn_sport}/${l.espn_league}/news?limit=50&lang=es&region=mx`).catch((e) => (console.error("news", l.id, String(e)), null));
    return parseArticles(d, l.id).map((a) => ({ ...a, league_id: l.id }));
  }))).flat().filter((a) => Date.now() - Date.parse(a.published_at) < 12 * HOUR); // la noche completa, nunca noticias viejas
  if (!found.length) return 0;
  const { data: seen, error } = await db.from("news_items").select("id").in("id", found.map((a) => a.id));
  if (error) throw error;
  const known = new Set((seen ?? []).map((r) => r.id));
  const fresh = [...new Map(found.filter((a) => !known.has(a.id)).map((a) => [a.id, a])).values()];
  if (!fresh.length) return 0;
  const notices = newsNotices(fresh, favs);
  // Primero se guardan (el aviso abre la noticia desde aquí); si algo falla al avisar, se quitan para reintentar.
  for (const part of chunk(fresh, 200)) {
    const { error: e } = await db.from("news_items").upsert(part.map((a) => ({
      id: a.id, league_id: a.league_id, title: a.title, summary: a.summary, image: a.image, url: a.url, published_at: a.published_at,
    })), { onConflict: "id", ignoreDuplicates: true });
    if (e) throw e;
  }
  try {
    await send(db, notices);
  } catch (e) {
    await db.from("news_items").delete().in("id", fresh.map((a) => a.id));
    throw e;
  }
  await db.from("news_items").delete().lt("created_at", new Date(Date.now() - 60 * 24 * HOUR).toISOString());
  return notices.length;
}

async function injuries(db: DB, league: LeagueConf, favs: Fav[]): Promise<number> {
  const key = `injuries:${league.id}`;
  const { now, active } = parseInjurySnapshot(await getJson(`${SITE}/${league.espn_sport}/${league.espn_league}/injuries`));
  const { data: old, error } = await db.from("feed_state").select("value, updated_at").eq("key", key).maybeSingle();
  if (error) throw error;
  const prev = (old?.value ?? {}) as InjurySnapshot;
  const before = Object.keys(prev).length;
  if (Object.keys(now).length < before / 2) throw new Error(`lesiones ${league.id}: llegaron ${Object.keys(now).length} de ${before}, se ignora`);
  // La primera vez (o tras un día sin revisar) solo se toma la foto: no se avisa de lesiones viejas.
  const baseline = !old || Date.now() - Date.parse(old.updated_at) > 24 * HOUR;
  const stamp = new Date().toISOString().slice(0, 16);
  const notices = baseline ? [] : injuryNotices(league.id, injuryChanges(prev, now, active), favs, stamp);
  // Se guarda antes de avisar: si algo falla, mejor perder un aviso que repetirlo cada 10 minutos.
  const { error: e } = await db.from("feed_state").upsert({ key, value: now, updated_at: new Date().toISOString() });
  if (e) throw e;
  await send(db, notices);
  return notices.length;
}

Deno.serve(async (req) => {
  if (!isAuthorizedCron(req)) return json({ error: "unauthorized" }, 401);
  const db = adminClient();
  try {
    const favs = await loadFavorites(db);
    const ids = new Set(favs.map((f) => f.league_id));
    const leagues = (await loadLeagues(db)).filter((l) => ids.has(l.id) && l.espn_sport && l.espn_league);
    const results = await Promise.all([
      track(db, "sync-news", null, () => news(db, leagues, favs)),
      ...leagues.filter((l) => hasInjuries(l.id)).map((l) => track(db, "sync-injuries", l.id, () => injuries(db, l, favs))),
    ]);
    return json({ ok: results.every((r) => !r.error), results });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});
