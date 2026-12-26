// Gráficas de la temporada de NBA/MLB.
import { ScrollView, Text, View } from "react-native";
import { KPI } from "@/components/ui";
import { DivergingBars, LogoScatter, type Metric, Panel, QueryState, Ranking, nflStyles } from "@/components/nfl/common";
import { useLeagueRows, useLeagueStats } from "@/lib/espnQueries";
import type { HubLeague, Row } from "@/lib/leagueData";
import type { TeamStats } from "@/lib/nfl";
import { colors, series } from "@/lib/theme";

const d1 = (n: number) => n.toFixed(1);
const d2 = (n: number) => n.toFixed(2);
const avg3 = (n: number) => n.toFixed(3).replace(/^0/, "");
const games = (t: TeamStats) => Math.max(1, t.own["batting.gamesPlayed"]);

const METRICS: Record<HubLeague, { title: string; icon: "flash" | "shield" | "star"; color: string; metrics: Metric[] }[]> = {
  nba: [
    { title: "Ranking de ofensivas", icon: "flash", color: series[0], metrics: [
      { key: "pts", label: "Puntos/juego", get: (t) => t.own["offensive.avgPoints"], fmt: d1 },
      { key: "fg", label: "% de campo", get: (t) => t.own["offensive.fieldGoalPct"], fmt: d1 },
      { key: "3p", label: "% de triples", get: (t) => t.own["offensive.threePointFieldGoalPct"], fmt: d1 },
      { key: "3pm", label: "Triples/juego", get: (t) => t.own["offensive.avgThreePointFieldGoalsMade"], fmt: d1 },
      { key: "ast", label: "Asistencias", get: (t) => t.own["offensive.avgAssists"], fmt: d1 },
      { key: "ft", label: "% tiros libres", get: (t) => t.own["offensive.freeThrowPct"], fmt: d1 },
      { key: "to", label: "Pérdidas", get: (t) => t.own["offensive.avgTurnovers"], fmt: d1, asc: true },
    ] },
    { title: "Ranking de defensivas", icon: "shield", color: series[1], metrics: [
      { key: "opp", label: "Puntos permitidos", get: (t) => t.opp["offensive.avgPoints"], fmt: d1, asc: true },
      { key: "ofg", label: "% de campo rival", get: (t) => t.opp["offensive.fieldGoalPct"], fmt: d1, asc: true },
      { key: "reb", label: "Rebotes", get: (t) => t.own["general.avgRebounds"], fmt: d1 },
      { key: "stl", label: "Robos", get: (t) => t.own["defensive.avgSteals"], fmt: d1 },
      { key: "blk", label: "Tapones", get: (t) => t.own["defensive.avgBlocks"], fmt: d1 },
    ] },
  ],
  mlb: [
    { title: "Ranking de bateo", icon: "flash", color: series[0], metrics: [
      { key: "r", label: "Carreras/juego", get: (t) => t.own["batting.runs"] / games(t), fmt: d2 },
      { key: "hr", label: "Jonrones", get: (t) => t.own["batting.homeRuns"] },
      { key: "avg", label: "Promedio", get: (t) => t.own["batting.avg"], fmt: avg3 },
      { key: "ops", label: "OPS", get: (t) => t.own["batting.OPS"], fmt: avg3 },
      { key: "h", label: "Hits", get: (t) => t.own["batting.hits"] },
      { key: "sb", label: "Bases robadas", get: (t) => t.own["batting.stolenBases"] },
      { key: "so", label: "Ponches recibidos", get: (t) => t.own["batting.strikeouts"], asc: true },
    ] },
    { title: "Ranking de pitcheo", icon: "shield", color: series[1], metrics: [
      { key: "era", label: "Efectividad", get: (t) => t.own["pitching.ERA"], fmt: d2, asc: true },
      { key: "whip", label: "WHIP", get: (t) => t.own["pitching.WHIP"], fmt: d2, asc: true },
      { key: "k", label: "Ponches", get: (t) => t.own["pitching.strikeouts"] },
      { key: "oavg", label: "Bateo rival", get: (t) => t.own["pitching.opponentAvg"], fmt: avg3, asc: true },
      { key: "hr", label: "Jonrones permitidos", get: (t) => t.own["pitching.homeRuns"], asc: true },
      { key: "sv", label: "Salvados", get: (t) => t.own["pitching.saves"] },
    ] },
    { title: "Defensiva", icon: "star", color: series[3], metrics: [
      { key: "e", label: "Errores", get: (t) => t.own["fielding.errors"], asc: true },
      { key: "fp", label: "% de fildeo", get: (t) => t.own["fielding.fieldingPct"], fmt: avg3 },
    ] },
  ],
};

export function LeagueDashboard({ league, season, onTeam }: { league: HubLeague; season: number; onTeam: (espnId: string) => void }) {
  const stats = useLeagueStats(league, season);
  const rows = useLeagueRows(league, season);
  const teams = stats.data ?? [];
  const list = rows.data ?? [];
  const nba = league === "nba";
  const score = (t: TeamStats) => (nba ? t.own["offensive.avgPoints"] : t.own["batting.runs"] / games(t));
  const against = (t: TeamStats) => (nba ? t.opp["offensive.avgPoints"] : t.own["pitching.ERA"]);
  const mean = teams.length ? teams.reduce((a, t) => a + score(t), 0) / teams.length : 0;
  const best = [...list].sort((a, b) => b.pct - a.pct)[0];
  const split = (k: "home" | "road") => list.reduce((a, r) => { const [w, l] = r[k].split("-").map(Number); return [a[0] + (w || 0), a[1] + (l || 0)]; }, [0, 0]);
  const [hw, hl] = split("home");
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <QueryState loading={rows.isLoading} error={rows.error} empty={!list.length}>
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 12, marginTop: 4 }}>
          <KPI label="Mejor récord" value={best ? `${best.w}-${best.l}` : "-"} sub={best?.team.short} color={colors.gold} />
          <KPI label={nba ? "Puntos por equipo" : "Carreras por equipo"} value={mean ? mean.toFixed(1) : "-"} sub="por juego" color={colors.primary} />
          <KPI label="Gana el local" value={hw + hl ? `${Math.round((hw / (hw + hl)) * 100)}%` : "-"} color={colors.win} />
        </View>
      </QueryState>
      <QueryState loading={stats.isLoading} error={stats.error} empty={!teams.length}>
        <LogoScatter title={nba ? "Ofensiva vs defensiva" : "Bateo vs pitcheo"}
          subtitle={nba ? "Derecha anota más · arriba permite menos · líneas = promedio" : "Derecha anota más carreras · arriba mejor efectividad · líneas = promedio"}
          points={teams.map((t) => ({ id: t.team.id, logo: t.team.logo, x: score(t), y: against(t) }))} />
        {METRICS[league].map((m) => <Ranking key={m.title} {...m} teams={teams} onTeam={onTeam} />)}
      </QueryState>
      {list.length ? (
        <>
          <Panel title={nba ? "Diferencial de puntos" : "Diferencial de carreras"} subtitle="A favor menos en contra en toda la temporada" icon="bar-chart">
            <DivergingBars items={[...list].sort((a, b) => b.diff - a.diff).map((r) => ({
              key: r.team.id, logo: r.team.logo, label: r.team.abbr, value: r.diff, display: r.diff > 0 ? `+${r.diff}` : String(r.diff), onPress: () => onTeam(r.team.id),
            }))} />
          </Panel>
          <Divisions rows={list} />
        </>
      ) : null}
    </ScrollView>
  );
}

function Divisions({ rows }: { rows: Row[] }) {
  const divs = [...new Set(rows.map((r) => r.division))]
    .map((d) => { const rs = rows.filter((r) => r.division === d); return { d, pct: rs.reduce((a, r) => a + r.pct, 0) / rs.length }; })
    .sort((a, b) => b.pct - a.pct);
  return (
    <Panel title="Fuerza de las divisiones" subtitle="Porcentaje de victorias promedio" icon="grid">
      <View style={{ gap: 9 }}>
        {divs.map((x, i) => (
          <View key={x.d} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[nflStyles.bold, { width: 118, fontSize: 12 }]} numberOfLines={1}>{x.d}</Text>
            <View style={{ flex: 1, height: 12, backgroundColor: colors.cardAlt, borderRadius: 4, overflow: "hidden" }}>
              <View style={{ width: `${x.pct * 100}%`, height: "100%", backgroundColor: i === 0 ? colors.gold : colors.primary }} />
            </View>
            <Text style={[nflStyles.bold, { width: 38, textAlign: "right", fontSize: 12 }]}>{avg3(x.pct)}</Text>
          </View>
        ))}
      </View>
    </Panel>
  );
}
