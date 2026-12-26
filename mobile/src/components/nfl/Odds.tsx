// Probabilidad de llegar al Super Bowl (y de ganarlo, playoffs o división) según el FPI de ESPN.
import { useState } from "react";
import { Text, View } from "react-native";
import { confOf, fmtProb, type TeamOdds } from "@/lib/nfl";
import { useNflOdds } from "@/lib/nflQueries";
import { colors, series } from "@/lib/theme";
import { fmtDate } from "@/lib/time";
import { Chips, Panel, QueryState, RankBars, nflStyles } from "./common";

type Key = "superBowl" | "title" | "playoffs" | "division";
const METRICS: { key: Key; label: string }[] = [
  { key: "superBowl", label: "Llegar" },
  { key: "title", label: "Ganarlo" },
  { key: "playoffs", label: "Playoffs" },
  { key: "division", label: "División" },
];
const TITLE: Record<Key, string> = {
  superBowl: "Probabilidad de llegar al Super Bowl",
  title: "Probabilidad de ganar el Super Bowl",
  playoffs: "Probabilidad de entrar a playoffs",
  division: "Probabilidad de ganar su división",
};

export function SuperBowlOdds({ season, onTeam }: { season: number; onTeam: (espnId: string) => void }) {
  const odds = useNflOdds(season);
  const [key, setKey] = useState<Key>("superBowl");
  const [all, setAll] = useState(false);
  const alive = (odds.data?.teams ?? []).filter((t) => t[key] > 0).sort((a, b) => b[key] - a[key]);
  const updated = odds.data?.updated;
  return (
    <Panel title={TITLE[key]} subtitle={`Simulaciones de ESPN (FPI)${updated ? ` · ${fmtDate(updated)}` : ""}`} icon="analytics">
      <View style={{ marginHorizontal: -14, marginBottom: 10 }}>
        <Chips options={METRICS} value={key} onChange={setKey} />
      </View>
      <QueryState loading={odds.isLoading} error={odds.error} empty={!alive.length}>
        <RankBars max={100} items={(all ? alive : alive.slice(0, 8)).map((t) => ({
          key: t.team.id, logo: t.team.logo, label: t.team.abbr, value: t[key], display: fmtProb(t[key]),
          color: confOf(t.team.abbr) === "AFC" ? series[7] : series[6], onPress: () => onTeam(t.team.id),
        }))} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 }}>
          <Legend color={series[7]} label="AFC" />
          <Legend color={series[6]} label="NFC" />
          {alive.length > 8 ? (
            <Text onPress={() => setAll(!all)} style={{ flex: 1, textAlign: "right", color: colors.primary, fontWeight: "800", fontSize: 12 }}>
              {all ? "Ver menos" : `Ver los ${alive.length} con vida`}
            </Text>
          ) : null}
        </View>
      </QueryState>
    </Panel>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
      <Text style={nflStyles.dim}>{label}</Text>
    </View>
  );
}

/** Embudo de un equipo: probabilidad de alcanzar cada ronda. */
export function OddsFunnel({ odds }: { odds: TeamOdds }) {
  const steps: [string, number, string][] = [
    ["Playoffs", odds.playoffs, colors.primary],
    ["Divisional", odds.divisional, colors.primary],
    ["Final conf.", odds.confGame, colors.primary],
    ["Super Bowl", odds.superBowl, colors.gold],
    ["Campeón", odds.title, colors.gold],
  ];
  return (
    <View style={{ gap: 7, padding: 12, marginBottom: 14, borderRadius: 12, backgroundColor: colors.bgElevated }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <Text style={{ color: colors.gold, fontWeight: "900", fontSize: 26 }}>{fmtProb(odds.superBowl)}</Text>
        <Text style={[nflStyles.dim, { flex: 1 }]}>de llegar al Super Bowl</Text>
      </View>
      {steps.map(([label, v, color]) => (
        <View key={label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={[nflStyles.dim, { width: 74 }]}>{label}</Text>
          <View style={{ flex: 1, height: 10, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: "hidden" }}>
            <View style={{ width: `${Math.min(100, v)}%`, height: "100%", borderRadius: 4, backgroundColor: color }} />
          </View>
          <Text style={[nflStyles.bold, { width: 46, textAlign: "right", fontSize: 12 }]}>{fmtProb(v)}</Text>
        </View>
      ))}
    </View>
  );
}
