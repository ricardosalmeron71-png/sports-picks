// Tarjeta de un partido NFL: marcador por cuarto, líderes del juego y highlights en YouTube.
import { router } from "expo-router";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { HighlightsButton } from "@/components/Highlights";
import { Avatar, LiveBadge } from "@/components/ui";
import type { GameSide, NflGame } from "@/lib/nfl";
import { supabase } from "@/lib/supabase";
import { colors } from "@/lib/theme";
import { fmtDateTime } from "@/lib/time";
import { highlightQuery } from "@/lib/youtube";
import { Logo, nflStyles } from "./common";

/** Abre el detalle del partido en la app (si está en nuestra base) o el de ESPN. */
async function openGame(id: string) {
  const { data } = await supabase.from("events").select("id").eq("league_id", "nfl").eq("external_id", id).maybeSingle();
  if (data?.id) router.push(`/event/${data.id}`);
  else Linking.openURL(`https://www.espn.com/nfl/game/_/gameId/${id}`).catch(() => {});
}

export function GameCard({ g }: { g: NflGame }) {
  const periods = Math.max(4, g.home.quarters.length, g.away.quarters.length);
  const row = (s: GameSide) => (
    <View style={st.row}>
      <Logo uri={s.team.logo} size={30} />
      <View style={{ flex: 1 }}>
        <Text style={[st.team, g.state === "post" && !s.winner && { color: colors.textDim }]} numberOfLines={1}>{s.team.short}</Text>
        <Text style={nflStyles.muted}>{s.record}</Text>
      </View>
      {g.state !== "pre" ? Array.from({ length: periods }, (_, i) => <Text key={i} style={st.q}>{s.quarters[i] ?? "-"}</Text>) : null}
      {g.state !== "pre" ? <Text style={[st.score, g.state === "post" && !s.winner && { color: colors.textMuted }]}>{s.score}</Text> : null}
    </View>
  );
  return (
    <Pressable onPress={() => openGame(g.id)} style={[st.card, g.state === "in" && { borderColor: colors.live }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <Text style={[nflStyles.muted, { fontWeight: "800", flex: 1 }]} numberOfLines={1}>{g.headline ?? fmtDateTime(g.date)}</Text>
        {g.state === "in" ? <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><LiveBadge /><Text style={[nflStyles.dim, { color: colors.live }]}>{g.detail}</Text></View>
          : <Text style={nflStyles.dim}>{g.state === "post" ? g.detail : g.broadcast ?? ""}</Text>}
      </View>
      {g.state !== "pre" ? (
        <View style={[st.row, { marginBottom: 2 }]}>
          <View style={{ width: 30 }} /><View style={{ flex: 1 }} />
          {Array.from({ length: periods }, (_, i) => <Text key={i} style={[st.q, nflStyles.muted]}>{i < 4 ? i + 1 : "TE"}</Text>)}
          <Text style={[st.score, nflStyles.muted, { fontSize: 11 }]}>T</Text>
        </View>
      ) : null}
      {row(g.away)}
      {row(g.home)}
      {g.leaders.length ? (
        <View style={st.leaders}>
          {g.leaders.map((l) => (
            <View key={l.cat} style={{ flex: 1, alignItems: "center", gap: 3 }}>
              <Avatar uri={l.headshot} name={l.name} size={36} />
              <Text style={[nflStyles.muted, { fontWeight: "800" }]}>{l.cat.toUpperCase()}</Text>
              <Text style={[nflStyles.bold, { fontSize: 11 }]} numberOfLines={1}>{l.name}</Text>
              <Text style={[nflStyles.muted, { textAlign: "center" }]} numberOfLines={2}>{l.value}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={st.footer}>
        <Text style={[nflStyles.muted, { flex: 1 }]} numberOfLines={2}>
          {g.headline ? `${fmtDateTime(g.date)} · ` : ""}{g.venue ?? ""}{g.city ? `, ${g.city}` : ""}
        </Text>
        {g.state === "post" ? (
          <HighlightsButton compact label="Highlights" query={highlightQuery({ league: "nfl", away: g.away.team.name, home: g.home.team.name, date: g.date, extra: g.headline ?? `week ${g.week}` })} />
        ) : null}
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { marginHorizontal: 12, marginTop: 10, padding: 12, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 3 },
  team: { color: colors.text, fontWeight: "800", fontSize: 15 },
  q: { width: 20, textAlign: "center", color: colors.textDim, fontSize: 12, fontVariant: ["tabular-nums"] },
  score: { width: 34, textAlign: "right", color: colors.text, fontWeight: "900", fontSize: 20, fontVariant: ["tabular-nums"] },
  leaders: { flexDirection: "row", gap: 6, marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  footer: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
});
