// NFL Central: todo para el fanático en pestañas.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { SwipeTabs } from "@/components/SwipeTabs";
import { InjuryBoard } from "@/components/Injuries";
import { LeagueNews } from "@/components/News";
import { Empty, Loading } from "@/components/ui";
import { useTeams } from "@/lib/api";
import { useNflNow } from "@/lib/nflQueries";
import { TabBar, type TabDef } from "./common";
import { NflDashboard } from "./Dashboard";
import { NflGames } from "./Games";
import { NflHistory } from "./History";
import { NflLeaders } from "./Leaders";
import { NflRoad } from "./Road";
import { NflStandings } from "./Standings";
import { NflTeams } from "./Teams";

export type NflTab = "dashboard" | "games" | "standings" | "road" | "leaders" | "history" | "teams" | "injuries" | "news";

const TABS: TabDef<NflTab>[] = [
  { key: "games", label: "Partidos", icon: "american-football" },
  { key: "road", label: "Playoffs", icon: "trophy" },
  { key: "standings", label: "Posiciones", icon: "podium" },
  { key: "dashboard", label: "Dashboard", icon: "stats-chart" },
  { key: "leaders", label: "Líderes", icon: "star" },
  { key: "injuries", label: "Lesiones", icon: "medkit" },
  { key: "news", label: "Noticias", icon: "newspaper" },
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
    const t = teams.data?.find((x) => x.external_id === espnId);
    if (t) router.push(`/team/${t.id}`);
  };

  return (
    <View style={{ flex: 1 }}>
      <TabBar tabs={TABS} value={tab} onChange={setTab} />
      <SwipeTabs index={TABS.findIndex((t) => t.key === tab)} count={TABS.length} onIndex={(i) => setTab(TABS[i].key)}>
        {tab === "games" ? <NflGames season={season} week={week} seasonType={seasonType} /> : null}
        {tab === "road" ? <NflRoad season={season} team={team} focus={!!params.team} onSelectTeam={setTeam} onTeam={onTeam} /> : null}
        {tab === "standings" ? <NflStandings season={season} onTeam={onTeam} /> : null}
        {tab === "dashboard" ? <NflDashboard season={season} week={seasonType === 2 ? week : 18} regularDone={seasonType !== 2} onTeam={onTeam} /> : null}
        {tab === "leaders" ? <NflLeaders season={season} /> : null}
        {tab === "history" ? <NflHistory /> : null}
        {tab === "injuries" ? <InjuryBoard league="nfl" /> : null}
        {tab === "news" ? <LeagueNews league="nfl" /> : null}
        {tab === "teams" ? <NflTeams /> : null}
      </SwipeTabs>
    </View>
  );
}
