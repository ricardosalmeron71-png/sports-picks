// Posiciones por división (8), conferencia o liga, de cualquier temporada desde 2002.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { byRecord, CLINCH_ES, type StandRow } from "@/lib/nfl";
import { useNflStandings } from "@/lib/nflQueries";
import { colors, series } from "@/lib/theme";
import { Chips, Logo, QueryState } from "./common";

type View_ = "division" | "conf" | "league";

export function NflStandings({ season: current, onTeam }: { season: number; onTeam: (espnId: string) => void }) {
  const [season, setSeason] = useState(current);
  const [view, setView] = useState<View_>("division");
  const q = useNflStandings(season);
  const rows = q.data ?? [];

  const groups: { title: string; rows: StandRow[] }[] = [];
  if (view === "division") {
    for (const d of [...new Set(rows.map((r) => r.division))].sort()) groups.push({ title: d, rows: rows.filter((r) => r.division === d).sort(byRecord) });
  } else if (view === "conf") {
    for (const c of ["AFC", "NFC"]) groups.push({ title: c, rows: rows.filter((r) => r.conf === c).sort((a, b) => a.seed - b.seed || byRecord(a, b)) });
  } else {
    groups.push({ title: "NFL", rows: [...rows].sort(byRecord) });
  }
  const seasons = Array.from({ length: current - 2002 + 1 }, (_, i) => current - i);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Chips options={[{ key: "division", label: "División" }, { key: "conf", label: "Conferencia" }, { key: "league", label: "Liga" }]} value={view} onChange={(v) => setView(v as View_)} />
      <Chips options={seasons.map((y) => ({ key: y, label: String(y) }))} value={season} onChange={setSeason} />
      <QueryState loading={q.isLoading} error={q.error} empty={!rows.length}>
        {groups.map((g) => (
          <View key={g.title} style={st.card}>
            <View style={[st.head, { backgroundColor: g.title.startsWith("AFC") ? "rgba(248,113,113,0.18)" : g.title.startsWith("NFC") ? "rgba(96,165,250,0.18)" : colors.cardAlt }]}>
              <Text style={st.title}>{g.title}</Text>
              <View style={{ flexDirection: "row" }}>
                {["G-P", "%", "DIF", "RCH"].map((h, i) => <Text key={h} style={[st.col, COLS[i]]}>{h}</Text>)}
              </View>
            </View>
            {g.rows.map((r, i) => (
              <Pressable key={r.team.id} onPress={() => onTeam(r.team.id)} style={[st.row, view === "conf" && i === 6 && st.cut]}>
                <Text style={st.pos}>{view === "conf" ? r.seed : i + 1}</Text>
                <Logo uri={r.team.logo} size={24} />
                <View style={{ flex: 1 }}>
                  <Text style={st.name} numberOfLines={1}>
                    {r.team.short}
                    {r.clinch ? <Text style={{ color: r.clinch === "e" ? colors.textMuted : colors.gold, fontSize: 11 }}>  {r.clinch}</Text> : null}
                  </Text>
                  <View style={st.pctTrack}><View style={{ width: `${r.pct * 100}%`, height: "100%", backgroundColor: r.clinch === "e" ? colors.textMuted : series[0] }} /></View>
                </View>
                <Text style={[st.val, COLS[0]]}>{r.w}-{r.l}{r.t ? `-${r.t}` : ""}</Text>
                <Text style={[st.val, COLS[1], { color: colors.textDim }]}>{r.pct.toFixed(3).replace(/^0/, "")}</Text>
                <Text style={[st.val, COLS[2], { color: r.diff > 0 ? colors.win : r.diff < 0 ? colors.loss : colors.textDim }]}>{r.diff > 0 ? `+${r.diff}` : r.diff}</Text>
                <Text style={[st.val, COLS[3], { color: r.streak.startsWith("W") ? colors.win : colors.loss }]}>{r.streak.replace("W", "G").replace("L", "P")}</Text>
              </Pressable>
            ))}
          </View>
        ))}
        <Text style={st.legend}>
          {Object.entries(CLINCH_ES).map(([k, v]) => `${k} = ${v}`).join(" · ")}
          {view === "conf" ? "\nLa línea marca el corte de playoffs (7 por conferencia)." : ""}
        </Text>
      </QueryState>
    </ScrollView>
  );
}

const COLS = [{ width: 52 }, { width: 40 }, { width: 40 }, { width: 32 }];

const st = StyleSheet.create({
  card: { marginHorizontal: 12, marginTop: 10, borderRadius: 14, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 10, paddingVertical: 8 },
  title: { color: colors.text, fontWeight: "900", fontSize: 13 },
  col: { color: colors.textMuted, fontSize: 10, fontWeight: "800", textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10, paddingVertical: 7, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cut: { borderBottomWidth: 2, borderBottomColor: colors.gold },
  pos: { width: 16, color: colors.textMuted, fontWeight: "800", fontSize: 11 },
  name: { color: colors.text, fontWeight: "800", fontSize: 13 },
  pctTrack: { height: 3, borderRadius: 2, backgroundColor: colors.cardAlt, marginTop: 3, overflow: "hidden" },
  val: { color: colors.text, fontSize: 12, fontWeight: "700", textAlign: "center", fontVariant: ["tabular-nums"] },
  legend: { color: colors.textMuted, fontSize: 10, paddingHorizontal: 16, marginTop: 10, lineHeight: 15 },
});
