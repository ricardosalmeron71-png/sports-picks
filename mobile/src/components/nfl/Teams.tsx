// Los 32 equipos agrupados por división.
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { TeamLogo } from "@/components/ui";
import { useTeams } from "@/lib/api";
import { useNflNow, useNflStandings } from "@/lib/nflQueries";
import { colors, hex } from "@/lib/theme";
import { QueryState } from "./common";

export function NflTeams() {
  const teams = useTeams("nfl");
  const now = useNflNow();
  const standings = useNflStandings(now.data?.season);
  const byExt = new Map((teams.data ?? []).map((t) => [(t as { external_id?: string }).external_id, t]));
  const rows = standings.data ?? [];
  const divisions = [...new Set(rows.map((r) => r.division))].sort();
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <QueryState loading={standings.isLoading || teams.isLoading} error={standings.error} empty={!rows.length}>
        {divisions.map((d) => (
          <View key={d} style={{ marginTop: 10 }}>
            <Text style={st.h}>{d}</Text>
            <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 12 }}>
              {rows.filter((r) => r.division === d).map((r) => {
                const t = byExt.get(r.team.id);
                return (
                  <Pressable key={r.team.id} onPress={() => t && router.push(`/team/${t.id}`)} style={[st.tile, { borderColor: hex(t?.color, colors.border) }]}>
                    <TeamLogo uri={r.team.logo} name={r.team.abbr} size={44} />
                    <Text style={st.name} numberOfLines={1}>{r.team.short}</Text>
                    <Text style={st.rec}>{r.w}-{r.l}{r.t ? `-${r.t}` : ""}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </QueryState>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  h: { color: colors.textDim, fontWeight: "900", fontSize: 12, textTransform: "uppercase", paddingHorizontal: 16, marginBottom: 6 },
  tile: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 10, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1 },
  name: { color: colors.text, fontWeight: "800", fontSize: 11 },
  rec: { color: colors.textMuted, fontSize: 11 },
});
