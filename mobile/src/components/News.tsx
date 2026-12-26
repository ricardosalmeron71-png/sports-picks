// Noticias en español de ESPN: la primera en grande y las demás en lista. Se abren en el navegador.
import { Image } from "expo-image";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NewsItem } from "@/lib/espn";
import { useNews } from "@/lib/espnQueries";
import { colors } from "@/lib/theme";
import { timeAgo } from "@/lib/time";
import type { LeagueId } from "@/lib/types";
import { QueryState } from "./nfl/common";

const open = (n: NewsItem) => Linking.openURL(n.url).catch(() => {});

function Big({ n }: { n: NewsItem }) {
  return (
    <Pressable onPress={() => open(n)} accessibilityRole="link" style={({ pressed }) => [st.big, pressed && { opacity: 0.85 }]}>
      {n.image ? <Image source={{ uri: n.image }} style={{ width: "100%", aspectRatio: 16 / 9 }} contentFit="cover" transition={200} /> : null}
      <View style={{ padding: 14, gap: 6 }}>
        <Text style={st.bigTitle}>{n.title}</Text>
        {n.summary ? <Text style={st.summary} numberOfLines={3}>{n.summary}</Text> : null}
        <Text style={st.meta}>ESPN · {timeAgo(n.date)}</Text>
      </View>
    </Pressable>
  );
}

export function NewsRow({ n }: { n: NewsItem }) {
  return (
    <Pressable onPress={() => open(n)} accessibilityRole="link" style={({ pressed }) => [st.row, pressed && { opacity: 0.85 }]}>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={st.title} numberOfLines={3}>{n.title}</Text>
        <Text style={st.meta}>ESPN · {timeAgo(n.date)}</Text>
      </View>
      {n.image ? <Image source={{ uri: n.image }} style={st.thumb} contentFit="cover" transition={150} /> : null}
    </Pressable>
  );
}

export function LeagueNews({ league }: { league: LeagueId }) {
  const q = useNews(league);
  const [first, ...rest] = q.data ?? [];
  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 40 }}>
      <QueryState loading={q.isLoading} error={q.error} empty={!first} emptyText="No hay noticias por ahora">
        {first ? <Big n={first} /> : null}
        {rest.map((n) => <NewsRow key={n.id} n={n} />)}
      </QueryState>
    </ScrollView>
  );
}

/** Noticias que mencionan a un equipo (si no hay, no pinta nada). */
export function TeamNews({ league, teamId, title }: { league: LeagueId; teamId?: string; title: React.ReactNode }) {
  const q = useNews(league);
  const list = (q.data ?? []).filter((n) => teamId && n.teams.includes(teamId)).slice(0, 4);
  if (!list.length) return null;
  return <>{title}<View style={{ paddingHorizontal: 16, gap: 8 }}>{list.map((n) => <NewsRow key={n.id} n={n} />)}</View></>;
}

const st = StyleSheet.create({
  big: { borderRadius: 18, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  bigTitle: { color: colors.text, fontWeight: "900", fontSize: 19, lineHeight: 24 },
  summary: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  meta: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  row: { flexDirection: "row", gap: 12, alignItems: "center", padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.text, fontWeight: "800", fontSize: 14, lineHeight: 19 },
  thumb: { width: 96, height: 64, borderRadius: 10, backgroundColor: colors.cardAlt },
});
