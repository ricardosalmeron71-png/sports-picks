// Equipos de NBA/MLB agrupados por división.
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Logo, QueryState } from "@/components/nfl/common";
import { useLeagueRows } from "@/lib/espnQueries";
import type { HubLeague } from "@/lib/leagueData";
import { colors } from "@/lib/theme";

export function LeagueTeams({ league, season, onTeam }: { league: HubLeague; season: number; onTeam: (espnId: string) => void }) {
  const q = useLeagueRows(league, season);
  const rows = q.data ?? [];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <QueryState loading={q.isLoading} error={q.error} empty={!rows.length}>
        {[...new Set(rows.map((r) => r.division))].map((d) => (
          <View key={d} style={{ marginTop: 10 }}>
            <Text style={st.h}>{d}</Text>
            <View style={{ flexDirection: "row", gap: 6, paddingHorizontal: 12 }}>
              {rows.filter((r) => r.division === d).map((r) => (
                <Pressable key={r.team.id} onPress={() => onTeam(r.team.id)} style={st.tile}>
                  <Logo uri={r.team.logo} size={40} />
                  <Text style={st.name} numberOfLines={1} adjustsFontSizeToFit>{r.team.short}</Text>
                  <Text style={st.rec}>{r.w}-{r.l}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </QueryState>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  h: { color: colors.textDim, fontWeight: "900", fontSize: 12, textTransform: "uppercase", paddingHorizontal: 16, marginBottom: 6 },
  tile: { flex: 1, minWidth: 0, alignItems: "center", gap: 4, paddingVertical: 10, paddingHorizontal: 2, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  name: { color: colors.text, fontWeight: "800", fontSize: 10 },
  rec: { color: colors.textMuted, fontSize: 11 },
});
