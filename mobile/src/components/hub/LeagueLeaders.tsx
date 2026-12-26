// Líderes individuales de NBA/MLB.
import { useState } from "react";
import { ScrollView } from "react-native";
import { Chips, QueryState } from "@/components/nfl/common";
import { LeaderBoard } from "@/components/nfl/Leaders";
import { useLeagueLeaders } from "@/lib/espnQueries";
import { type HubLeague, LEAGUE_LEADERS } from "@/lib/leagueData";
import { seasonName } from "./LeagueStandings";

export function LeagueLeaders({ league, season }: { league: HubLeague; season: number }) {
  const defs = LEAGUE_LEADERS[league];
  const [key, setKey] = useState(defs[0].key);
  const def = defs.find((d) => d.key === key)!;
  const q = useLeagueLeaders(league, season, def);
  const list = q.data ?? [];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Chips options={defs.map((d) => ({ key: d.key, label: d.label }))} value={key} onChange={setKey} />
      <QueryState loading={q.isLoading} error={q.error} empty={!list.length}>
        <LeaderBoard league={league} list={list} title={def.label} subtitle={`Temporada ${seasonName(league, season)}${league === "nba" && !["dd", "td"].includes(key) ? " · por juego" : ""}`} asc={def.asc} />
      </QueryState>
    </ScrollView>
  );
}
