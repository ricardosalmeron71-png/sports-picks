// Circuitos de la temporada: trazado, longitud, vueltas, curvas y récord.
import { Image } from "expo-image";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { KPI } from "@/components/ui";
import { Chips, QueryState, nflStyles } from "@/components/nfl/common";
import { useCalendar, useCircuit } from "@/lib/espnQueries";
import { countryEs, F1_SEASON, type GrandPrix } from "@/lib/f1";
import { colors } from "@/lib/theme";
import { countdown, fmtDate } from "@/lib/time";

export function F1Circuits() {
  const [season, setSeason] = useState<number | null>(null);
  const next = useCalendar(F1_SEASON + 1);
  const cur = useCalendar(F1_SEASON);
  const curDone = cur.data?.length ? cur.data.every((g) => g.state === "post") : false;
  const year = season ?? (curDone && next.data?.length ? F1_SEASON + 1 : F1_SEASON); // en pausa invernal, muestra lo que viene
  const q = year === F1_SEASON ? cur : next;
  const list = q.data ?? [];
  const upcoming = list.find((g) => g.state !== "post");
  const [open, setOpen] = useState<string | null>(null);
  const years = [...(next.data?.length ? [F1_SEASON + 1] : []), F1_SEASON];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      {years.length > 1 ? <Chips options={years.map((y) => ({ key: y, label: `Calendario ${y}` }))} value={year} onChange={(y) => { setSeason(y); setOpen(null); }} /> : null}
      <QueryState loading={cur.isLoading || q.isLoading} error={q.error} empty={!list.length}>
        {upcoming ? <Text style={st.next}>🏁 Sigue: {upcoming.name} · {countdown(upcoming.end)}</Text> : null}
        {list.map((g, i) => <GpCard key={g.id} g={g} n={i + 1} next={g.id === upcoming?.id} open={(open ?? upcoming?.id) === g.id} onPress={() => setOpen((open ?? upcoming?.id) === g.id ? "" : g.id)} />)}
      </QueryState>
    </ScrollView>
  );
}

function GpCard({ g, n, next, open, onPress }: { g: GrandPrix; n: number; next: boolean; open: boolean; onPress: () => void }) {
  return (
    <View style={[st.card, next && { borderColor: colors.primary }]}>
      <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }} accessibilityRole="button">
        <Text style={st.n}>{n}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[nflStyles.bold, { fontSize: 14 }]} numberOfLines={1}>{g.city ? `${g.city}, ` : ""}{countryEs(g.country)}</Text>
          <Text style={nflStyles.dim} numberOfLines={1}>{g.circuit}</Text>
        </View>
        <Text style={[nflStyles.muted, g.state === "post" && { color: colors.win }]}>{g.state === "post" ? "Corrida ✓" : fmtDate(g.end)}</Text>
      </Pressable>
      {open ? <CircuitDetail id={g.circuitId} /> : null}
    </View>
  );
}

function CircuitDetail({ id }: { id: string }) {
  const q = useCircuit(id);
  const c = q.data;
  return (
    <View style={{ padding: 12, paddingTop: 0, gap: 10 }}>
      <QueryState loading={q.isLoading} error={q.error} empty={!c}>
        {c ? (
          <>
            {c.map ? <View style={st.map}><Image source={{ uri: c.map }} style={{ width: "100%", aspectRatio: 16 / 9 }} contentFit="contain" transition={200} /></View> : null}
            <View style={{ flexDirection: "row", gap: 8 }}>
              <KPI label="Kilómetros" value={c.length.replace(/ ?km/i, "") || "-"} />
              <KPI label="Vueltas" value={c.laps || "-"} />
              <KPI label="Curvas" value={c.turns || "-"} />
            </View>
            {c.recordTime ? (
              <View style={st.record}>
                <Text style={{ fontSize: 24 }}>⏱️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.gold, fontWeight: "900", fontSize: 18 }}>{c.recordTime}</Text>
                  <Text style={nflStyles.dim}>Récord de vuelta{c.recordDriver ? ` · ${c.recordDriver}` : ""}{c.recordYear ? ` (${c.recordYear})` : ""}</Text>
                </View>
              </View>
            ) : null}
            <Text style={nflStyles.dim}>
              {[c.distance ? `Distancia de carrera: ${c.distance}` : "", `Sentido ${c.clockwise ? "horario" : "antihorario"}`, c.since ? `Desde ${c.since}` : ""].filter(Boolean).join(" · ")}
            </Text>
          </>
        ) : null}
      </QueryState>
    </View>
  );
}

const st = StyleSheet.create({
  next: { color: colors.primary, fontWeight: "900", paddingHorizontal: 16, paddingVertical: 10 },
  card: { marginHorizontal: 12, marginBottom: 8, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  n: { width: 26, textAlign: "center", color: colors.textMuted, fontWeight: "900", fontSize: 18, fontStyle: "italic" },
  map: { backgroundColor: "#FFF", borderRadius: 12, padding: 8, overflow: "hidden" },
  record: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 12, backgroundColor: colors.cardAlt },
});
