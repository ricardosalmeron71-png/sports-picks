// Líderes individuales de la temporada: podio con fotos y barras.
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Avatar } from "@/components/ui";
import { type Leader, LEADERS } from "@/lib/nfl";
import { useNflLeaders } from "@/lib/nflQueries";
import { supabase } from "@/lib/supabase";
import { colors } from "@/lib/theme";
import { Chips, Panel, QueryState, nflStyles } from "./common";

export async function openPlayer(league: string, espnId: string) {
  const { data } = await supabase.from("athletes").select("id").eq("league_id", league).eq("external_id", espnId).maybeSingle();
  if (data?.id) router.push(`/athlete/${data.id}`);
}

export function NflLeaders({ season }: { season: number }) {
  const [key, setKey] = useState(LEADERS[0].key);
  const def = LEADERS.find((l) => l.key === key)!;
  const q = useNflLeaders(season, def);
  const list = q.data ?? [];

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Chips options={LEADERS.map((l) => ({ key: l.key, label: l.label }))} value={key} onChange={setKey} />
      <QueryState loading={q.isLoading} error={q.error} empty={!list.length}>
        <LeaderBoard league="nfl" list={list} title={def.label} subtitle={`Temporada ${season}`} />
      </QueryState>
    </ScrollView>
  );
}

/** Podio con fotos y barras. En estadísticas donde menos es mejor la barra se invierte. */
export function LeaderBoard({ league, list, title, subtitle, asc }: { league: string; list: Leader[]; title: string; subtitle: string; asc?: boolean }) {
  const max = Math.max(1e-9, ...list.map((l) => l.value));
  const best = Math.max(1e-9, list[0]?.value ?? 1);
  return (
    <>
      <View style={st.podium}>
        {[list[1], list[0], list[2]].map((l, i) => (l ? <PodiumSpot key={l.id} league={league} l={l} place={[2, 1, 3][i]} /> : null))}
      </View>
      <Panel title={title} subtitle={subtitle} icon="stats-chart">
        {list.map((l, i) => (
          <Pressable key={l.id} onPress={() => openPlayer(league, l.id)} style={st.row}>
            <Text style={st.rank}>{i + 1}</Text>
            <Avatar uri={l.headshot} name={l.name} size={32} />
            <View style={{ flex: 1 }}>
              <Text style={[nflStyles.bold, { fontSize: 13 }]} numberOfLines={1}>{l.name} <Text style={nflStyles.muted}>{l.team} · {l.position}</Text></Text>
              <View style={st.track}><View style={{ width: `${asc ? (best / Math.max(1e-9, l.value)) * 100 : (l.value / max) * 100}%`, height: "100%", borderRadius: 3, backgroundColor: i === 0 ? colors.gold : colors.primary }} /></View>
            </View>
            <Text style={st.value}>{l.display}</Text>
          </Pressable>
        ))}
      </Panel>
    </>
  );
}

function PodiumSpot({ league, l, place }: { league: string; l: Leader; place: number }) {
  const color = [colors.gold, colors.silver, colors.bronze][place - 1];
  return (
    <Pressable onPress={() => openPlayer(league, l.id)} style={{ flex: 1, alignItems: "center", gap: 4 }}>
      <View style={{ borderWidth: 3, borderColor: color, borderRadius: 999 }}>
        <Avatar uri={l.headshot} name={l.name} size={place === 1 ? 86 : 66} />
      </View>
      <Text style={[nflStyles.bold, { fontSize: 12, textAlign: "center" }]} numberOfLines={2}>{l.name}</Text>
      <Text style={nflStyles.muted}>{l.team}</Text>
      <View style={[st.block, { height: place === 1 ? 64 : place === 2 ? 48 : 36, backgroundColor: `${color}33`, borderColor: color }]}>
        <Text style={{ color, fontWeight: "900", fontSize: 17 }}>{l.display}</Text>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  podium: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 16, marginTop: 14 },
  block: { alignSelf: "stretch", borderTopWidth: 3, borderTopLeftRadius: 8, borderTopRightRadius: 8, alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 6 },
  rank: { width: 18, color: colors.textMuted, fontWeight: "900", fontSize: 12 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.cardAlt, marginTop: 4, overflow: "hidden" },
  value: { minWidth: 48, textAlign: "right", color: colors.text, fontWeight: "900", fontSize: 14, fontVariant: ["tabular-nums"] },
});
