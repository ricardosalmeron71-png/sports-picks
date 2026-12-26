// Campeonatos de pilotos y constructores, con la carrera por el título.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { TrendChart } from "@/components/Charts";
import { Avatar } from "@/components/ui";
import { Chips, Panel, QueryState, nflStyles } from "@/components/nfl/common";
import { openPlayer } from "@/components/nfl/Leaders";
import { useChampionship, useConstructors } from "@/lib/espnQueries";
import { F1_SEASON } from "@/lib/f1";
import { colors, series } from "@/lib/theme";

export function F1Championship() {
  const [view, setView] = useState<"drivers" | "teams">("drivers");
  const [season, setSeason] = useState(F1_SEASON);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Chips options={[{ key: "drivers", label: "Pilotos" }, { key: "teams", label: "Constructores" }]} value={view} onChange={setView} />
      <Chips options={Array.from({ length: 10 }, (_, i) => ({ key: F1_SEASON - i, label: String(F1_SEASON - i) }))} value={season} onChange={setSeason} />
      {view === "drivers" ? <Drivers season={season} /> : <Teams season={season} />}
    </ScrollView>
  );
}

function Drivers({ season }: { season: number }) {
  const q = useChampionship(season);
  const list = q.data?.drivers ?? [];
  const max = Math.max(1, list[0]?.points ?? 1);
  const top = list.slice(0, 5);
  return (
    <QueryState loading={q.isLoading} error={q.error} empty={!list.length}>
      {top[0]?.byRace.length > 1 ? (
        <Panel title="La carrera por el título" subtitle="Puntos acumulados de los 5 primeros (incluye sprints)" icon="trending-up">
          <TrendChart showDots={false} height={200} labels={top[0].byRace.map((r) => r.gp)}
            seriesData={top.map((d, i) => { let sum = 0; return { label: d.short, color: series[i], values: d.byRace.map((r) => (sum += r.pts)) }; })} />
        </Panel>
      ) : null}
      <Panel title="Campeonato de pilotos" subtitle={`Temporada ${season}`} icon="podium">
        {list.map((d, i) => (
          <Pressable key={d.id} onPress={() => openPlayer("f1", d.id)} style={st.row}>
            <Text style={[st.pos, i < 3 && { color: [colors.gold, colors.silver, colors.bronze][i] }]}>{d.rank || i + 1}</Text>
            <Avatar uri={d.flag} name={d.name} size={26} />
            <View style={{ flex: 1 }}>
              <Text style={[nflStyles.bold, { fontSize: 13 }]} numberOfLines={1}>{d.name}</Text>
              <View style={st.track}><View style={{ width: `${(d.points / max) * 100}%`, height: "100%", borderRadius: 3, backgroundColor: i < 5 ? series[i] : colors.primaryDim }} /></View>
            </View>
            <View style={{ alignItems: "flex-end", minWidth: 52 }}>
              <Text style={st.pts}>{d.points}</Text>
              {i ? <Text style={nflStyles.muted}>-{max - d.points}</Text> : null}
            </View>
          </Pressable>
        ))}
      </Panel>
    </QueryState>
  );
}

function Teams({ season }: { season: number }) {
  const q = useConstructors(season);
  const list = q.data ?? [];
  const max = Math.max(1, list[0]?.points ?? 1);
  return (
    <QueryState loading={q.isLoading} error={q.error} empty={!list.length}>
      <Panel title="Campeonato de constructores" subtitle={`Temporada ${season} · la suma de los dos pilotos`} icon="construct">
        <View style={{ gap: 12 }}>
          {list.map((t) => (
            <View key={t.id} style={{ gap: 5 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[st.pos, t.position <= 3 && { color: [colors.gold, colors.silver, colors.bronze][t.position - 1] }]}>{t.position}</Text>
                <View style={{ width: 5, height: 22, borderRadius: 3, backgroundColor: t.color }} />
                <Text style={[nflStyles.bold, { flex: 1, fontSize: 14 }]}>{t.name}</Text>
                {t.wins ? <Text style={nflStyles.dim}>🏁 {t.wins} {t.wins === 1 ? "victoria" : "victorias"}</Text> : null}
                <Text style={[st.pts, { minWidth: 48, textAlign: "right" }]}>{t.points}</Text>
              </View>
              <View style={[st.track, { height: 10, marginTop: 0 }]}><View style={{ width: `${Math.max(0.5, (t.points / max) * 100)}%`, height: "100%", borderRadius: 4, backgroundColor: t.color }} /></View>
            </View>
          ))}
        </View>
      </Panel>
    </QueryState>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 7 },
  pos: { width: 20, color: colors.textMuted, fontWeight: "900", fontSize: 13 },
  track: { height: 6, borderRadius: 4, backgroundColor: colors.cardAlt, marginTop: 5, overflow: "hidden" },
  pts: { color: colors.text, fontWeight: "900", fontSize: 16, fontVariant: ["tabular-nums"] },
});
