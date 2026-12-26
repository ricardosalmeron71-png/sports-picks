// Playoffs de NBA/MLB: si empezaran hoy, probabilidades (NBA), cuadro real y campeones de años anteriores.
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Bracket, type BracketGame, type BracketSide } from "@/components/nfl/Bracket";
import { Chips, Logo, Panel, QueryState, RankBars, nflStyles } from "@/components/nfl/common";
import { useLeagueRows, useNbaOdds, useSeries } from "@/lib/espnQueries";
import { CONFS, type HubLeague, type NbaOdds, ROUNDS, type Row, type Series } from "@/lib/leagueData";
import { fmtProb } from "@/lib/nfl";
import { colors, series as palette } from "@/lib/theme";
import { seasonName } from "./LeagueStandings";

const side = (r?: Row): BracketSide => (r ? { abbr: r.team.abbr, logo: r.team.logo, seed: r.seed } : { placeholder: "Por definir" });
const tbd = (placeholder: string): BracketSide => ({ placeholder });

/** Cuadro con las posiciones de hoy. NBA: 1-8, 4-5, 3-6, 2-7. MLB: 1 y 2 descansan; 4-5 y 3-6. */
function today(league: HubLeague, rows: Row[]): BracketGame[][] {
  const r1: BracketGame[] = [], r2: BracketGame[] = [], r3: BracketGame[] = [];
  for (const conf of CONFS[league]) {
    const s = rows.filter((r) => r.conf === conf).sort((a, b) => (a.seed || 99) - (b.seed || 99));
    const at = (n: number) => side(s[n - 1]);
    if (league === "nba") {
      for (const [hi, lo] of [[1, 8], [4, 5], [3, 6], [2, 7]]) r1.push({ key: `${conf}${hi}`, conf, a: at(hi), b: at(lo) });
      r2.push({ key: `${conf}s1`, conf, a: tbd("Ganador 1-8"), b: tbd("Ganador 4-5") }, { key: `${conf}s2`, conf, a: tbd("Ganador 3-6"), b: tbd("Ganador 2-7") });
    } else {
      for (const [hi, lo] of [[4, 5], [3, 6]]) r1.push({ key: `${conf}${hi}`, conf, a: at(hi), b: at(lo) });
      r2.push({ key: `${conf}s1`, conf, a: at(1), b: tbd("Ganador 4-5") }, { key: `${conf}s2`, conf, a: at(2), b: tbd("Ganador 3-6") });
    }
    r3.push({ key: `${conf}f`, conf, a: tbd("Por definir"), b: tbd("Por definir") });
  }
  return [r1, r2, r3, [{ key: "final", a: tbd(`Campeón ${CONFS[league][0]}`), b: tbd(`Campeón ${CONFS[league][1]}`) }]];
}

const real = (rounds: Series[][]): BracketGame[][] => rounds.map((r) => r.map((s) => ({
  key: s.key, conf: s.conf,
  a: { abbr: s.a.abbr, logo: s.a.logo, score: s.a.wins, winner: s.a.winner },
  b: { abbr: s.b.abbr, logo: s.b.logo, score: s.b.wins, winner: s.b.winner },
})));

export function LeaguePlayoffs({ league, season, over, live, onTeam }: { league: HubLeague; season: number; over: boolean; live: boolean; onTeam: (espnId: string) => void }) {
  const latest = over || live ? season : season - 1; // última postemporada con juegos
  const [year, setYear] = useState(latest);
  const rows = useLeagueRows(league, season);
  const past = useSeries(league, year, live && year === season);
  const final = past.data?.[3]?.[0];
  const champ = final?.done ? (final.a.winner ? final.a : final.b) : null;
  const loser = champ && final ? (final.a.winner ? final.b : final.a) : null;
  const title = league === "nba" ? "Campeón de la NBA" : "Campeón de la Serie Mundial";
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      {!over && !live ? (
        <>
          <Text style={st.h}>🔮 Si los playoffs empezaran hoy</Text>
          <QueryState loading={rows.isLoading} error={rows.error} empty={!rows.data?.length}>
            <Bracket rounds={today(league, rows.data ?? [])} titles={ROUNDS[league]} />
            {league === "nba" ? <PlayIn rows={rows.data ?? []} /> : null}
          </QueryState>
          {league === "nba" ? <NbaOddsPanel season={season} onTeam={onTeam} /> : null}
        </>
      ) : null}

      <Text style={st.h}>{live && year === season ? "🔴 Playoffs en curso" : "🏆 Playoffs por temporada"}</Text>
      <Chips options={Array.from({ length: 16 }, (_, i) => latest - i).map((y) => ({ key: y, label: seasonName(league, y) }))} value={year} onChange={setYear} />
      <QueryState loading={past.isLoading} error={past.error} empty={!past.data?.some((r) => r.length)} emptyText="Sin datos de esa postemporada">
        {champ && loser ? (
          <View style={st.champ}>
            <Logo uri={champ.logo} size={74} />
            <View style={{ flex: 1 }}>
              <Text style={st.champSub}>{title} {year}</Text>
              <Text style={st.champName}>🏆 {champ.abbr}</Text>
              <Text style={nflStyles.dim}>Le ganó {champ.wins}-{loser.wins} a {loser.abbr}</Text>
            </View>
          </View>
        ) : null}
        <Bracket rounds={real(past.data ?? [])} titles={ROUNDS[league]} />
        <Text style={[nflStyles.muted, { paddingHorizontal: 16 }]}>El número es la cantidad de juegos ganados en la serie.</Text>
      </QueryState>
    </ScrollView>
  );
}

function PlayIn({ rows }: { rows: Row[] }) {
  return (
    <Panel title="Play-in" subtitle="7 contra 8 y 9 contra 10: salen los dos últimos boletos de cada conferencia" icon="git-merge">
      <View style={{ flexDirection: "row", gap: 10 }}>
        {CONFS.nba.map((c) => {
          const s = rows.filter((r) => r.conf === c).sort((a, b) => a.seed - b.seed);
          return (
            <View key={c} style={{ flex: 1, gap: 6 }}>
              <Text style={[nflStyles.dim, { fontWeight: "900" }]}>{c}</Text>
              {[[7, 8], [9, 10]].map(([a, b]) => (
                <View key={a} style={st.playin}>
                  {[s[a - 1], s[b - 1]].map((r, i) => r ? <View key={r.team.id} style={{ flexDirection: i ? "row-reverse" : "row", alignItems: "center", gap: 4, flex: 1 }}><Logo uri={r.team.logo} size={24} /><Text style={[nflStyles.bold, { fontSize: 12 }]}>{r.team.abbr}</Text></View> : null)}
                </View>
              ))}
            </View>
          );
        })}
      </View>
    </Panel>
  );
}

const ODDS: { key: keyof Omit<NbaOdds, "team" | "wins">; label: string }[] = [
  { key: "title", label: "Campeón" }, { key: "finals", label: "Llegar a Finales" }, { key: "conf", label: "Final de conf." }, { key: "playoffs", label: "Playoffs" },
];

function NbaOddsPanel({ season, onTeam }: { season: number; onTeam: (espnId: string) => void }) {
  const q = useNbaOdds(season, true);
  const [key, setKey] = useState(ODDS[0].key);
  const [all, setAll] = useState(false);
  const list = (q.data ?? []).filter((t) => t[key] > 0.05).sort((a, b) => b[key] - a[key]);
  return (
    <Panel title="Probabilidades" subtitle="Simulaciones de ESPN (BPI), se actualizan a diario" icon="analytics">
      <View style={{ marginHorizontal: -14, marginBottom: 10 }}><Chips options={ODDS} value={key} onChange={setKey} /></View>
      <QueryState loading={q.isLoading} error={q.error} empty={!list.length}>
        <RankBars max={100} color={palette[1]} items={(all ? list : list.slice(0, 8)).map((t) => ({ key: t.team.id, logo: t.team.logo, label: t.team.abbr, value: t[key], display: fmtProb(t[key]), onPress: () => onTeam(t.team.id) }))} />
        {list.length > 8 ? <Text onPress={() => setAll(!all)} style={st.more}>{all ? "Ver menos" : `Ver los ${list.length}`}</Text> : null}
      </QueryState>
    </Panel>
  );
}

const st = StyleSheet.create({
  h: { color: colors.text, fontWeight: "900", fontSize: 17, paddingHorizontal: 16, marginTop: 18, marginBottom: 8 },
  champ: { flexDirection: "row", alignItems: "center", gap: 14, margin: 12, padding: 14, borderRadius: 18, backgroundColor: "rgba(251,191,36,0.12)", borderWidth: 1, borderColor: colors.gold },
  champSub: { color: colors.gold, fontWeight: "800", fontSize: 12 },
  champName: { color: colors.text, fontWeight: "900", fontSize: 26 },
  playin: { flexDirection: "row", alignItems: "center", padding: 8, borderRadius: 10, backgroundColor: colors.cardAlt },
  more: { color: colors.primary, fontWeight: "800", fontSize: 12, textAlign: "center", marginTop: 10 },
});
