// Sección de peleadores UFC: rankings (libra por libra y por división), campeones actuales
// e historial de cada campeonato. Datos: tablas ufc_* (función sync-ufc-rankings, fuente Wikipedia).
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { holdSwipe } from "@/components/SwipeTabs";
import { Avatar, Chip, Empty, KPI, Loading } from "@/components/ui";
import { useUfcChampions, useUfcRankings, useUfcReigns } from "@/lib/api";
import { colors } from "@/lib/theme";
import type { UfcChampion, UfcRanking, UfcReign } from "@/lib/types";

// ---------- utilidades ----------

const DIV_ES: Record<string, string> = {
  Heavyweight: "Peso completo",
  "Light Heavyweight": "Semicompleto",
  Middleweight: "Peso medio",
  Welterweight: "Peso wélter",
  Lightweight: "Peso ligero",
  Featherweight: "Peso pluma",
  Bantamweight: "Peso gallo",
  Flyweight: "Peso mosca",
  Strawweight: "Peso paja",
  Superfight: "Superpelea",
};
export function divisionEs(d?: string | null): string {
  if (!d) return "";
  const women = /^women'?s\s+/i.test(d);
  const base = d.replace(/^women'?s\s+/i, "").replace(/\s*\(MMA\)/i, "").trim();
  const key = Object.keys(DIV_ES).find((k) => k.toLowerCase() === base.toLowerCase());
  const es = key ? DIV_ES[key] : base;
  return women ? `${es} femenil` : es;
}

// Códigos de país de Wikipedia ({{flagicon|XXX}}) → bandera emoji.
const ISO3: Record<string, string> = {
  USA: "US", BRA: "BR", RUS: "RU", AUS: "AU", NZL: "NZ", FRA: "FR", MEX: "MX", CAN: "CA", IRL: "IE", POL: "PL",
  CZE: "CZ", GEO: "GE", KAZ: "KZ", KGZ: "KG", UZB: "UZ", TJK: "TJ", ARM: "AM", AZE: "AZ", NGR: "NG", NGA: "NG",
  CMR: "CM", CHN: "CN", JPN: "JP", KOR: "KR", MYA: "MM", THA: "TH", PHI: "PH", NED: "NL", GER: "DE", SUI: "CH",
  SWE: "SE", NOR: "NO", DEN: "DK", ITA: "IT", ESP: "ES", POR: "PT", UKR: "UA", BLR: "BY", MDA: "MD", ROU: "RO",
  BUL: "BG", SRB: "RS", CRO: "HR", SVK: "SK", AUT: "AT", BEL: "BE", ISR: "IL", TUR: "TR", IRN: "IR", ARG: "AR",
  CHI: "CL", PER: "PE", COL: "CO", VEN: "VE", ECU: "EC", CUB: "CU", JAM: "JM", RSA: "ZA", ZAF: "ZA", COD: "CD",
  GHA: "GH", MAR: "MA", EGY: "EG", BRN: "BH", UAE: "AE", KSA: "SA", ISL: "IS", FIN: "FI", LTU: "LT", LAT: "LV",
  EST: "EE", HUN: "HU", GRE: "GR", ALB: "AL", MKD: "MK", BIH: "BA", MNE: "ME", SLO: "SI", MGL: "MN", HKG: "HK",
  TPE: "TW", INA: "ID", IND: "IN", PAK: "PK", AFG: "AF", SUR: "SR", DOM: "DO", PUR: "PR", HAI: "HT", PAN: "PA",
  CRC: "CR", URU: "UY", PAR: "PY", BOL: "BO", GUA: "GT", SLV: "SV", HON: "HN", NCA: "NI", TAN: "TZ", KEN: "KE",
  ANG: "AO", SEN: "SN", CIV: "CI", ALG: "DZ", TUN: "TN", LBN: "LB", JOR: "JO", IRQ: "IQ", SYR: "SY", CYP: "CY",
  ENG: "GB", SCO: "GB", WAL: "GB", NIR: "GB", GBR: "GB", SGP: "SG", VIE: "VN", FIJ: "FJ", SAM: "WS", TGA: "TO",
};
const SUBDIV: Record<string, string> = { ENG: "gbeng", SCO: "gbsct", WAL: "gbwls" };
export function flag(code?: string | null): string {
  if (!code) return "";
  const sub = SUBDIV[code];
  if (sub) return "\u{1F3F4}" + [...sub].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join("") + "\u{E007F}";
  const a2 = ISO3[code];
  if (!a2) return code;
  return [...a2].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join("");
}

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export function fmtDay(d?: string | null): string {
  if (!d) return "—";
  const [y, m, dd] = d.split("-").map(Number);
  return `${dd} ${MES[m - 1]} ${y}`;
}
const daysSince = (d?: string | null) => (d ? Math.max(0, Math.floor((Date.now() - Date.parse(`${d}T00:00:00Z`)) / 86_400_000)) : null);
export function fmtDuration(days?: number | null): string {
  if (days == null) return "—";
  if (days < 60) return `${days} días`;
  const y = Math.floor(days / 365);
  const m = Math.floor((days % 365) / 30.4);
  if (!y) return `${m} meses`;
  return m ? `${y} a ${m} m` : `${y} año${y > 1 ? "s" : ""}`;
}

const goAthlete = (id?: string | null) => (id ? () => router.push(`/athlete/${id}`) : undefined);

function Source({ date }: { date?: string | null }) {
  return (
    <Text style={st.source}>
      Fuente: Wikipedia (rankings oficiales UFC){date ? ` · actualizado ${fmtDay(date)}` : ""}
    </Text>
  );
}

function NotReady({ error }: { error: unknown }) {
  const msg = error instanceof Error ? error.message : "";
  const missing = /does not exist|schema cache|relation/i.test(msg);
  return (
    <Empty
      icon="trophy-outline"
      title={missing ? "Falta activar los rankings" : "Sin datos todavía"}
      subtitle={missing ? "Corre la migración 013 (ufc_rankings) en Supabase." : "Se cargan una vez al día desde Wikipedia."}
    />
  );
}

// ---------- Rankings ----------

function TrendIcon({ r }: { r: UfcRanking }) {
  if (r.trend === "up") return <Text style={[st.trend, { color: colors.win }]}>▲{r.trend_delta ?? ""}</Text>;
  if (r.trend === "down") return <Text style={[st.trend, { color: colors.loss }]}>▼{r.trend_delta ?? ""}</Text>;
  if (r.trend === "new") return <Text style={[st.trend, { color: colors.primary }]}>NEW</Text>;
  return <Text style={[st.trend, { color: colors.textMuted }]}>–</Text>;
}

function RankRow({ r }: { r: UfcRanking }) {
  const champ = r.is_champion || r.is_interim;
  return (
    <Pressable onPress={goAthlete(r.athlete_id)} style={[st.row, champ && { backgroundColor: "rgba(251,191,36,0.08)" }]}>
      <View style={[st.rankBox, champ && { backgroundColor: colors.gold }]}>
        {champ ? (
          <Ionicons name="trophy" size={14} color="#1A1300" />
        ) : (
          <Text style={st.rankNum}>{r.rank}</Text>
        )}
      </View>
      <Avatar uri={r.athletes?.headshot_url} name={r.fighter_name} size={42} />
      <View style={{ flex: 1 }}>
        <Text style={st.name} numberOfLines={1}>{flag(r.country)} {r.fighter_name}</Text>
        <Text style={st.sub} numberOfLines={1}>
          {r.record ?? ""}
          {r.list.startsWith("p4p") && r.weight_class ? ` · ${divisionEs(r.weight_class)}` : ""}
          {r.is_interim ? " · Campeón interino" : r.is_champion ? " · Campeón" : r.note && /champion/i.test(r.note) ? " · Campeón" : ""}
        </Text>
      </View>
      <TrendIcon r={r} />
    </Pressable>
  );
}

export function UfcRankingsView() {
  const q = useUfcRankings();
  const [list, setList] = useState("p4p-men");
  const lists = useMemo(() => {
    const m = new Map<string, { list: string; label: string; gender: string }>();
    for (const r of q.data ?? []) {
      if (!m.has(r.list)) {
        m.set(r.list, {
          list: r.list,
          gender: r.gender,
          label: r.list === "p4p-men" ? "Libra por libra" : r.list === "p4p-women" ? "Libra por libra femenil" : divisionEs((r.gender === "F" ? "Women's " : "") + r.list_name),
        });
      }
    }
    const all = [...m.values()];
    return [...all.filter((x) => x.list === "p4p-men"), ...all.filter((x) => x.list === "p4p-women"),
      ...all.filter((x) => !x.list.startsWith("p4p") && x.gender === "M"), ...all.filter((x) => !x.list.startsWith("p4p") && x.gender === "F")];
  }, [q.data]);
  const rows = (q.data ?? []).filter((r) => r.list === list);

  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data?.length) return <NotReady error={q.error} />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={st.chips}>
        {lists.map((l) => <Chip key={l.list} label={l.label} active={l.list === list} onPress={() => setList(l.list)} />)}
      </ScrollView>
      <FlatList
        data={rows}
        keyExtractor={(r) => `${r.list}-${r.pos}`}
        renderItem={({ item }) => <RankRow r={item} />}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40 }}
        ListFooterComponent={<Source date={rows[0]?.released_on} />}
      />
    </View>
  );
}

// ---------- Campeones actuales ----------

function ChampionCard({ c, reigns }: { c: UfcChampion; reigns: UfcReign[] }) {
  const days = daysSince(c.since);
  const titles = reigns.filter((r) => r.champion_name === c.champion_name && !r.is_interim).length;
  return (
    <Pressable onPress={goAthlete(c.athlete_id)} style={st.champCard}>
      <View style={st.beltTag}>
        <Ionicons name="trophy" size={11} color="#1A1300" />
        <Text style={st.beltText}>{divisionEs(c.division).toUpperCase()}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Avatar uri={c.athletes?.headshot_url} name={c.champion_name} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={[st.name, { fontSize: 17 }]} numberOfLines={1}>{flag(c.country)} {c.champion_name}</Text>
          <Text style={st.sub}>{c.athletes?.record_summary ?? ""}</Text>
          <Text style={[st.sub, { color: colors.text, marginTop: 4 }]}>
            Campeón desde <Text style={{ fontWeight: "800" }}>{fmtDay(c.since)}</Text>
          </Text>
        </View>
      </View>
      <View style={st.champStats}>
        <Stat label="Reinado" value={fmtDuration(days)} />
        <Stat label="Defensas" value={String(c.defenses)} />
        <Stat label="Veces campeón" value={String(Math.max(titles, 1))} />
      </View>
    </Pressable>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={{ color: colors.gold, fontWeight: "900", fontSize: 16 }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

export function UfcChampionsView() {
  const q = useUfcChampions();
  const reigns = useUfcReigns();
  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data?.length) return <NotReady error={q.error} />;
  const men = q.data.filter((c) => c.gender === "M");
  const women = q.data.filter((c) => c.gender === "F");
  const all = reigns.data ?? [];
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40, gap: 10 }}>
      <Text style={st.h}>Varonil</Text>
      {men.map((c) => <ChampionCard key={c.division_slug} c={c} reigns={all} />)}
      <Text style={st.h}>Femenil</Text>
      {women.map((c) => <ChampionCard key={c.division_slug} c={c} reigns={all} />)}
      <Source />
    </ScrollView>
  );
}

// ---------- Historial de campeonatos ----------

function ReignRow({ r }: { r: UfcReign }) {
  const [open, setOpen] = useState(false);
  const days = r.is_current ? daysSince(r.won_on) : r.reign_days;
  const expandable = r.defense_list.length > 0 || !!r.notes;
  return (
    <Pressable onPress={() => (expandable ? setOpen(!open) : goAthlete(r.athlete_id)?.())} style={[st.reign, r.is_current && { borderColor: colors.gold }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={[st.ord, r.is_interim && { backgroundColor: colors.cardAlt }, r.is_current && { backgroundColor: colors.gold }]}>
          <Text style={[st.ordText, r.is_current && { color: "#1A1300" }]}>{r.ordinal ?? "IC"}</Text>
        </View>
        <Pressable onPress={goAthlete(r.athlete_id)}>
          <Avatar uri={r.athletes?.headshot_url} name={r.champion_name} size={40} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={st.name} numberOfLines={1}>
            {flag(r.country)} {r.champion_name}
            {r.is_current ? <Text style={{ color: colors.gold }}>  · ACTUAL</Text> : null}
          </Text>
          <Text style={st.sub} numberOfLines={1}>
            {r.is_interim ? "Interino · " : ""}{fmtDay(r.won_on)}{r.event ? ` · ${r.event}` : ""}
          </Text>
          {r.defeated ? <Text style={st.sub} numberOfLines={1}>Venció a {r.defeated}</Text> : null}
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 13 }}>{fmtDuration(days)}</Text>
          <Text style={st.sub}>{r.defenses} def.</Text>
        </View>
        {expandable ? <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textMuted} /> : null}
      </View>
      {open ? (
        <View style={{ marginTop: 8, gap: 4, paddingLeft: 40 }}>
          {r.defense_list.map((d, i) => (
            <Text key={i} style={st.def}>
              {i + 1}. vs {d.opponent}{d.event ? ` · ${d.event}` : ""}{d.date ? ` · ${fmtDay(d.date)}` : ""}{d.note ? ` (${d.note})` : ""}
            </Text>
          ))}
          {r.notes ? <Text style={[st.def, { color: colors.textMuted, fontStyle: "italic" }]}>{r.notes}</Text> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

export function UfcHistoryView() {
  const q = useUfcReigns();
  const [div, setDiv] = useState<string | null>(null);
  const divisions = useMemo(() => {
    const m = new Map<string, { slug: string; name: string; gender: string }>();
    for (const r of q.data ?? []) if (!m.has(r.division_slug)) m.set(r.division_slug, { slug: r.division_slug, name: r.division, gender: r.gender });
    const order = ["heavyweight", "light-heavyweight", "middleweight", "welterweight", "lightweight", "featherweight", "bantamweight", "flyweight",
      "womens-bantamweight", "womens-flyweight", "womens-strawweight", "womens-featherweight", "superfight"];
    return [...m.values()].sort((a, b) => (order.indexOf(a.slug) + 100) % 100 - (order.indexOf(b.slug) + 100) % 100);
  }, [q.data]);
  const sel = div ?? divisions[0]?.slug ?? null;
  const rows = (q.data ?? []).filter((r) => r.division_slug === sel);
  const ordered = [...rows].reverse();
  const undisputed = rows.filter((r) => !r.is_interim);
  const mostDef = [...undisputed].sort((a, b) => b.defenses - a.defenses)[0];
  const longest = [...undisputed].sort((a, b) => (b.is_current ? daysSince(b.won_on)! : b.reign_days ?? 0) - (a.is_current ? daysSince(a.won_on)! : a.reign_days ?? 0))[0];
  const champs = new Set(undisputed.map((r) => r.champion_name)).size;

  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data?.length) return <NotReady error={q.error} />;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={st.chips}>
        {divisions.map((d) => <Chip key={d.slug} label={divisionEs(d.name)} active={d.slug === sel} onPress={() => setDiv(d.slug)} />)}
      </ScrollView>
      <FlatList
        data={ordered}
        keyExtractor={(r) => `${r.division_slug}-${r.seq}`}
        renderItem={({ item }) => <ReignRow r={item} />}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 40, gap: 8 }}
        ListHeaderComponent={
          rows.length ? (
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 4 }}>
              <KPI label="Campeones" value={champs} />
              <KPI label="Más defensas" value={mostDef?.defenses ?? 0} sub={mostDef?.champion_name} color={colors.gold} />
              <KPI label="Reinado más largo" value={fmtDuration(longest?.is_current ? daysSince(longest.won_on) : longest?.reign_days)} sub={longest?.champion_name} />
            </View>
          ) : undefined
        }
        ListFooterComponent={<Source />}
      />
    </View>
  );
}

const st = StyleSheet.create({
  chips: { paddingHorizontal: 16, gap: 6, paddingBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, borderRadius: 10 },
  rankBox: { width: 30, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: colors.cardAlt },
  rankNum: { color: colors.text, fontWeight: "900", fontSize: 13 },
  name: { color: colors.text, fontWeight: "800", fontSize: 14 },
  sub: { color: colors.textDim, fontSize: 12 },
  trend: { width: 34, textAlign: "right", fontWeight: "800", fontSize: 12 },
  source: { color: colors.textMuted, fontSize: 11, textAlign: "center", marginTop: 14 },
  h: { color: colors.textDim, fontWeight: "900", fontSize: 12, letterSpacing: 1, textTransform: "uppercase", marginTop: 6 },
  champCard: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: "rgba(251,191,36,0.45)", padding: 14, gap: 10 },
  beltTag: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.gold, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  beltText: { color: "#1A1300", fontWeight: "900", fontSize: 10, letterSpacing: 0.5 },
  champStats: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10 },
  reign: { backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 10 },
  ord: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryDim },
  ordText: { color: colors.text, fontWeight: "900", fontSize: 12 },
  def: { color: colors.textDim, fontSize: 12 },
});
