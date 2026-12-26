// Centro de NBA y MLB: partidos, posiciones, playoffs, gráficas, líderes, lesiones, noticias y equipos.
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { SwipeTabs } from "@/components/SwipeTabs";
import { EventCard } from "@/components/EventCard";
import { InjuryBoard } from "@/components/Injuries";
import { LeagueNews } from "@/components/News";
import { Chips, TabBar, type TabDef } from "@/components/nfl/common";
import { Empty, Loading } from "@/components/ui";
import { useEvents, useTeams } from "@/lib/api";
import { useLeagueSeason } from "@/lib/espnQueries";
import type { HubLeague } from "@/lib/leagueData";
import type { LeagueId } from "@/lib/types";
import { LeagueDashboard } from "./LeagueDashboard";
import { LeagueLeaders } from "./LeagueLeaders";
import { LeaguePlayoffs } from "./LeaguePlayoffs";
import { LeagueStandings } from "./LeagueStandings";
import { LeagueTeams } from "./LeagueTeams";

type Tab = "games" | "playoffs" | "standings" | "dashboard" | "leaders" | "injuries" | "news" | "teams";

const TABS: TabDef<Tab>[] = [
  { key: "games", label: "Partidos", icon: "calendar" },
  { key: "standings", label: "Posiciones", icon: "podium" },
  { key: "playoffs", label: "Playoffs", icon: "trophy" },
  { key: "dashboard", label: "Dashboard", icon: "stats-chart" },
  { key: "leaders", label: "Líderes", icon: "star" },
  { key: "injuries", label: "Lesiones", icon: "medkit" },
  { key: "news", label: "Noticias", icon: "newspaper" },
  { key: "teams", label: "Equipos", icon: "shield" },
];

export function LeagueHub({ league }: { league: HubLeague }) {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(TABS.find((t) => t.key === params.tab)?.key ?? "games");
  const now = useLeagueSeason(league);
  const teams = useTeams(league);
  const onTeam = (espnId: string) => {
    const t = teams.data?.find((x) => x.external_id === espnId);
    if (t) router.push(`/team/${t.id}`);
  };
  const needsSeason = !["games", "injuries", "news"].includes(tab);
  return (
    <View style={{ flex: 1 }}>
      <TabBar tabs={TABS} value={tab} onChange={setTab} />
      <SwipeTabs index={TABS.findIndex((t) => t.key === tab)} count={TABS.length} onIndex={(i) => setTab(TABS[i].key)}>
        {tab === "games" ? <LeagueGames league={league} /> : null}
        {tab === "injuries" ? <InjuryBoard league={league} /> : null}
        {tab === "news" ? <LeagueNews league={league} /> : null}
        {needsSeason && now.isLoading ? <Loading /> : null}
        {needsSeason && now.error ? <Empty icon="cloud-offline-outline" title="No se pudo conectar con ESPN" subtitle="Revisa tu conexión e inténtalo de nuevo." /> : null}
        {needsSeason && now.data ? (
          <>
            {tab === "standings" ? <LeagueStandings league={league} season={now.data.season} onTeam={onTeam} /> : null}
            {tab === "playoffs" ? <LeaguePlayoffs league={league} season={now.data.season} over={now.data.over} live={now.data.playoffs} onTeam={onTeam} /> : null}
            {tab === "dashboard" ? <LeagueDashboard league={league} season={now.data.season} onTeam={onTeam} /> : null}
            {tab === "leaders" ? <LeagueLeaders league={league} season={now.data.season} /> : null}
            {tab === "teams" ? <LeagueTeams league={league} season={now.data.season} onTeam={onTeam} /> : null}
          </>
        ) : null}
      </SwipeTabs>
    </View>
  );
}

/** Calendario y resultados desde nuestra base (abren el partido completo). */
export function LeagueGames({ league, labels = ["Próximos", "Resultados"] }: { league: LeagueId; labels?: [string, string] }) {
  const [view, setView] = useState<"next" | "past">("next");
  const now = useMemo(() => Date.now(), []);
  const day = (n: number) => new Date(now + n * 86400_000).toISOString();
  const next = useEvents({ leagues: [league], from: day(-0.25), to: day(120), status: ["scheduled", "live", "delayed"] });
  const past = useEvents({ leagues: [league], from: day(league === "f1" || league === "mlb" ? -120 : -30), to: day(0), status: ["final"], limit: 400 });
  const q = view === "next" ? next : past;
  const list = view === "next" ? next.data ?? [] : [...(past.data ?? [])].reverse();
  return (
    <View style={{ flex: 1 }}>
      <Chips options={[{ key: "next", label: labels[0] }, { key: "past", label: labels[1] }]} value={view} onChange={(v) => setView(v)} />
      <FlatList
        data={list}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <EventCard event={item} />}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 40 }}
        ListEmptyComponent={q.isLoading ? <Loading /> : <Empty title={view === "next" ? "Fuera de temporada" : "Sin resultados recientes"} subtitle={view === "next" ? "Cuando se publique el calendario aparecerá aquí." : undefined} />}
      />
    </View>
  );
}
