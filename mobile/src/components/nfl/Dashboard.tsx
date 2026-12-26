// Dashboard de la temporada: KPIs, gráficas de puntos, ofensiva vs defensiva, rankings y divisiones.
import { useState } from "react";
import { type LayoutChangeEvent, ScrollView, Text, View } from "react-native";
import { Bars, Donut, TrendChart } from "@/components/Charts";
import { KPI } from "@/components/ui";
import type { NflGame, StandRow, TeamStats } from "@/lib/nfl";
import { useNflSeasonGames, useNflStandings, useNflTeamStats } from "@/lib/nflQueries";
import { colors, series } from "@/lib/theme";
import { SuperBowlOdds } from "./Odds";
import { Chips, DivergingBars, Logo, Panel, QueryState, RankBars, nflStyles } from "./common";

interface Metric {
  key: string;
  label: string;
  get: (t: TeamStats) => number;
  asc?: boolean; // menor es mejor
  fmt?: (n: number) => string;
}

const d1 = (n: number) => n.toFixed(1);
const d0 = (n: number) => Math.round(n).toLocaleString("en-US");
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

const OFFENSE: Metric[] = [
  { key: "ppg", label: "Puntos/juego", get: (t) => t.own["passing.totalPointsPerGame"], fmt: d1 },
  { key: "ypg", label: "Yardas/juego", get: (t) => t.own["passing.yardsPerGame"], fmt: d1 },
  { key: "pass", label: "Pase/juego", get: (t) => t.own["passing.netPassingYardsPerGame"], fmt: d1 },
  { key: "rush", label: "Carrera/juego", get: (t) => t.own["rushing.rushingYardsPerGame"], fmt: d1 },
  { key: "third", label: "3ra down %", get: (t) => t.own["miscellaneous.thirdDownConvPct"], fmt: d1 },
  { key: "fg", label: "Goles de campo %", get: (t) => t.own["kicking.fieldGoalPct"], fmt: d1 },
];
const DEFENSE: Metric[] = [
  { key: "pa", label: "Puntos permitidos", get: (t) => t.opp["passing.totalPointsPerGame"], asc: true, fmt: d1 },
  { key: "ya", label: "Yardas permitidas", get: (t) => t.opp["passing.yardsPerGame"], asc: true, fmt: d1 },
  { key: "passa", label: "Pase permitido", get: (t) => t.opp["passing.netPassingYardsPerGame"], asc: true, fmt: d1 },
  { key: "rusha", label: "Carrera permitida", get: (t) => t.opp["rushing.rushingYardsPerGame"], asc: true, fmt: d1 },
  { key: "sacks", label: "Capturas", get: (t) => t.opp["passing.sacks"], fmt: d0 },
  { key: "take", label: "Balones robados", get: (t) => t.own["miscellaneous.totalTakeaways"], fmt: d0 },
];
const OTHER: Metric[] = [
  { key: "to", label: "Diferencia de balones", get: (t) => t.own["miscellaneous.turnOverDifferential"], fmt: signed },
  { key: "pen", label: "Yardas de castigo", get: (t) => t.own["miscellaneous.totalPenaltyYards"], fmt: d0 },
  { key: "sk", label: "Capturas recibidas", get: (t) => t.own["passing.sacks"], asc: true, fmt: d0 },
];

export function NflDashboard({ season, week, regularDone, onTeam }: { season: number; week: number; regularDone: boolean; onTeam: (espnId: string) => void }) {
  const upTo = regularDone ? 18 : week;
  const { games, isLoading } = useNflSeasonGames(season, upTo);
  const stats = useNflTeamStats(season);
  const standings = useNflStandings(season);
  const done = games.filter((g) => g.state === "post");

  const total = done.reduce((a, g) => a + g.home.score + g.away.score, 0);
  const homeWins = done.filter((g) => g.home.winner).length;
  const awayWins = done.filter((g) => g.away.winner).length;
  const ties = done.length - homeWins - awayWins;
  const margins = done.map((g) => Math.abs(g.home.score - g.away.score));
  const close = margins.filter((m) => m <= 8).length;

  const byWeek = new Map<number, number[]>();
  for (const g of done) byWeek.set(g.week, [...(byWeek.get(g.week) ?? []), g.home.score + g.away.score]);
  const weeks = [...byWeek.keys()].sort((a, b) => a - b);
  const trend = weeks.map((w) => Math.round((byWeek.get(w)!.reduce((a, b) => a + b, 0) / byWeek.get(w)!.length) * 10) / 10);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <SuperBowlOdds season={season} onTeam={onTeam} />
      <View style={{ height: 12 }} />
      <QueryState loading={isLoading} empty={!done.length} emptyText="La temporada aún no tiene juegos terminados">
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 12, marginTop: 4 }}>
          <KPI label="Juegos jugados" value={done.length} sub={`hasta la semana ${weeks.at(-1)}`} />
          <KPI label="Puntos por juego" value={(total / Math.max(1, done.length)).toFixed(1)} color={colors.primary} />
          <KPI label="Cerrados (≤8)" value={`${Math.round((close / Math.max(1, done.length)) * 100)}%`} color={colors.gold} />
        </View>

        <Panel title="Puntos por semana" subtitle="Promedio de puntos totales por partido" icon="trending-up">
          <TrendChart seriesData={[{ label: "Puntos", values: trend }]} labels={weeks.map((w) => `S${w}`)} area />
        </Panel>

        <ScoringByQuarter games={done} />

        <Panel title="¿Gana el local?" icon="home">
          <View style={{ gap: 18 }}>
            <Donut size={130} center={{ title: `${Math.round((homeWins / Math.max(1, done.length)) * 100)}%`, subtitle: "local" }}
              slices={[{ value: homeWins, color: series[0], label: `Local ${homeWins}` }, { value: awayWins, color: series[1], label: `Visita ${awayWins}` }, ...(ties ? [{ value: ties, color: colors.push, label: `Empates ${ties}` }] : [])]} />
            <Donut size={130} center={{ title: `${close}`, subtitle: "cerrados" }}
              slices={[
                { value: margins.filter((m) => m <= 3).length, color: series[4], label: "1–3" },
                { value: margins.filter((m) => m > 3 && m <= 8).length, color: series[0], label: "4–8" },
                { value: margins.filter((m) => m > 8 && m <= 16).length, color: series[1], label: "9–16" },
                { value: margins.filter((m) => m > 16).length, color: series[7], label: "17+" },
              ]} />
          </View>
        </Panel>
      </QueryState>

      <QueryState loading={stats.isLoading} error={stats.error} empty={!stats.data?.length}>
        <OffDefScatter teams={stats.data ?? []} />
        <Ranking title="Ranking de ofensivas" onTeam={onTeam} icon="american-football" metrics={OFFENSE} teams={stats.data ?? []} color={series[0]} />
        <Ranking title="Ranking de defensivas" onTeam={onTeam} icon="shield" metrics={DEFENSE} teams={stats.data ?? []} color={series[1]} />
        <Ranking title="Disciplina y balones" onTeam={onTeam} icon="swap-horizontal" metrics={OTHER} teams={stats.data ?? []} color={series[3]} />
      </QueryState>

      <QueryState loading={standings.isLoading} error={standings.error} empty={!standings.data?.length}>
        <Panel title="Diferencial de puntos" subtitle="Anotados menos recibidos, los 32 equipos" icon="bar-chart">
          <DivergingBars items={[...(standings.data ?? [])].sort((a, b) => b.diff - a.diff).map((r) => ({
            key: r.team.id, logo: r.team.logo, label: r.team.abbr, value: r.diff, display: signed(r.diff), onPress: () => onTeam(r.team.id),
          }))} />
        </Panel>
        <DivisionStrength rows={standings.data ?? []} />
      </QueryState>
    </ScrollView>
  );
}

function ScoringByQuarter({ games }: { games: NflGame[] }) {
  const sums = [0, 0, 0, 0, 0];
  for (const g of games) {
    for (const side of [g.home, g.away]) side.quarters.forEach((p, i) => (sums[Math.min(i, 4)] += p));
  }
  const all = sums.reduce((a, b) => a + b, 0);
  if (!all) return null;
  return (
    <Panel title="¿En qué cuarto se anota más?" subtitle="Porcentaje de todos los puntos de la temporada" icon="time">
      <Bars data={["1er", "2do", "3er", "4to", "TE"].map((label, i) => ({ label, value: sums[i], top: `${Math.round((sums[i] / all) * 100)}%`, color: series[i] }))} />
    </Panel>
  );
}

/** Dispersión: derecha = mejor ofensiva, arriba = mejor defensiva. */
function OffDefScatter({ teams }: { teams: TeamStats[] }) {
  const [w, setW] = useState(320);
  const h = Math.min(w, 380);
  const pts = teams.map((t) => ({ t, x: t.own["passing.totalPointsPerGame"], y: t.opp["passing.totalPointsPerGame"] }));
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const avgX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const avgY = ys.reduce((a, b) => a + b, 0) / ys.length;
  const size = 24;
  const px = (x: number) => ((x - x0) / Math.max(1e-9, x1 - x0)) * (w - size);
  const py = (y: number) => ((y - y0) / Math.max(1e-9, y1 - y0)) * (h - size); // menos puntos permitidos → arriba
  return (
    <Panel title="Ofensiva vs defensiva" subtitle="Derecha anota más · arriba permite menos · líneas = promedio" icon="git-compare">
      <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height: h }}>
        <View style={{ position: "absolute", left: px(avgX) + size / 2, top: 0, bottom: 0, width: 1, backgroundColor: colors.border }} />
        <View style={{ position: "absolute", top: py(avgY) + size / 2, left: 0, right: 0, height: 1, backgroundColor: colors.border }} />
        <Text style={[nflStyles.muted, { position: "absolute", right: 0, top: 0, color: colors.win, fontWeight: "900" }]}>ÉLITE</Text>
        <Text style={[nflStyles.muted, { position: "absolute", left: 0, bottom: 0, color: colors.loss, fontWeight: "900" }]}>EN PROBLEMAS</Text>
        {pts.map((p) => (
          <View key={p.t.team.id} style={{ position: "absolute", left: px(p.x), top: py(p.y) }}>
            <Logo uri={p.t.team.logo} size={size} />
          </View>
        ))}
      </View>
    </Panel>
  );
}

function Ranking({ title, icon, metrics, teams, color, onTeam }: {
  onTeam: (espnId: string) => void;
  title: string;
  icon: "american-football" | "shield" | "swap-horizontal";
  metrics: Metric[];
  teams: TeamStats[];
  color: string;
}) {
  const [key, setKey] = useState(metrics[0].key);
  const [all, setAll] = useState(false);
  const m = metrics.find((x) => x.key === key)!;
  const sorted = [...teams].filter((t) => Number.isFinite(m.get(t))).sort((a, b) => (m.asc ? m.get(a) - m.get(b) : m.get(b) - m.get(a)));
  return (
    <Panel title={title} subtitle={m.asc ? "Menos es mejor" : undefined} icon={icon}>
      <View style={{ marginHorizontal: -16, marginBottom: 8 }}>
        <Chips options={metrics.map((x) => ({ key: x.key, label: x.label }))} value={key} onChange={setKey} />
      </View>
      <RankBars color={color} items={(all ? sorted : sorted.slice(0, 10)).map((t) => ({
        key: t.team.id, logo: t.team.logo, label: t.team.abbr, value: m.get(t), display: (m.fmt ?? d0)(m.get(t)), onPress: () => onTeam(t.team.id),
      }))} />
      <Text onPress={() => setAll(!all)} style={{ color: colors.primary, fontWeight: "800", fontSize: 12, textAlign: "center", marginTop: 10 }}>
        {all ? "Ver solo top 10" : "Ver los 32 equipos"}
      </Text>
    </Panel>
  );
}

function DivisionStrength({ rows }: { rows: StandRow[] }) {
  const m = new Map<string, StandRow[]>();
  for (const r of rows) m.set(r.division, [...(m.get(r.division) ?? []), r]);
  const divs = [...m.entries()]
    .map(([d, rs]) => ({ d, rs: [...rs].sort((a, b) => b.pct - a.pct), pct: rs.reduce((a, r) => a + r.pct, 0) / rs.length }))
    .sort((a, b) => b.pct - a.pct);
  return (
    <Panel title="Fuerza de las divisiones" subtitle="Porcentaje de victorias promedio" icon="grid">
      <View style={{ gap: 10 }}>
        {divs.map((x) => (
          <View key={x.d} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[nflStyles.bold, { width: 74, fontSize: 12 }]}>{x.d}</Text>
            <View style={{ flex: 1, height: 14, backgroundColor: colors.cardAlt, borderRadius: 5, overflow: "hidden" }}>
              <View style={{ width: `${x.pct * 100}%`, height: "100%", backgroundColor: x.d.startsWith("AFC") ? series[7] : series[6] }} />
            </View>
            <Text style={[nflStyles.bold, { width: 40, textAlign: "right", fontSize: 12 }]}>{x.pct.toFixed(3).replace(/^0/, "")}</Text>
            <View style={{ flexDirection: "row" }}>
              {x.rs.map((r) => <Logo key={r.team.id} uri={r.team.logo} size={16} />)}
            </View>
          </View>
        ))}
      </View>
    </Panel>
  );
}
