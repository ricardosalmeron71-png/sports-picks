// Rumbo al Super Bowl: cuenta regresiva, cuadro (real o proyectado), semillas y camino de cada equipo.
import { Ionicons } from "@expo/vector-icons";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { holdSwipe } from "@/components/SwipeTabs";
import { HighlightsButton } from "@/components/Highlights";
import { Gradient } from "@/components/ui";
import { CLINCH_ES, type Conf, fmtProb, type NflGame, type TeamOdds, playoffPicture, ROUND_ES, type StandRow } from "@/lib/nfl";
import { useNflOdds, useNflPlayoffs, useNflSeasonGames, useNflStandings } from "@/lib/nflQueries";
import { NEXT_SUPER_BOWL, SUPER_BOWLS } from "@/lib/superbowls";
import { colors, hex } from "@/lib/theme";
import { fmtDateTime } from "@/lib/time";
import { highlightQuery } from "@/lib/youtube";
import { Bracket, fromGames, projected } from "./Bracket";
import { Logo, Panel, QueryState, nflStyles } from "./common";
import { OddsFunnel, SuperBowlOdds } from "./Odds";

function Countdown() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const ms = Math.max(0, Date.parse(NEXT_SUPER_BOWL.date) - now);
  const parts = [
    [Math.floor(ms / 86_400_000), "días"],
    [Math.floor(ms / 3_600_000) % 24, "horas"],
    [Math.floor(ms / 60_000) % 60, "min"],
  ] as const;
  return (
    <Gradient colors={["#1D4ED8", "#7F1D1D"]} style={st.hero}>
      <Text style={st.heroKicker}>RUMBO AL</Text>
      <Text style={st.heroTitle}>SUPER BOWL {NEXT_SUPER_BOWL.n}</Text>
      <Text style={st.heroSub}>{NEXT_SUPER_BOWL.venue} · 14 feb 2027</Text>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
        {parts.map(([v, l]) => (
          <View key={l} style={st.count}>
            <Text style={st.countNum}>{v}</Text>
            <Text style={st.countLabel}>{l}</Text>
          </View>
        ))}
      </View>
    </Gradient>
  );
}

export function NflRoad({ season, team, focus, onSelectTeam, onTeam }: {
  focus?: boolean; // llegó desde la ficha de un equipo: baja directo a su camino
  season: number;
  team: string | null;
  onSelectTeam: (espnId: string) => void;
  onTeam: (espnId: string) => void;
}) {
  const standings = useNflStandings(season);
  const po = useNflPlayoffs(season, true);
  const rows = standings.data ?? [];
  const afc = playoffPicture(rows, "AFC");
  const nfc = playoffPicture(rows, "NFC");
  const real = po.data ?? [];
  const selected = rows.find((r) => r.team.id === team) ?? afc.seeds[0];
  const odds = new Map((useNflOdds(season).data?.teams ?? []).map((t) => [t.team.id, t]));
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const roadY = useRef(0);
  const placed = useRef(false);

  const toRoad = () => scroll.current?.scrollTo({ y: roadY.current, animated: true });
  const pickAndGo = (id: string) => {
    onSelectTeam(id);
    toRoad();
  };

  return (
    <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: 40 }}>
      {season === NEXT_SUPER_BOWL.season && !SUPER_BOWLS.some((s) => s.season === season) ? <Countdown /> : null}
      <SuperBowlOdds season={season} onTeam={pickAndGo} />
      <QueryState loading={standings.isLoading} error={standings.error} empty={!rows.length}>
        <View style={{ marginTop: 14 }}>
          <Text style={st.section}>{real.length ? "🏆 Cuadro de playoffs" : "🔮 Si la temporada terminara hoy"}</Text>
          <Text style={[nflStyles.muted, { paddingHorizontal: 16, marginBottom: 8 }]}>
            {real.length ? "Resultados en vivo" : "Proyección con las posiciones actuales · desliza para ver todas las rondas"}
          </Text>
          <Bracket rounds={real.length ? fromGames(real) : projected(afc.seeds, nfc.seeds)} />
        </View>

        <Conference conf="AFC" picture={afc} odds={odds} onTeam={pickAndGo} />
        <Conference conf="NFC" picture={nfc} odds={odds} onTeam={pickAndGo} />

        {selected ? (
          <View
            onLayout={(e) => {
              roadY.current = e.nativeEvent.layout.y;
              if (focus && !placed.current) {
                placed.current = true;
                // Espera a que el resto termine de acomodarse antes de bajar
                setTimeout(toRoad, 400);
              }
            }}
          >
            <Text style={[st.section, { marginTop: 18 }]}>🛣️ El camino de cada equipo</Text>
            <ScrollView ref={strip} horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 6, paddingVertical: 8 }}>
              {[...rows].sort((a, b) => a.team.abbr.localeCompare(b.team.abbr)).map((r) => (
                <Pressable
                  key={r.team.id}
                  onPress={() => onSelectTeam(r.team.id)}
                  onLayout={r.team.id === selected.team.id ? (e) => strip.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 160), animated: false }) : undefined}
                  style={[st.pick, r.team.id === selected.team.id && st.pickOn]}
                >
                  <Logo uri={r.team.logo} size={32} />
                  <Text style={[nflStyles.muted, { fontWeight: "800" }]}>{r.team.abbr}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <TeamRoad season={season} row={selected} odds={odds.get(selected.team.id)} playoffs={real} onTeam={onTeam} />
          </View>
        ) : null}
      </QueryState>
    </ScrollView>
  );
}

function Conference({ conf, picture, odds, onTeam }: { odds: Map<string, TeamOdds>; conf: Conf; picture: ReturnType<typeof playoffPicture>; onTeam: (id: string) => void }) {
  const logos = (list: StandRow[], dim?: boolean) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
      {list.map((r) => (
        <Pressable key={r.team.id} onPress={() => onTeam(r.team.id)} style={{ alignItems: "center", opacity: dim ? 0.4 : 1 }}>
          <Logo uri={r.team.logo} size={28} />
          <Text style={nflStyles.muted}>{r.w}-{r.l}{r.t ? `-${r.t}` : ""}</Text>
        </Pressable>
      ))}
    </View>
  );
  return (
    <Panel title={`Semillas ${conf}`} icon="medal" subtitle="SB = probabilidad de llegar al Super Bowl · toca un equipo">
      {picture.seeds.map((r) => (
        <Pressable key={r.team.id} onPress={() => onTeam(r.team.id)} style={st.seedRow}>
          <View style={[st.seedBadge, r.seed === 1 && { backgroundColor: colors.gold }]}>
            <Text style={{ color: r.seed === 1 ? "#1A1300" : colors.text, fontWeight: "900", fontSize: 12 }}>{r.seed}</Text>
          </View>
          <Logo uri={r.team.logo} size={26} />
          <View style={{ flex: 1 }}>
            <Text style={[nflStyles.bold, { fontSize: 13 }]}>{r.team.short}</Text>
            <Text style={nflStyles.muted}>{r.clinch ? CLINCH_ES[r.clinch] ?? r.clinch : "En zona de clasificación"}{r.seed === 1 ? " · descanso" : ""}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={nflStyles.bold}>{r.w}-{r.l}{r.t ? `-${r.t}` : ""}</Text>
            {odds.has(r.team.id) ? <Text style={{ color: colors.gold, fontSize: 11, fontWeight: "800" }}>{fmtProb(odds.get(r.team.id)!.superBowl)} SB</Text> : null}
          </View>
        </Pressable>
      ))}
      {picture.hunt.length ? <><Text style={st.group}>En la pelea</Text>{logos(picture.hunt)}</> : null}
      {picture.out.length ? <><Text style={st.group}>Eliminados</Text>{logos(picture.out, true)}</> : null}
    </Panel>
  );
}

function TeamRoad({ season, row, odds, playoffs, onTeam }: { odds?: TeamOdds; season: number; row: StandRow; playoffs: NflGame[]; onTeam: (id: string) => void }) {
  const { games } = useNflSeasonGames(season, 18);
  const mine = games.filter((g) => g.home.team.id === row.team.id || g.away.team.id === row.team.id);
  const pending = mine.filter((g) => g.state !== "post");
  const played = mine.filter((g) => g.state === "post");
  const poMine = playoffs.filter((g) => g.home.team.id === row.team.id || g.away.team.id === row.team.id);
  const eliminated = row.clinch === "e" || poMine.some((g) => g.state === "post" && !(g.home.team.id === row.team.id ? g.home : g.away).winner);
  const inside = row.seed <= 7;

  const status = eliminated
    ? "Fuera de la carrera esta temporada"
    : inside
      ? `Semilla #${row.seed} ${row.conf}${row.clinch ? ` · ${CLINCH_ES[row.clinch] ?? ""}` : " (aún sin asegurar)"}`
      : `#${row.seed} en la ${row.conf}: necesita remontar al top 7`;

  const rounds = row.seed === 1 ? [2, 3, 4] : [1, 2, 3, 4];
  return (
    <View style={[st.road, { borderColor: hex(undefined, colors.border) }]}>
      <Pressable onPress={() => onTeam(row.team.id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 }}>
        <Logo uri={row.team.logo} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: "900", fontSize: 17 }}>{row.team.name}</Text>
          <Text style={{ color: eliminated ? colors.loss : inside ? colors.win : colors.gold, fontSize: 12, fontWeight: "700" }}>{status}</Text>
          <Text style={nflStyles.muted}>{row.w}-{row.l}{row.t ? `-${row.t}` : ""} · Local {row.home} · Visita {row.road} · División {row.divRec}</Text>
        </View>
      </Pressable>

      {odds && !eliminated ? <OddsFunnel odds={odds} /> : null}

      <Step done title={`Temporada regular (${played.length} jugados)`}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
          {played.map((g) => {
            const me = g.home.team.id === row.team.id ? g.home : g.away;
            const rival = me === g.home ? g.away : g.home;
            return (
              <View key={g.id} style={[st.result, { borderColor: me.winner ? colors.win : rival.winner ? colors.loss : colors.push }]}>
                <Logo uri={rival.team.logo} size={18} />
                <Text style={[nflStyles.muted, { color: me.winner ? colors.win : rival.winner ? colors.loss : colors.push, fontWeight: "900" }]}>{me.score}-{rival.score}</Text>
              </View>
            );
          })}
        </View>
      </Step>

      {pending.length ? (
        <Step title="Lo que falta">
          {pending.map((g) => {
            const home = g.home.team.id === row.team.id;
            const rival = home ? g.away : g.home;
            return (
              <View key={g.id} style={st.seedRow}>
                <Text style={[nflStyles.muted, { width: 46 }]}>Sem {g.week}</Text>
                <Text style={nflStyles.dim}>{home ? "vs" : "@"}</Text>
                <Logo uri={rival.team.logo} size={22} />
                <Text style={[nflStyles.bold, { flex: 1, fontSize: 13 }]}>{rival.team.short}</Text>
                <Text style={nflStyles.muted}>{g.state === "in" ? `EN VIVO ${g.home.score}-${g.away.score}` : fmtDateTime(g.date)}</Text>
              </View>
            );
          })}
        </Step>
      ) : null}

      {!eliminated || poMine.length ? rounds.map((r) => {
        const g = poMine.find((x) => x.week === r);
        const me = g ? (g.home.team.id === row.team.id ? g.home : g.away) : null;
        const rival = g ? (me === g.home ? g.away : g.home) : null;
        return (
          <Step key={r} title={r === 4 ? `Super Bowl ${NEXT_SUPER_BOWL.n}` : ROUND_ES[r]} gold={r === 4} done={g?.state === "post" && me?.winner}>
            {g && rival && me ? (
              <View style={{ gap: 6 }}>
                <View style={st.seedRow}>
                  <Logo uri={rival.team.logo} size={22} />
                  <Text style={[nflStyles.bold, { flex: 1 }]}>vs {rival.team.short}</Text>
                  <Text style={[nflStyles.bold, g.state === "post" && { color: me.winner ? colors.win : colors.loss }]}>{g.state === "pre" ? fmtDateTime(g.date) : `${me.score}-${rival.score}`}</Text>
                </View>
                {g.state === "post" ? <HighlightsButton compact label="Highlights" query={highlightQuery({ league: "nfl", away: g.away.team.name, home: g.home.team.name, date: g.date, extra: g.headline ?? "" })} /> : null}
              </View>
            ) : (
              <Text style={nflStyles.muted}>
                {r === 1 && inside ? "Rival según la semilla final" : r === 1 ? "Primero hay que clasificar" : r === 2 && row.seed === 1 ? "Descanso en comodines; entra aquí" : "Por definir"}
              </Text>
            )}
          </Step>
        );
      }) : null}
    </View>
  );
}

function Step({ title, children, done, gold }: { title: string; children: React.ReactNode; done?: boolean | null; gold?: boolean }) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ alignItems: "center" }}>
        <Ionicons name={gold ? "trophy" : done ? "checkmark-circle" : "ellipse-outline"} size={20} color={gold ? colors.gold : done ? colors.win : colors.textMuted} />
        {!gold ? <View style={{ flex: 1, width: 2, backgroundColor: colors.border }} /> : null}
      </View>
      <View style={{ flex: 1, paddingBottom: 14 }}>
        <Text style={[nflStyles.bold, { marginBottom: 6, color: gold ? colors.gold : colors.text }]}>{title}</Text>
        {children}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  hero: { marginHorizontal: 12, marginTop: 4, borderRadius: 18, padding: 18, alignItems: "center" },
  heroKicker: { color: "rgba(255,255,255,0.8)", fontWeight: "900", letterSpacing: 4, fontSize: 11 },
  heroTitle: { color: "#fff", fontWeight: "900", fontSize: 26, fontStyle: "italic" },
  heroSub: { color: "rgba(255,255,255,0.85)", fontSize: 12 },
  count: { minWidth: 72, alignItems: "center", paddingVertical: 8, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.3)" },
  countNum: { color: "#fff", fontWeight: "900", fontSize: 24, fontVariant: ["tabular-nums"] },
  countLabel: { color: "rgba(255,255,255,0.75)", fontSize: 11 },
  section: { color: colors.text, fontWeight: "900", fontSize: 17, paddingHorizontal: 16 },
  seedRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 5 },
  seedBadge: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.cardAlt },
  group: { color: colors.textDim, fontWeight: "900", fontSize: 11, textTransform: "uppercase", marginTop: 10, marginBottom: 6 },
  pick: { alignItems: "center", padding: 6, borderRadius: 12, borderWidth: 1, borderColor: "transparent" },
  pickOn: { borderColor: colors.primary, backgroundColor: colors.card },
  road: { marginHorizontal: 12, padding: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1 },
  result: { flexDirection: "row", alignItems: "center", gap: 3, borderWidth: 1, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 2 },
});
