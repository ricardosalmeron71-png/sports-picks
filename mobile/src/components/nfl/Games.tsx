// Partidos por semana (temporada regular y playoffs) con marcadores y highlights.
import { useState } from "react";
import { FlatList, View } from "react-native";
import { ROUND_ES } from "@/lib/nfl";
import { useNflPlayoffs, useNflWeek } from "@/lib/nflQueries";
import { Chips, QueryState } from "./common";
import { GameCard } from "./GameCard";

export function NflGames({ season, week, seasonType }: { season: number; week: number; seasonType: number }) {
  // 1–18 = semanas regulares; 101–104 = rondas de playoffs
  const [sel, setSel] = useState(seasonType === 3 ? 100 + Math.min(week, 4) : seasonType === 2 ? week : 1);
  const playoffs = sel > 100;
  const reg = useNflWeek(season, 2, playoffs ? undefined : sel);
  const po = useNflPlayoffs(playoffs ? season : undefined, true);
  const list = playoffs ? (po.data ?? []).filter((g) => g.week === sel - 100) : reg.data ?? [];
  // En vivo primero; lo demás en orden de horario
  const games = [...list].sort((a, b) => Number(b.state === "in") - Number(a.state === "in"));
  const q = playoffs ? po : reg;

  const options = [
    ...Array.from({ length: 18 }, (_, i) => ({ key: i + 1, label: `Sem ${i + 1}` })),
    ...[1, 2, 3, 4].map((r) => ({ key: 100 + r, label: ROUND_ES[r] })),
  ];
  return (
    <View style={{ flex: 1 }}>
      <Chips options={options} value={sel} onChange={setSel} />
      <QueryState loading={q.isLoading} error={q.error} empty={!games.length}
        emptyText={playoffs ? "Los cruces de playoffs aún no están definidos" : "Sin partidos en esta semana"}>
        <FlatList data={games} keyExtractor={(g) => g.id} renderItem={({ item }) => <GameCard g={item} />} contentContainerStyle={{ paddingBottom: 40 }} />
      </QueryState>
    </View>
  );
}
