// Rankings UFC (libra por libra + divisiones), campeones actuales e historial de títulos.
// Fuente: Wikipedia (wikitext de "UFC rankings" y "List of UFC champions"), que se actualiza
// cada semana con los rankings oficiales. Se enlaza cada peleador con su ficha (athletes) por nombre.
import { adminClient, chunk, isAuthorizedCron, json, track } from "../_shared/db.ts";
import { parseChampions, parseRankings } from "../_shared/ufcwiki.ts";

const UA = "sports-picks/1.0 (personal app)";
async function wiki(title: string): Promise<string> {
  const url = `https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(title)}&action=raw`;
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (r.ok) return await r.text();
    await new Promise((res) => setTimeout(res, 1500 * (i + 1)));
  }
  throw new Error(`Wikipedia ${title}: sin respuesta`);
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();

const DIV_ORDER = [
  "heavyweight", "light-heavyweight", "middleweight", "welterweight", "lightweight", "featherweight", "bantamweight", "flyweight",
  "womens-featherweight", "womens-bantamweight", "womens-flyweight", "womens-strawweight",
];

Deno.serve(async (req) => {
  if (!isAuthorizedCron(req)) return json({ error: "unauthorized" }, 401);
  const db = adminClient();

  const result = await track(db, "sync-ufc-rankings", "ufc", async () => {
    const [rk, ch] = await Promise.all([wiki("UFC rankings"), wiki("List of UFC champions")]);
    const { released, rows } = parseRankings(rk);
    const { current, reigns } = parseChampions(ch);
    if (rows.length < 20 || current.length < 5) throw new Error(`datos incompletos: ${rows.length} rankings, ${current.length} campeones`);

    // Índice de peleadores UFC por nombre normalizado.
    const byName = new Map<string, string>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from("athletes").select("id, full_name, display_name")
        .eq("league_id", "ufc").range(from, from + 999);
      if (error) throw error;
      for (const a of data ?? []) {
        for (const n of [a.full_name, a.display_name]) if (n && !byName.has(norm(n))) byName.set(norm(n), a.id);
      }
      if (!data || data.length < 1000) break;
    }
    const idOf = (name: string, wikiTitle?: string | null) =>
      byName.get(norm(name)) ?? (wikiTitle ? byName.get(norm(wikiTitle)) : undefined) ?? null;

    const now = new Date().toISOString();

    // Rankings: se reemplaza cada lista completa.
    const lists = new Map<string, typeof rows>();
    for (const r of rows) lists.set(r.list, [...(lists.get(r.list) ?? []), r]);
    const rankRows = [...lists.values()].flatMap((l) =>
      l.map((r, pos) => ({
        list: r.list, pos, list_name: r.list_name, gender: r.gender, rank: r.rank,
        is_champion: r.is_champion, is_interim: r.is_interim, fighter_name: r.fighter_name,
        athlete_id: idOf(r.fighter_name, r.wiki_title), country: r.country, record: r.record,
        trend: r.trend, trend_delta: r.trend_delta, weight_class: r.weight_class, note: r.note,
        released_on: released, updated_at: now,
      }))
    );
    for (const c of chunk(rankRows, 500)) {
      const { error } = await db.from("ufc_rankings").upsert(c, { onConflict: "list,pos" });
      if (error) throw error;
    }
    for (const [list, l] of lists) {
      await db.from("ufc_rankings").delete().eq("list", list).gte("pos", l.length);
    }

    // Campeones actuales.
    const champRows = current.map((c) => ({
      division_slug: c.division_slug, division: c.division, gender: c.gender,
      sort_order: DIV_ORDER.indexOf(c.division_slug) >= 0 ? DIV_ORDER.indexOf(c.division_slug) : 99,
      champion_name: c.champion_name, athlete_id: idOf(c.champion_name, c.wiki_title), country: c.country,
      since: c.since, defenses: c.defenses, updated_at: now,
    }));
    {
      const { error } = await db.from("ufc_champions").upsert(champRows, { onConflict: "division_slug" });
      if (error) throw error;
      const keep = champRows.map((c) => c.division_slug);
      await db.from("ufc_champions").delete().not("division_slug", "in", `(${keep.map((k) => `"${k}"`).join(",")})`);
    }

    // Historial de reinados.
    const reignRows = reigns.map((r) => ({
      division_slug: r.division_slug, seq: r.seq, division: r.division, gender: r.gender, ordinal: r.ordinal,
      champion_name: r.champion_name, athlete_id: idOf(r.champion_name, r.wiki_title), country: r.country,
      defeated: r.defeated, is_interim: r.is_interim, event: r.event, location: r.location, won_on: r.won_on,
      reign_days: r.reign_days, defenses: r.defenses, defense_list: r.defense_list, is_current: r.is_current,
      notes: r.notes, updated_at: now,
    }));
    for (const c of chunk(reignRows, 500)) {
      const { error } = await db.from("ufc_title_reigns").upsert(c, { onConflict: "division_slug,seq" });
      if (error) throw error;
    }
    const maxSeq = new Map<string, number>();
    for (const r of reigns) maxSeq.set(r.division_slug, Math.max(maxSeq.get(r.division_slug) ?? 0, r.seq));
    for (const [slug, max] of maxSeq) await db.from("ufc_title_reigns").delete().eq("division_slug", slug).gt("seq", max);

    return rankRows.length + champRows.length + reignRows.length;
  });
  return json({ ok: !result.error, result });
});
