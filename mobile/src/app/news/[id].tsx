// Una noticia abierta desde una notificación: foto, resumen y botón para leerla completa en ESPN
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Linking, ScrollView, Text, View } from "react-native";
import { Button, Empty, Loading } from "@/components/ui";
import { useNewsItem } from "@/lib/api";
import { colors, leagueColor } from "@/lib/theme";
import { timeAgo } from "@/lib/time";

export default function NewsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: n, isLoading } = useNewsItem(id);
  if (isLoading) return <Loading />;
  if (!n) return <Empty icon="newspaper-outline" title="Esta noticia ya no está disponible" subtitle="Las noticias se guardan 60 días." />;
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 40 }}>
      <Stack.Screen options={{ title: "Noticia" }} />
      {n.image ? <Image source={{ uri: n.image }} style={{ width: "100%", aspectRatio: 16 / 9, backgroundColor: colors.cardAlt }} contentFit="cover" transition={200} /> : null}
      <View style={{ padding: 16, gap: 12 }}>
        <View style={{ alignSelf: "flex-start", backgroundColor: leagueColor[n.league_id], borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text style={{ color: "#fff", fontWeight: "900", fontSize: 12 }}>{n.league_id.toUpperCase()}</Text>
        </View>
        <Text style={{ color: colors.text, fontWeight: "900", fontSize: 24, lineHeight: 30 }}>{n.title}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "700" }}>ESPN · {timeAgo(n.published_at)}</Text>
        {n.summary ? <Text style={{ color: colors.textDim, fontSize: 16, lineHeight: 24 }}>{n.summary}</Text> : null}
        <Button title="Leer completa en ESPN" icon="open" onPress={() => Linking.openURL(n.url).catch(() => {})} />
        <Button title="Más noticias" variant="ghost" icon="newspaper" onPress={() => router.push(`/league/${n.league_id}?tab=news` as never)} />
      </View>
    </ScrollView>
  );
}
