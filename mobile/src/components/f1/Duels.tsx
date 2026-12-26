// Duelo entre compañeros: mismo coche, ¿quién fue mejor?
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Chips, Panel, QueryState, nflStyles } from "@/components/nfl/common";
import { useConstructors, useDuel } from "@/lib/espnQueries";
import { type Duel, F1_SEASON, type MateStats } from "@/lib/f1";
import { colors } from "@/lib/theme";

export function F1Duels() {
  const teams = useConstructors(F1_SEASON);
  const [pick, setPick] = useState<string | null>(null);
  const id = pick ?? teams.data?.[0]?.id;
  const team = teams.data?.find((t) => t.id === id);
  const q = useDuel(F1_SEASON, id);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <QueryState loading={teams.isLoading} error={teams.error} empty={!teams.data?.length}>
        <Chips options={(teams.data ?? []).map((t) => ({ key: t.id, label: t.name }))} value={id ?? ""} onChange={setPick} />
        <QueryState loading={q.isLoading} error={q.error} empty={!q.data} emptyText="Todavía no hay carreras de este equipo">
          {q.data && team ? <DuelView d={q.data} color={team.color} /> : null}
        </QueryState>
      </QueryState>
    </ScrollView>
  );
}

function DuelView({ d, color }: { d: Duel; color: string }) {
  const B = "#CBD5E1";
  const rows: [string, (m: MateStats) => number, ((n: number) => string)?, boolean?][] = [
    ["Adelante en clasificación", (m) => m.aheadQuali],
    ["Adelante en carrera", (m) => m.aheadRace],
    ["Puntos en carrera (sin sprints)", (m) => m.points],
    ["Victorias", (m) => m.wins],
    ["Podios", (m) => m.podiums],
    ["Mejor resultado", (m) => m.best || 99, (n) => (n === 99 ? "-" : `${n}º`), true],
    ["Posición promedio de llegada", (m) => m.avgFinish || 99, (n) => (n === 99 ? "-" : n.toFixed(1)), true],
    ["Salida promedio", (m) => m.avgGrid || 99, (n) => (n === 99 ? "-" : n.toFixed(1)), true],
    ["Abandonos", (m) => m.dnf, undefined, true],
  ];
  const won = rows.map(([, f, , asc]) => (f(d.a) === f(d.b) ? 0 : (f(d.a) > f(d.b)) !== !!asc ? 1 : -1));
  const score = [won.filter((x) => x === 1).length, won.filter((x) => x === -1).length];
  return (
    <>
      <View style={[st.hero, { borderColor: color }]}>
        {[d.a, d.b].map((m, i) => (
          <View key={m.id} style={{ flex: 1, alignItems: i ? "flex-end" : "flex-start" }}>
            <Text style={{ color: i ? B : color, fontWeight: "900", fontSize: 34, fontStyle: "italic" }}>{m.code}</Text>
            <Text style={[nflStyles.bold, { fontSize: 13, maxWidth: 110, textAlign: i ? "right" : "left" }]}>{m.name}</Text>
            <Text style={nflStyles.muted}>{m.races} carreras</Text>
          </View>
        ))}
        <View pointerEvents="none" style={st.vs}>
          <Text style={{ color: colors.text, fontWeight: "900", fontSize: 26 }}>{score[0]} - {score[1]}</Text>
          <Text style={nflStyles.muted}>en 9 rubros</Text>
        </View>
      </View>
      <Panel title="Cara a cara" subtitle="Mismo coche, mismas pistas" icon="git-compare">
        <View style={{ gap: 12 }}>
          {rows.map(([label, f, fmt, asc], i) => {
            const [a, b] = [f(d.a), f(d.b)];
            const share = asc ? (a + b ? (b / (a + b)) * 100 : 50) : a + b ? (a / (a + b)) * 100 : 50;
            return (
              <View key={label} style={{ gap: 4 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={[st.val, won[i] === 1 && { color }]}>{fmt ? fmt(a) : a}</Text>
                  <Text style={nflStyles.dim}>{label}</Text>
                  <Text style={[st.val, { textAlign: "right" }, won[i] === -1 && { color: B }]}>{fmt ? fmt(b) : b}</Text>
                </View>
                <View style={{ flexDirection: "row", height: 7, gap: 3 }}>
                  <View style={{ width: `${Math.min(97, Math.max(3, share))}%`, borderRadius: 3, backgroundColor: color, opacity: won[i] === -1 ? 0.4 : 1 }} />
                  <View style={{ flex: 1, borderRadius: 3, backgroundColor: B, opacity: won[i] === 1 ? 0.35 : 1 }} />
                </View>
              </View>
            );
          })}
        </View>
      </Panel>
      <Panel title="Carrera por carrera" subtitle="Posición final · AB = abandonó o no corrió" icon="list">
        {d.rounds.map((r, i) => {
          const w = r.a === null && r.b === null ? 0 : r.b === null || (r.a !== null && r.a < r.b) ? 1 : -1;
          return (
            <View key={i} style={st.round}>
              <Text style={[st.cell, w === 1 && { color, fontWeight: "900" }]}>{r.a ?? "AB"}</Text>
              <Text style={[nflStyles.dim, { flex: 1, textAlign: "center" }]}>{r.gp}</Text>
              <Text style={[st.cell, w === -1 && { color: B, fontWeight: "900" }]}>{r.b ?? "AB"}</Text>
            </View>
          );
        })}
        {d.others.length ? <Text style={[nflStyles.muted, { marginTop: 8 }]}>También corrió para el equipo: {d.others.join(", ")}.</Text> : null}
      </Panel>
    </>
  );
}

const st = StyleSheet.create({
  hero: { flexDirection: "row", margin: 12, marginBottom: 0, padding: 16, borderRadius: 18, borderWidth: 1.5, backgroundColor: colors.card },
  vs: { position: "absolute", left: 0, right: 0, top: 18, alignItems: "center" },
  val: { width: 52, color: colors.textDim, fontWeight: "900", fontSize: 14, fontVariant: ["tabular-nums"] },
  round: { flexDirection: "row", alignItems: "center", paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  cell: { width: 44, textAlign: "center", color: colors.textMuted, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
