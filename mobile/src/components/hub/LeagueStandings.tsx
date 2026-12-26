// Posiciones de NBA/MLB por división, conferencia o liga completa, de cualquier temporada reciente.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Chips, Logo, QueryState } from "@/components/nfl/common";
import { useLeagueRows } from "@/lib/espnQueries";
import { CONFS, type HubLeague, type Row } from "@/lib/leagueData";
import { colors, series } from "@/lib/theme";

type V = "division" | "conf" | "all";
const byPct = (a: Row, b: Row) => b.pct - a.pct || b.diff - a.diff;
/** Lugares que entran directo y, en la NBA, los de play-in */
export const CUTS: Record<HubLeague, { direct: number; playin: number }> = { nba: { direct: 6, playin: 10 }, mlb: { direct: 6, playin: 6 } };
export const seasonName = (l: HubLeague, y: number) => (l === "nba" ? `${y - 1}-${String(y).slice(2)}` : String(y));

export function LeagueStandings({ league, season: current, onTeam }: { league: HubLeague; season: number; onTeam: (espnId: string) => void }) {
  const [season, setSeason] = useState(current);
  const [view, setView] = useState<V>("division");
  const q = useLeagueRows(league, season);
  const rows = q.data ?? [];
  const groups: { title: string; rows: Row[] }[] =
    view === "division" ? [...new Set(rows.map((r) => r.division))].map((d) => ({ title: d, rows: rows.filter((r) => r.division === d).sort(byPct) }))
    : view === "conf" ? CONFS[league].map((c) => ({ title: league === "nba" ? `Conferencia ${c}` : `Liga ${c}`, rows: rows.filter((r) => r.conf === c).sort((a, b) => (a.seed || 99) - (b.seed || 99) || byPct(a, b)) }))
    : [{ title: league.toUpperCase(), rows: [...rows].sort(byPct) }];
  const cut = CUTS[league];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Chips options={[{ key: "division", label: "División" }, { key: "conf", label: league === "nba" ? "Conferencia" : "Liga" }, { key: "all", label: "Todos" }]} value={view} onChange={(v) => setView(v as V)} />
      <Chips options={Array.from({ length: 20 }, (_, i) => current - i).map((y) => ({ key: y, label: seasonName(league, y) }))} value={season} onChange={setSeason} />
      <QueryState loading={q.isLoading} error={q.error} empty={!rows.length}>
        {groups.map((g) => {
          const best = g.rows[0];
          return (
            <View key={g.title} style={st.card}>
              <View style={st.head}>
                <Text style={st.title}>{g.title}</Text>
                <View style={{ flexDirection: "row" }}>{["G-P", "JD", "DIF", "U10", "RCH"].map((h, i) => <Text key={h} style={[st.col, COLS[i]]}>{h}</Text>)}</View>
              </View>
              {g.rows.map((r, i) => {
                const gb = ((best.w - r.w) + (r.l - best.l)) / 2;
                return (
                  <Pressable key={r.team.id} onPress={() => onTeam(r.team.id)} style={[st.row, view === "conf" && i === cut.direct - 1 && st.cut, view === "conf" && cut.playin > cut.direct && i === cut.playin - 1 && [st.cut, { borderBottomColor: colors.bronze }]]}>
                    <Text style={st.pos}>{view === "conf" ? r.seed || i + 1 : i + 1}</Text>
                    <Logo uri={r.team.logo} size={24} />
                    <View style={{ flex: 1 }}>
                      <Text style={st.name} numberOfLines={1}>{r.team.short}{r.clinch && r.clinch !== "e" ? <Text style={{ color: colors.gold, fontSize: 11 }}>  ✓</Text> : null}</Text>
                      <View style={st.track}><View style={{ width: `${r.pct * 100}%`, height: "100%", backgroundColor: series[0] }} /></View>
                    </View>
                    <Text style={[st.val, COLS[0]]}>{r.w}-{r.l}</Text>
                    <Text style={[st.val, COLS[1], { color: colors.textDim }]}>{gb <= 0 ? "-" : gb % 1 ? gb.toFixed(1) : gb}</Text>
                    <Text style={[st.val, COLS[2], { color: r.diff > 0 ? colors.win : r.diff < 0 ? colors.loss : colors.textDim }]}>{r.diff > 0 ? `+${r.diff}` : r.diff}</Text>
                    <Text style={[st.val, COLS[3], { color: colors.textDim }]}>{r.last10}</Text>
                    <Text style={[st.val, COLS[4], { color: r.streak.startsWith("W") ? colors.win : colors.loss }]}>{r.streak.replace("W", "G").replace("L", "P")}</Text>
                  </Pressable>
                );
              })}
            </View>
          );
        })}
        <Text style={st.legend}>
          JD = juegos detrás del primero · DIF = {league === "nba" ? "puntos" : "carreras"} a favor menos en contra · U10 = últimos 10 · ✓ = clasificado
          {view === "conf" ? (league === "nba" ? "\nLínea dorada: directo a playoffs (6). Línea naranja: play-in (7 al 10)." : "\nLa línea marca los 6 que van a playoffs.") : ""}
        </Text>
      </QueryState>
    </ScrollView>
  );
}

const COLS = [{ width: 46 }, { width: 32 }, { width: 42 }, { width: 34 }, { width: 30 }];
const st = StyleSheet.create({
  card: { marginHorizontal: 12, marginTop: 10, borderRadius: 14, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.cardAlt },
  title: { color: colors.text, fontWeight: "900", fontSize: 13, flex: 1 },
  col: { color: colors.textMuted, fontSize: 10, fontWeight: "800", textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cut: { borderBottomWidth: 2, borderBottomColor: colors.gold },
  pos: { width: 16, color: colors.textMuted, fontWeight: "800", fontSize: 11 },
  name: { color: colors.text, fontWeight: "800", fontSize: 13 },
  track: { height: 3, borderRadius: 2, backgroundColor: colors.cardAlt, marginTop: 3, overflow: "hidden" },
  val: { color: colors.text, fontSize: 11, fontWeight: "700", textAlign: "center", fontVariant: ["tabular-nums"] },
  legend: { color: colors.textMuted, fontSize: 10, paddingHorizontal: 16, marginTop: 10, lineHeight: 15 },
});
