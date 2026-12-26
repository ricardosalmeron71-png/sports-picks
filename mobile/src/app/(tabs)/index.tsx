// Inicio: en vivo, mis picks en juego, hoy y próximos (agrupados por día, hora UTC-7)
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { holdSwipe } from "@/components/SwipeTabs";
import { EventCard } from "@/components/EventCard";
import { MyPickCard } from "@/components/PickCards";
import { Avatar, Empty, H1, LeaguePill, Loading, SectionTitle } from "@/components/ui";
import { useEvents, useLeagues, useLiveEvents, useMyActivePicks, useMyFavorites, useNotifications } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { colors } from "@/lib/theme";
import { dayKey, offsetLabel, relativeDay } from "@/lib/time";
import type { LeagueId, SportEvent } from "@/lib/types";

export default function Home() {
  const { userId } = useAuth();
  const [league, setLeague] = useState<LeagueId | null>(null);
  const leagues = useLeagues();
  const live = useLiveEvents();
  const myPicks = useMyActivePicks(userId);
  const favs = useMyFavorites(userId);
  const notifs = useNotifications(userId);
  const unread = notifs.data?.filter((n) => !n.read_at).length ?? 0;

  const range = useMemo(() => {
    const from = new Date(Date.now() - 12 * 3600_000).toISOString();
    const to = new Date(Date.now() + 8 * 86400_000).toISOString();
    return { from, to };
  }, []);
  const upcoming = useEvents({ ...range, leagues: league ? [league] : undefined, status: ["scheduled", "live", "final", "delayed"] });
  const pastRange = useMemo(() => ({ from: new Date(Date.now() - 5 * 86400_000).toISOString(), to: new Date().toISOString() }), []);
  const past = useEvents({ ...pastRange, leagues: league ? [league] : undefined, status: ["final"], limit: 120 });

  const isLiveNow = (e: SportEvent) => !!e.competitions?.some((c) => c.status === "live");
  // Los juegos de mis favoritos van primero: en vivo, luego los más próximos
  const favItems = favs.data?.items ?? [];
  const favGames = (favs.data?.events ?? [])
    .filter((e) => (!league || e.league_id === league) && !["canceled", "postponed"].includes(e.status))
    .sort((a, b) => Number(isLiveNow(b)) - Number(isLiveNow(a)) || Number(a.status === "final") - Number(b.status === "final") || a.starts_at.localeCompare(b.starts_at))
    .slice(0, 5);
  // Solo lo que se está jugando ahora mismo, lo más reciente primero
  const liveList = (live.data ?? [])
    .filter((e) => isLiveNow(e) && (!league || e.league_id === league) && !favGames.some((f) => f.id === e.id))
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const sections = useMemo(() => {
    const groups = new Map<string, SportEvent[]>();
    for (const e of upcoming.data ?? []) {
      if (isLiveNow(e)) continue; // ya aparecen arriba
      if (e.status === "final" && dayKey(e.starts_at) !== dayKey(new Date())) continue;
      const k = dayKey(e.starts_at);
      groups.set(k, [...(groups.get(k) ?? []), e]);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, data]) => ({ title: relativeDay(data[0].starts_at), key: k, data }));
  }, [upcoming.data]);

  // Terminados antes de hoy (los de hoy ya salen en "Hoy"), lo más reciente primero
  const results = (past.data ?? [])
    .filter((e) => dayKey(e.starts_at) !== dayKey(new Date()))
    .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
    .slice(0, 10);

  const refreshing = upcoming.isRefetching || live.isRefetching;
  const onRefresh = () => {
    upcoming.refetch();
    live.refetch();
    myPicks.refetch();
    past.refetch();
    favs.refetch();
  };

  const activePicks = (myPicks.data ?? []).filter((p) => p.competitions.status === "live" || Date.parse(p.competitions.starts_at) - Date.now() < 86400_000);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.bg }}>
      <SectionList
        sections={sections}
        keyExtractor={(e) => e.id}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View>
            <View style={st.top}>
              <View>
                <H1>En vivo</H1>
                <Text style={{ color: colors.textDim, fontSize: 12 }}>Horarios en {offsetLabel()}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 14 }}>
                <Pressable onPress={() => router.push("/search")} hitSlop={10}>
                  <Ionicons name="search" size={24} color={colors.text} />
                </Pressable>
                <Pressable onPress={() => router.push("/notifications")} hitSlop={10}>
                  <Ionicons name="notifications" size={24} color={colors.text} />
                  {unread > 0 ? <View style={st.badge}><Text style={st.badgeText}>{unread > 9 ? "9+" : unread}</Text></View> : null}
                </Pressable>
              </View>
            </View>

            <ScrollView horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              <LeaguePill id="all" label="Todo" active={!league} onPress={() => setLeague(null)} />
              {(leagues.data ?? []).map((l) => (
                <LeaguePill key={l.id} id={l.id} label={l.short_name} logo={l.logo_url} active={league === l.id} onPress={() => setLeague(league === l.id ? null : l.id)} />
              ))}
            </ScrollView>

            {activePicks.length ? (
              <>
                <SectionTitle title="Mis picks en juego" icon="flash" />
                <ScrollView horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
                  {activePicks.map((p) => <MyPickCard key={p.id} pick={p} />)}
                </ScrollView>
              </>
            ) : null}

            {favs.data ? (
              <>
                <SectionTitle title="Mis favoritos" icon="star" />
                <ScrollView horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: 12 }}>
                  {favItems.map((f) => (
                    <Pressable key={f.id} onPress={() => router.push(f.kind === "team" ? `/team/${f.id}` : `/athlete/${f.id}`)} style={st.fav}>
                      <Avatar uri={f.image} name={f.name} size={52} />
                      <Text style={st.favName} numberOfLines={1}>{f.kind === "athlete" ? f.name.split(" ").slice(-1)[0] : f.name}</Text>
                    </Pressable>
                  ))}
                  <Pressable onPress={() => router.push("/search")} style={st.fav} accessibilityLabel="Agregar favoritos">
                    <View style={st.favAdd}><Ionicons name="add" size={26} color={colors.primary} /></View>
                    <Text style={st.favName}>Agregar</Text>
                  </Pressable>
                </ScrollView>
                {!favItems.length ? <Text style={st.hint}>Busca a tu equipo, peleador o piloto y toca la ⭐ en su ficha: sus juegos saldrán aquí primero.</Text>
                  : !favGames.length ? <Text style={st.hint}>Tus favoritos no tienen juegos programados en los próximos 30 días.</Text> : null}
                {favGames.map((e) => <EventCard key={`fav-${e.id}`} event={e} />)}
              </>
            ) : null}

            <SectionTitle title={`En vivo ahora${liveList.length ? ` (${liveList.length})` : ""}`} icon="radio" />
            {live.isLoading ? <Loading /> : liveList.length ? liveList.map((e) => <EventCard key={e.id} event={e} />) : (
              <Text style={{ color: colors.textMuted, paddingHorizontal: 16 }}>{favGames.some(isLiveNow) ? "No hay más eventos en vivo." : "No hay eventos en vivo en este momento."}</Text>
            )}
          </View>
        }
        renderSectionHeader={({ section }) => <SectionTitle title={section.title} icon="calendar" />}
        renderItem={({ item }) => <EventCard event={item} />}
        ListFooterComponent={
          results.length ? (
            <View>
              <SectionTitle title="Resultados y highlights" icon="logo-youtube" />
              {results.map((e) => <EventCard key={e.id} event={e} />)}
            </View>
          ) : undefined
        }
        ListEmptyComponent={upcoming.isLoading ? <Loading /> : <Empty title="Sin eventos próximos" subtitle="Cuando el backend sincronice el calendario aparecerán aquí." />}
        contentContainerStyle={{ paddingBottom: 40 }}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14 },
  fav: { width: 62, alignItems: "center", gap: 5 },
  favName: { color: colors.textDim, fontSize: 11, fontWeight: "700" },
  favAdd: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  hint: { color: colors.textMuted, paddingHorizontal: 16, paddingBottom: 6, fontSize: 13, lineHeight: 19 },
  badge: { position: "absolute", top: -6, right: -8, backgroundColor: colors.live, borderRadius: 9, minWidth: 18, height: 18, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "900" },
});
