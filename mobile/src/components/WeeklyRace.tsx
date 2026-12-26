// Competencia semanal del grupo: tabla de la semana, campeones anteriores, rachas e insignias.
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { holdSwipe } from "@/components/SwipeTabs";
import { Avatar, Card, SectionTitle } from "@/components/ui";
import { useGradedPicks } from "@/lib/api";
import { BADGES, champions, memberStats, pickWeek, weekTable } from "@/lib/groupStats";
import { colors } from "@/lib/theme";
import { fmtPts } from "@/lib/time";
import type { LeaderboardRow } from "@/lib/types";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const day = (iso: string, plus = 0) => { const d = new Date(Date.parse(iso) + plus * 86400_000); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

export function WeeklyRace({ groupId, members }: { groupId: string; members: LeaderboardRow[] }) {
  const { data } = useGradedPicks(groupId);
  const [legend, setLegend] = useState(false);
  if (!data) return null;
  const who = new Map(members.map((m) => [m.user_id, m]));
  const now = pickWeek(Date.now());
  const picks = data.filter((p) => who.has(p.user_id)); // sin quienes ya salieron del grupo
  const table = weekTable(picks, now);
  const past = champions(picks);
  const stats = memberStats(picks).sort((a, b) => b.titles - a.titles || b.badges.length - a.badges.length || b.best - a.best);
  const max = Math.max(1, ...table.map((t) => t.points));
  return (
    <>
      <SectionTitle title="Esta semana" icon="flame" />
      <Card style={{ marginHorizontal: 16, gap: 10 }}>
        <Text style={st.muted}>Del {day(now)} al {day(now, 6)} · el que más puntos junte es el campeón de la semana 👑</Text>
        {table.length ? table.map((t, i) => {
          const m = who.get(t.user)!;
          return (
            <View key={t.user} style={st.row}>
              <Text style={{ width: 20, textAlign: "center" }}>{i === 0 && t.points > 0 ? "👑" : <Text style={st.muted}>{i + 1}</Text>}</Text>
              <Avatar uri={m.avatar_url} name={m.display_name} size={30} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={st.name} numberOfLines={1}>{m.display_name} <Text style={st.muted}>{t.won}G {t.lost}P</Text></Text>
                <View style={st.track}><View style={{ width: `${Math.max(0, (t.points / max) * 100)}%`, height: "100%", borderRadius: 3, backgroundColor: i === 0 ? colors.gold : colors.primary }} /></View>
              </View>
              <Text style={st.pts}>{fmtPts(t.points)}</Text>
            </View>
          );
        }) : <Text style={st.dim}>Nadie tiene picks calificados esta semana. ¡Todos parten de cero!</Text>}
      </Card>

      {past.length ? (
        <>
          <SectionTitle title="Campeones de la semana" icon="trophy" />
          <ScrollView horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
            {past.slice(0, 20).map((c) => (
              <View key={c.week} style={st.champ}>
                <Text style={st.muted}>{day(c.week)} – {day(c.week, 6)}</Text>
                <View style={{ flexDirection: "row" }}>{c.winners.slice(0, 3).map((w, i) => <View key={w.user} style={{ marginLeft: i ? -12 : 0 }}><Avatar uri={who.get(w.user)?.avatar_url} name={who.get(w.user)?.display_name} size={44} /></View>)}</View>
                <Text style={[st.name, { textAlign: "center" }]} numberOfLines={2}>{c.winners.map((w) => who.get(w.user)?.display_name).join(" y ")}</Text>
                <Text style={{ color: colors.gold, fontWeight: "900" }}>{fmtPts(c.winners[0].points)} pts</Text>
              </View>
            ))}
          </ScrollView>
        </>
      ) : null}

      {stats.length ? (
        <>
          <SectionTitle title="Rachas e insignias" icon="ribbon" />
          <Card style={{ marginHorizontal: 16, paddingVertical: 4 }}>
            {stats.map((s) => {
              const m = who.get(s.user)!;
              return (
                <View key={s.user} style={[st.row, st.line]}>
                  <Avatar uri={m.avatar_url} name={m.display_name} size={34} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={st.name} numberOfLines={1}>{m.display_name}</Text>
                    <Text style={{ color: colors.gold, fontSize: 16, marginTop: 2, fontWeight: "800" }}>{s.badges.map((b) => (b.icon === "👑" && s.titles > 1 ? `👑×${s.titles}` : b.icon)).join("  ") || <Text style={st.muted}>Sin insignias todavía</Text>}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ fontWeight: "900", fontSize: 13, color: s.streak > 0 ? colors.win : s.streak < 0 ? colors.loss : colors.textMuted }}>
                      {s.streak > 0 ? `${s.streak} al hilo` : s.streak < 0 ? `${-s.streak} fallos` : "-"}
                    </Text>
                    <Text style={st.muted}>mejor racha: {s.best}</Text>
                  </View>
                </View>
              );
            })}
            <Text onPress={() => setLegend(!legend)} style={st.more}>{legend ? "Ocultar insignias" : "¿Cómo se ganan las insignias?"}</Text>
            {legend ? BADGES.map((b) => <Text key={b.icon} style={[st.dim, { paddingVertical: 4 }]}>{b.icon} <Text style={{ color: colors.text, fontWeight: "800" }}>{b.name}</Text> · {b.why}</Text>) : null}
          </Card>
        </>
      ) : null}
    </>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  line: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { color: colors.text, fontWeight: "800", fontSize: 13 },
  muted: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 18 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.cardAlt, overflow: "hidden", marginTop: 5 },
  pts: { color: colors.text, fontWeight: "900", fontSize: 17, minWidth: 36, textAlign: "right" },
  champ: { width: 124, alignItems: "center", gap: 7, padding: 12, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.gold },
  more: { color: colors.primary, fontWeight: "800", fontSize: 12, textAlign: "center", paddingVertical: 12 },
});
