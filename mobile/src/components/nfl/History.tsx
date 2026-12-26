// Historia: playoffs de temporadas pasadas, camino del campeón y todos los Super Bowls.
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { HighlightsButton } from "@/components/Highlights";
import { logoFor, ROUND_ES } from "@/lib/nfl";
import { useNflPlayoffs } from "@/lib/nflQueries";
import { SUPER_BOWLS, type SuperBowl } from "@/lib/superbowls";
import { colors, series } from "@/lib/theme";
import { highlightQuery } from "@/lib/youtube";
import { Bracket, fromGames } from "./Bracket";
import { Chips, Logo, Panel, QueryState, RankBars, nflStyles } from "./common";

type Sub = "playoffs" | "superbowls" | "titles";

export function NflHistory() {
  const [sub, setSub] = useState<Sub>("playoffs");
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Chips options={[{ key: "playoffs", label: "Playoffs por año" }, { key: "superbowls", label: "Super Bowls" }, { key: "titles", label: "Títulos" }]} value={sub} onChange={(s) => setSub(s as Sub)} />
      {sub === "playoffs" ? <PastPlayoffs /> : sub === "superbowls" ? <AllSuperBowls /> : <Titles />}
    </ScrollView>
  );
}

function PastPlayoffs() {
  const last = SUPER_BOWLS[SUPER_BOWLS.length - 1].season;
  const [season, setSeason] = useState(last);
  const q = useNflPlayoffs(season);
  const sb = SUPER_BOWLS.find((s) => s.season === season)!;
  const champRoad = (q.data ?? [])
    .filter((g) => g.home.team.abbr === sb.winner || g.away.team.abbr === sb.winner)
    .sort((a, b) => a.week - b.week);
  return (
    <>
      <Chips options={Array.from({ length: last - 2001 + 1 }, (_, i) => ({ key: last - i, label: `${last - i}` }))} value={season} onChange={setSeason} />
      <SuperBowlCard sb={sb} />
      <QueryState loading={q.isLoading} error={q.error} empty={!q.data?.length}>
        <View style={{ marginTop: 12 }}>
          <Bracket rounds={fromGames(q.data ?? [])} />
        </View>
        {champRoad.length ? (
          <Panel title="Camino del campeón" icon="trophy">
            {champRoad.map((g) => {
              const me = g.home.team.abbr === sb.winner ? g.home : g.away;
              const rival = me === g.home ? g.away : g.home;
              return (
                <View key={g.id} style={st.road}>
                  <Text style={[nflStyles.dim, { width: 92 }]}>{ROUND_ES[g.week]}</Text>
                  <Logo uri={rival.team.logo} size={22} />
                  <Text style={[nflStyles.bold, { flex: 1 }]}>{rival.team.short}</Text>
                  <Text style={[nflStyles.bold, { color: colors.win }]}>{me.score}-{rival.score}</Text>
                </View>
              );
            })}
          </Panel>
        ) : null}
      </QueryState>
    </>
  );
}

function SuperBowlCard({ sb }: { sb: SuperBowl }) {
  const side = (abbr: string, score: number, won: boolean) => (
    <View style={{ flex: 1, alignItems: "center", gap: 4 }}>
      <Logo uri={logoFor(abbr)} size={52} />
      <Text style={[nflStyles.bold, !won && { color: colors.textMuted }]}>{abbr}</Text>
      <Text style={{ color: won ? colors.text : colors.textMuted, fontWeight: "900", fontSize: 26 }}>{score}</Text>
    </View>
  );
  return (
    <View style={st.sb}>
      <Text style={st.sbTitle}>SUPER BOWL {sb.n}</Text>
      <Text style={nflStyles.muted}>Temporada {sb.season}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, alignSelf: "stretch" }}>
        {side(sb.winner, sb.ws, true)}
        <Text style={{ color: colors.gold, fontSize: 22 }}>🏆</Text>
        {side(sb.loser, sb.ls, false)}
      </View>
      <Text style={[nflStyles.dim, { marginVertical: 8 }]}>MVP: <Text style={nflStyles.bold}>{sb.mvp}</Text></Text>
      <HighlightsButton compact label="Highlights" query={highlightQuery({ league: "nfl", event: `Super Bowl ${sb.n}` })} />
    </View>
  );
}

function AllSuperBowls() {
  return (
    <>
      {[...SUPER_BOWLS].reverse().map((sb) => <SuperBowlCard key={sb.n} sb={sb} />)}
    </>
  );
}

function Titles() {
  const wins = new Map<string, number>();
  const apps = new Map<string, number>();
  for (const s of SUPER_BOWLS) {
    wins.set(s.winner, (wins.get(s.winner) ?? 0) + 1);
    for (const t of [s.winner, s.loser]) apps.set(t, (apps.get(t) ?? 0) + 1);
  }
  const bars = (m: Map<string, number>, color: string) => (
    <RankBars color={color} items={[...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([abbr, n]) => ({
      key: abbr, logo: logoFor(abbr), label: abbr, value: n, display: String(n),
    }))} />
  );
  return (
    <>
      <Panel title="Super Bowls ganados" icon="trophy" subtitle="Por franquicia actual">{bars(wins, colors.gold)}</Panel>
      <Panel title="Apariciones en el Super Bowl" icon="ribbon">{bars(apps, series[0])}</Panel>
    </>
  );
}

const st = StyleSheet.create({
  sb: { marginHorizontal: 12, marginTop: 10, padding: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(251,191,36,0.4)", alignItems: "center" },
  sbTitle: { color: colors.gold, fontWeight: "900", fontSize: 15, letterSpacing: 1 },
  road: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 5 },
});
