// Partido completo con datos de ESPN: probabilidad de victoria minuto a minuto, estadísticas,
// series ofensivas (NFL) y números de cada jugador. En vivo se actualiza solo.
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { type GestureResponderEvent, type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Line, Path, Rect } from "react-native-svg";
import { Avatar, Card, SectionTitle } from "@/components/ui";
import type { Drive, StatLine, Summary, SummaryTeam } from "@/lib/espn";
import { useSummary } from "@/lib/espnQueries";
import { colors } from "@/lib/theme";
import type { LeagueId } from "@/lib/types";
import { Chips, Logo } from "./nfl/common";
import { openPlayer } from "./nfl/Leaders";

const periodName = (league: LeagueId, p: number) =>
  league === "mlb" ? `${p}` : p <= 4 ? `${p}Q` : p === 5 ? "TE" : `TE${p - 4}`;

export function GameCenter({ league, espnId }: { league: LeagueId; espnId?: string }) {
  const { data: d } = useSummary(league, espnId);
  if (!d) return null;
  return (
    <>
      {d.state === "pre" ? <Projection d={d} /> : null}
      {d.win.length > 1 ? <WinChart d={d} league={league} /> : null}
      {d.stats.length ? <Stats d={d} /> : null}
      {d.drives.length ? <Drives d={d} league={league} /> : null}
      {d.state !== "pre" && Object.keys(d.players).length ? <Players d={d} league={league} /> : null}
    </>
  );
}

function Projection({ d }: { d: Summary }) {
  const p = d.projection;
  const teams = [d.away, d.home];
  if (!p && !teams.some((t) => d.form[t.id]?.length)) return null;
  return (
    <>
      <SectionTitle title="Pronóstico" icon="analytics" />
      <Card style={{ marginHorizontal: 16, gap: 14 }}>
        {p ? (
          <View style={{ gap: 8 }}>
            <View style={st.between}>
              <Side t={d.away} value={`${p.away.toFixed(0)}%`} />
              <Side t={d.home} value={`${100 - Math.round(p.away)}%`} right />
            </View>
            <View style={st.split}>
              <View style={{ width: `${p.away}%`, backgroundColor: d.away.color }} />
              <View style={{ flex: 1, backgroundColor: d.home.color }} />
            </View>
            <Text style={st.muted}>Probabilidad de ganar según el modelo de ESPN</Text>
          </View>
        ) : null}
        {teams.some((t) => d.form[t.id]?.length) ? (
          <View style={{ gap: 8 }}>
            <Text style={st.sub}>Últimos juegos</Text>
            {teams.map((t) => (
              <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Logo uri={t.logo} size={24} />
                {(d.form[t.id] ?? []).slice(-5).map((g, i) => (
                  <View key={i} style={[st.form, { borderColor: g.result === "W" ? colors.win : g.result === "L" ? colors.loss : colors.push }]}>
                    <Text style={{ color: g.result === "W" ? colors.win : g.result === "L" ? colors.loss : colors.push, fontWeight: "900", fontSize: 11 }}>{g.result === "W" ? "G" : g.result === "L" ? "P" : "E"} {g.score}</Text>
                    <Text style={st.tiny}>vs {g.vs}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : null}
        {d.weather ? <Text style={st.dim}>🌡️ {Math.round((d.weather.temp - 32) / 1.8)} °C · 💨 ráfagas de {Math.round(d.weather.gust * 1.609)} km/h · 🌧️ {d.weather.rain}% de lluvia</Text> : null}
      </Card>
    </>
  );
}

function Side({ t, value, right }: { t: SummaryTeam; value: string; right?: boolean }) {
  return (
    <View style={{ flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
      <Logo uri={t.logo} size={30} />
      <Text style={{ color: t.color, fontWeight: "900", fontSize: 24, fontVariant: ["tabular-nums"] }}>{value}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------
const CH = 170;

/** Arriba manda el visitante, abajo el local; el área se pinta del color de quien va ganando. */
function WinChart({ d, league }: { d: Summary; league: LeagueId }) {
  const [w, setW] = useState(320);
  const [touch, setTouch] = useState<number | null>(null);
  const n = d.win.length;
  const i = Math.min(n - 1, touch ?? n - 1);
  const x = (k: number) => (k / Math.max(1, n - 1)) * w;
  const y = (home: number) => (home / 100) * CH;
  const { line, area, periods, swing } = useMemo(() => {
    const pts = d.win.map((p, k) => `${x(k).toFixed(1)} ${y(p.home).toFixed(1)}`);
    let best = 1;
    for (let k = 1; k < n; k++) if (Math.abs(d.win[k].home - d.win[k - 1].home) > Math.abs(d.win[best].home - d.win[best - 1].home)) best = k;
    return {
      line: `M${pts.join(" L")}`,
      area: `M0 ${CH / 2} L${pts.join(" L")} L${w} ${CH / 2} Z`,
      periods: d.win.flatMap((p, k) => (k === 0 || p.period !== d.win[k - 1].period ? [{ k, p: p.period }] : [])),
      swing: best,
    };
  }, [d.win, w]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = d.win[i];
  const lead = cur.home >= 50 ? d.home : d.away;
  const move = (e: GestureResponderEvent) => setTouch(Math.max(0, Math.min(n - 1, Math.round((e.nativeEvent.locationX / w) * (n - 1)))));
  const s = d.win[swing];
  const delta = s.home - d.win[swing - 1].home;
  return (
    <>
      <SectionTitle title="Probabilidad de ganar" icon="trending-up" />
      <Card style={{ marginHorizontal: 16, gap: 10 }}>
        <View style={st.between}>
          <Side t={lead} value={`${Math.max(cur.home, 100 - cur.home).toFixed(0)}%`} />
          <Text style={st.muted}>{touch === null ? (d.state === "in" ? "Ahora mismo" : "Al final") : `${league === "mlb" ? "Entrada " : ""}${periodName(league, cur.period)}`}</Text>
        </View>
        <View
          onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => true}
          onResponderGrant={move}
          onResponderMove={move}
          onResponderRelease={() => setTouch(null)}
          onResponderTerminate={() => setTouch(null)}
          style={{ height: CH }}
          accessibilityLabel="Gráfica de probabilidad de victoria"
        >
          <View pointerEvents="none">
            <Svg width={w} height={CH}>
              <Defs>
                <ClipPath id="wpTop"><Rect x={0} y={0} width={w} height={CH / 2} /></ClipPath>
                <ClipPath id="wpBottom"><Rect x={0} y={CH / 2} width={w} height={CH / 2} /></ClipPath>
              </Defs>
              {periods.map((p) => (p.k ? <Line key={p.k} x1={x(p.k)} x2={x(p.k)} y1={0} y2={CH} stroke={colors.border} strokeDasharray="3 4" /> : null))}
              <Path d={area} fill={d.away.color} opacity={0.4} clipPath="url(#wpTop)" />
              <Path d={area} fill={d.home.color} opacity={0.4} clipPath="url(#wpBottom)" />
              <Line x1={0} x2={w} y1={CH / 2} y2={CH / 2} stroke={colors.textMuted} strokeWidth={1} />
              <Path d={line} stroke={colors.text} strokeWidth={2} fill="none" strokeLinejoin="round" />
              {touch !== null ? <Line x1={x(i)} x2={x(i)} y1={0} y2={CH} stroke={colors.primary} strokeWidth={1} /> : null}
              <Circle cx={x(i)} cy={y(cur.home)} r={5} fill={lead.color} stroke="#FFF" strokeWidth={2} />
            </Svg>
            <Text style={[st.edge, { top: 2, color: d.away.color }]}>{d.away.abbr} 100%</Text>
            <Text style={[st.edge, { bottom: 2, color: d.home.color }]}>{d.home.abbr} 100%</Text>
          </View>
        </View>
        <View style={{ height: 14 }}>
          {periods.map((p, k) => <Text key={p.k} style={[st.tiny, { position: "absolute", left: x(p.k) + 2, width: (periods[k + 1] ? x(periods[k + 1].k) : w) - x(p.k) }]} numberOfLines={1}>{periodName(league, p.p)}</Text>)}
        </View>
        {touch !== null && cur.text ? <Text style={st.dim} numberOfLines={3}>{cur.text}</Text> : (
          <Text style={st.muted}>Desliza el dedo por la gráfica para ver cada jugada.</Text>
        )}
        {s.text && Math.abs(delta) >= 8 ? (
          <View style={st.swing}>
            <Text style={{ fontSize: 18 }}>⚡</Text>
            <View style={{ flex: 1 }}>
              <Text style={st.bold}>La jugada que más cambió el partido: +{Math.abs(delta).toFixed(0)}% para {(delta > 0 ? d.home : d.away).abbr}</Text>
              <Text style={st.dim} numberOfLines={3}>{s.text}</Text>
            </View>
          </View>
        ) : null}
      </Card>
    </>
  );
}

// ---------------------------------------------------------------------
function Stats({ d }: { d: Summary }) {
  return (
    <>
      <SectionTitle title={d.state === "pre" ? "Frente a frente (temporada)" : "Estadísticas del partido"} icon="stats-chart" />
      <Card style={{ marginHorizontal: 16, gap: 12 }}>
        <View style={st.between}>
          {[d.away, d.home].map((t) => <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Logo uri={t.logo} size={24} /><Text style={st.bold}>{t.abbr}</Text></View>)}
        </View>
        {d.stats.map((x) => <StatBar key={x.label} x={x} away={d.away.color} home={d.home.color} />)}
      </Card>
    </>
  );
}

function StatBar({ x, away, home }: { x: StatLine; away: string; home: string }) {
  const total = x.a + x.b;
  const share = total > 0 ? (x.a / total) * 100 : 50;
  const better = x.a === x.b ? 0 : (x.a > x.b) !== x.lower ? -1 : 1;
  return (
    <View style={{ gap: 4 }}>
      <View style={st.between}>
        <Text style={[st.val, better === -1 && { color: colors.text, fontWeight: "900" }]}>{x.away}</Text>
        <Text style={st.dim}>{x.label}</Text>
        <Text style={[st.val, better === 1 && { color: colors.text, fontWeight: "900" }, { textAlign: "right" }]}>{x.home}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 3, height: 6 }}>
        <View style={{ width: `${Math.min(97, Math.max(3, share))}%`, borderRadius: 3, backgroundColor: away, opacity: better === 1 ? 0.4 : 1 }} />
        <View style={{ flex: 1, borderRadius: 3, backgroundColor: home, opacity: better === -1 ? 0.4 : 1 }} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------
function Drives({ d, league }: { d: Summary; league: LeagueId }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const list = d.state === "in" ? [...d.drives].reverse() : d.drives;
  return (
    <>
      <SectionTitle title={`Series ofensivas (${list.length})`} icon="swap-horizontal" />
      <Card style={{ marginHorizontal: 16, paddingVertical: 4 }}>
        {(all ? list : list.slice(0, 6)).map((x) => <DriveRow key={x.id} x={x} d={d} league={league} open={open === x.id} onPress={() => setOpen(open === x.id ? null : x.id)} />)}
        {list.length > 6 ? <Text onPress={() => setAll(!all)} style={st.more}>{all ? "Ver menos" : `Ver las ${list.length} series`}</Text> : null}
      </Card>
    </>
  );
}

function DriveRow({ x, d, league, open, onPress }: { x: Drive; d: Summary; league: LeagueId; open: boolean; onPress: () => void }) {
  const t = x.team === d.home.id ? d.home : d.away;
  const color = x.score ? colors.win : /Interc|Fumble|perdido|4ta|fallado|bloque/i.test(x.result) ? colors.loss : colors.textDim;
  const [lo, hi] = [Math.min(x.from, x.to), Math.max(x.from, x.to)].map((v) => Math.min(100, Math.max(0, v)));
  return (
    <View style={st.drive}>
      <Pressable onPress={onPress} style={{ gap: 6 }} accessibilityRole="button">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Logo uri={t.logo} size={24} />
          <Text style={[st.bold, { color, flex: 1 }]} numberOfLines={1}>{x.result}</Text>
          <Text style={st.muted}>{periodName(league, x.period)} {x.clock}</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={14} color={colors.textMuted} />
        </View>
        {/* Mini campo: cuánto avanzó la serie */}
        <View style={st.field}>
          {[25, 50, 75].map((m) => <View key={m} style={{ position: "absolute", left: `${m}%`, top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,255,255,0.18)" }} />)}
          <View style={{ position: "absolute", left: `${lo}%`, width: `${Math.max(1.5, hi - lo)}%`, top: 1, bottom: 1, borderRadius: 4, backgroundColor: t.color }} />
        </View>
        <Text style={st.muted}>{x.text}</Text>
      </Pressable>
      {open ? (
        <View style={{ gap: 6, marginTop: 8 }}>
          {x.plays.map((p) => (
            <View key={p.id} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={[st.tiny, { width: 38, paddingTop: 1 }]}>{p.clock}</Text>
              <Text style={[st.dim, { flex: 1 }, p.scoring && { color: colors.win, fontWeight: "800" }]}>{p.text}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------
function Players({ d, league }: { d: Summary; league: LeagueId }) {
  const [team, setTeam] = useState(d.away.id);
  const tables = d.players[team] ?? [];
  const [cat, setCat] = useState(tables[0]?.key ?? "");
  const [all, setAll] = useState(false);
  const t = tables.find((x) => x.key === cat) ?? tables[0];
  const rows = all ? t?.rows : t?.rows.slice(0, 8);
  return (
    <>
      <SectionTitle title="Números de los jugadores" icon="people" />
      <Card style={{ marginHorizontal: 16, paddingHorizontal: 0, gap: 8 }}>
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: 14 }}>
          {[d.away, d.home].map((k) => (
            <Pressable key={k.id} onPress={() => setTeam(k.id)} style={[st.teamBtn, team === k.id && { borderColor: colors.primary, backgroundColor: colors.cardAlt }]}>
              <Logo uri={k.logo} size={22} /><Text style={st.bold}>{k.abbr}</Text>
            </Pressable>
          ))}
        </View>
        {tables.length > 1 ? <Chips options={tables.map((x) => ({ key: x.key, label: x.label }))} value={t?.key ?? ""} onChange={setCat} /> : null}
        {t ? (
          <View style={{ flexDirection: "row" }}>
            <View style={{ width: 142, paddingLeft: 14 }}>
              <Text style={[st.th, { textAlign: "left", height: 26 }]}>Jugador</Text>
              {rows!.map((r) => (
                <Pressable key={r.id} onPress={() => openPlayer(league, r.id)} style={st.player}>
                  <Avatar uri={r.headshot} name={r.name} size={26} />
                  <Text style={[st.bold, { flex: 1, fontSize: 12 }]} numberOfLines={1}>{r.name}</Text>
                </Pressable>
              ))}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 14 }}>
              <View>
                <View style={{ flexDirection: "row", height: 26 }}>{t.columns.map((c, i) => <Text key={i} style={st.th}>{c}</Text>)}</View>
                {rows!.map((r) => <View key={r.id} style={{ flexDirection: "row", height: 38, alignItems: "center" }}>{r.stats.map((v, i) => <Text key={i} style={st.td}>{v}</Text>)}</View>)}
              </View>
            </ScrollView>
          </View>
        ) : null}
        {t && t.rows.length > 8 ? <Text onPress={() => setAll(!all)} style={st.more}>{all ? "Ver menos" : `Ver los ${t.rows.length} jugadores`}</Text> : null}
      </Card>
    </>
  );
}

const st = StyleSheet.create({
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  split: { flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden", gap: 3 },
  muted: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  dim: { color: colors.textDim, fontSize: 12, lineHeight: 17 },
  sub: { color: colors.textDim, fontSize: 12, fontWeight: "800" },
  bold: { color: colors.text, fontWeight: "800", fontSize: 13 },
  tiny: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  form: { flex: 1, alignItems: "center", paddingVertical: 5, borderRadius: 8, borderWidth: 1, backgroundColor: colors.cardAlt },
  edge: { position: "absolute", left: 4, fontSize: 10, fontWeight: "900" },
  swing: { flexDirection: "row", gap: 10, padding: 10, borderRadius: 12, backgroundColor: colors.cardAlt, alignItems: "center" },
  val: { width: 62, color: colors.textDim, fontWeight: "700", fontSize: 13, fontVariant: ["tabular-nums"] },
  drive: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  field: { height: 12, borderRadius: 5, backgroundColor: "#14532D", overflow: "hidden" },
  more: { color: colors.primary, fontWeight: "800", fontSize: 12, textAlign: "center", paddingVertical: 10 },
  teamBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  th: { minWidth: 46, textAlign: "center", color: colors.textMuted, fontSize: 10, fontWeight: "900", paddingTop: 6 },
  td: { minWidth: 46, textAlign: "center", color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"], paddingHorizontal: 3 },
  player: { height: 38, flexDirection: "row", alignItems: "center", gap: 6 },
});
