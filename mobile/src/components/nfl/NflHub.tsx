// NFL Central: todo para el fanático en pestañas.
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Empty, Loading } from "@/components/ui";
import { useTeams } from "@/lib/api";
import { useNflNow } from "@/lib/nflQueries";
import { colors } from "@/lib/theme";
import { NflDashboard } from "./Dashboard";
import { NflGames } from "./Games";
import { NflHistory } from "./History";
import { NflLeaders } from "./Leaders";
import { NflRoad } from "./Road";
import { NflStandings } from "./Standings";
import { NflTeams } from "./Teams";

export type NflTab = "dashboard" | "games" | "standings" | "road" | "leaders" | "history" | "teams";

const TABS: { key: NflTab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "games", label: "Partidos", icon: "american-football" },
  { key: "road", label: "Playoffs", icon: "trophy" },
  { key: "standings", label: "Posiciones", icon: "podium" },
  { key: "dashboard", label: "Dashboard", icon: "stats-chart" },
  { key: "leaders", label: "Líderes", icon: "star" },
  { key: "history", label: "Historia", icon: "time" },
  { key: "teams", label: "Equipos", icon: "shield" },
];

export function NflHub() {
  const params = useLocalSearchParams<{ tab?: string; team?: string }>();
  const initial = TABS.find((t) => t.key === params.tab)?.key ?? "games";
  const [tab, setTab] = useState<NflTab>(initial);
  const [team, setTeam] = useState<string | null>(params.team ?? null);
  const now = useNflNow();
  const teams = useTeams("nfl");

  if (now.isLoading) return <Loading />;
  if (now.error || !now.data) return <Empty icon="cloud-offline-outline" title="No se pudo conectar con ESPN" subtitle="Revisa tu conexión e inténtalo de nuevo." />;
  const { season, seasonType, week } = now.data;

  // ESPN identifica equipos con su id; nuestra base usa uuid.
  const onTeam = (espnId: string) => {
    const t = teams.data?.find((x) => (x as { external_id?: string }).external_id === espnId);
    if (t) router.push(`/team/${t.id}`);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 8 }}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={[st.tab, tab === t.key && st.on]}>
            <Ionicons name={t.icon} size={16} color={tab === t.key ? colors.bg : colors.primary} />
            <Text style={[st.text, tab === t.key && { color: colors.bg }]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {tab === "games" ? <NflGames season={season} week={week} seasonType={seasonType} /> : null}
      {tab === "road" ? <NflRoad season={season} team={team} focus={!!params.team} onSelectTeam={setTeam} onTeam={onTeam} /> : null}
      {tab === "standings" ? <NflStandings season={season} onTeam={onTeam} /> : null}
      {tab === "dashboard" ? <NflDashboard season={season} week={seasonType === 2 ? week : 18} regularDone={seasonType !== 2} onTeam={onTeam} /> : null}
      {tab === "leaders" ? <NflLeaders season={season} /> : null}
      {tab === "history" ? <NflHistory /> : null}
      {tab === "teams" ? <NflTeams /> : null}
    </View>
  );
}

const st = StyleSheet.create({
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  text: { color: colors.text, fontWeight: "900", fontSize: 13 },
});
