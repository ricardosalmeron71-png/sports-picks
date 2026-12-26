// Quiniela de playoffs: cada quien llena su cuadro hasta el Super Bowl.
// Antes de que termine la temporada regular es de práctica (se guarda en el teléfono).
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Logo, QueryState } from "@/components/nfl/common";
import { Avatar, Button, Card, Gradient, SectionTitle } from "@/components/ui";
import { useGroup, useGroupBrackets, useSaveBracket } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { type BracketPicks, choose, countPicks, emptyPicks, isComplete, type Match, matches, MAX_POINTS, prune, readPicks, results, type Round, ROUND_LIST, ROUND_POINTS, score, type Seeds, winnerOf } from "@/lib/bracket";
import { showAlert } from "@/lib/dialog";
import { playoffPicture, ROUND_ES, type StandRow } from "@/lib/nfl";
import { useNflNow, useNflPlayoffs, useNflStandings } from "@/lib/nflQueries";
import { colors } from "@/lib/theme";

export default function BracketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { userId } = useAuth();
  const group = useGroup(id);
  const now = useNflNow();
  const season = now.data?.season;
  const standings = useNflStandings(season);
  const games = useNflPlayoffs(season, true);
  const pool = useGroupBrackets(id, season);
  const save = useSaveBracket(id, season, userId);

  const rows = standings.data ?? [];
  const seeds: Seeds = useMemo(() => ({ AFC: playoffPicture(rows, "AFC").seeds, NFC: playoffPicture(rows, "NFC").seeds }), [standings.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const official = rows.length === 32 && rows.every((r) => r.w + r.l + r.t >= 17); // las semillas ya no cambian
  const locked = !!pool.data?.locked;
  const open = official && !!pool.data && !locked;
  const mine = pool.data?.brackets.find((b) => b.user_id === userId);

  const key = `bracket:${id}:${season}`;
  const [draft, setDraft] = useState<{ picks: BracketPicks; tiebreak: number } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [view, setView] = useState<string | null>(null); // cuadro de otro (solo cuando ya cerró)

  // Carga: lo guardado en el grupo; si no hay, la práctica del teléfono
  useEffect(() => {
    if (!season || pool.isLoading || draft) return;
    if (mine) return setDraft({ picks: readPicks(mine.picks), tiebreak: mine.tiebreak });
    AsyncStorage.getItem(key)
      .then((v) => { const o = v ? JSON.parse(v) : null; setDraft({ picks: readPicks(o?.picks), tiebreak: Number(o?.tiebreak) || 45 }); })
      .catch(() => setDraft({ picks: emptyPicks(), tiebreak: 45 }));
  }, [season, pool.isLoading, mine, draft, key]);

  const change = (next: { picks: BracketPicks; tiebreak: number }) => {
    setDraft(next);
    setDirty(true);
    AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => {});
  };

  const real = results(games.data ?? []);
  const shown = view ? pool.data?.brackets.find((b) => b.user_id === view) : null;
  const myPicks = draft && seeds.AFC.length === 7 ? prune(seeds, draft.picks) : emptyPicks();
  const picks = locked ? readPicks((shown ?? mine)?.picks) : myPicks;
  const rounds = seeds.AFC.length === 7 && seeds.NFC.length === 7 ? matches(seeds, picks) : [];
  const champion = [...seeds.AFC, ...seeds.NFC].find((t) => picks[4][0] === t.team.id);
  const shownUser = view ?? userId;
  const tiebreak = locked ? (shown ?? mine)?.tiebreak : draft?.tiebreak;

  const table = (pool.data?.brackets ?? []).map((b) => ({ b, s: score(readPicks(b.picks), real) })).sort((x, y) =>
    y.s.points - x.s.points || (real.superBowlTotal !== null ? Math.abs(x.b.tiebreak - real.superBowlTotal) - Math.abs(y.b.tiebreak - real.superBowlTotal) : y.s.max - x.s.max));
  const member = (u: string) => pool.data?.members.find((m) => m.user_id === u);

  const onSave = async () => {
    if (!draft) return;
    try {
      await save.mutateAsync({ picks: myPicks, tiebreak: draft.tiebreak });
      setDirty(false);
      showAlert("¡Quiniela guardada! 🏆", "Puedes cambiarla hasta que empiece el primer juego de playoffs.");
    } catch (e) {
      showAlert("No se guardó", (e as Error).message);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
        <Gradient colors={["#1D4ED8", "#7F1D1D"]} style={st.hero}>
          <Text style={st.kicker}>{group.data?.name?.toUpperCase() ?? ""}</Text>
          <Text style={st.title}>Quiniela de playoffs</Text>
          {champion ? (
            <View style={{ alignItems: "center", marginTop: 10, gap: 4 }}>
              <Logo uri={champion.team.logo} size={72} />
              <Text style={{ color: colors.gold, fontWeight: "900", fontSize: 16 }}>🏆 {champion.team.name}</Text>
            </View>
          ) : <Text style={st.heroSub}>¿Quién gana el Super Bowl?</Text>}
        </Gradient>

        <QueryState loading={now.isLoading || standings.isLoading || pool.isLoading} error={now.error ?? standings.error ?? pool.error} empty={!rounds.length}>
          <Status official={official} locked={locked} ready={pool.data !== null} saved={!!mine} dirty={dirty} />

          {locked && table.length ? (
            <>
              <SectionTitle title="Tabla de la quiniela" icon="podium" />
              <Card style={{ marginHorizontal: 16, paddingVertical: 4 }}>
                {table.map(({ b, s }, i) => (
                  <Pressable key={b.user_id} onPress={() => setView(b.user_id)} style={[st.row, b.user_id === shownUser && { backgroundColor: "rgba(34,211,238,0.1)" }]}>
                    <Text style={[st.pos, i === 0 && { color: colors.gold }]}>{i + 1}</Text>
                    <Avatar uri={member(b.user_id)?.avatar_url} name={member(b.user_id)?.display_name} size={32} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={st.name} numberOfLines={1}>{member(b.user_id)?.display_name ?? "Ya no está en el grupo"}</Text>
                      <Text style={st.muted}>{s.hits} aciertos · puede llegar a {s.max}</Text>
                    </View>
                    <Logo uri={[...seeds.AFC, ...seeds.NFC].find((t) => readPicks(b.picks)[4][0] === t.team.id)?.team.logo ?? ""} size={26} />
                    <Text style={st.pts}>{s.points}</Text>
                  </Pressable>
                ))}
              </Card>
              <Text style={[st.muted, { paddingHorizontal: 16, paddingTop: 8 }]}>Toca a alguien para ver su cuadro.</Text>
            </>
          ) : null}

          {locked && !picks[1].length ? <Text style={st.note}>No llenaste tu quiniela este año.</Text> : (
            <>
              {locked && shownUser !== userId ? <SectionTitle title={`Cuadro de ${member(shownUser!)?.display_name ?? ""}`} icon="git-network" /> : null}
              {!locked ? <Progress n={countPicks(picks)} /> : null}
              {rounds.map((ms, i) => (
                <View key={i}>
                  <View style={st.roundHead}>
                    <Text style={[st.round, i === 3 && { color: colors.gold }]}>{ROUND_ES[i + 1]}</Text>
                    <Text style={st.muted}>{ROUND_POINTS[(i + 1) as Round]} {i === 0 ? "punto" : "puntos"} por acierto</Text>
                  </View>
                  <View style={st.grid}>
                    {(i === 3 ? [ms] : [ms.filter((m) => m.conf === "AFC"), ms.filter((m) => m.conf === "NFC")]).map((col, c) => (
                      <View key={c} style={{ flex: 1, minWidth: 0, gap: 10 }}>
                        {col.map((m) => (
                          <MatchCard key={m.key} m={m} winner={winnerOf(m, picks)} real={real} full={i === 3}
                            onPick={!locked && draft ? (t) => change({ ...draft, picks: choose(seeds, myPicks, m, t) }) : undefined} />
                        ))}
                      </View>
                    ))}
                  </View>
                </View>
              ))}

              <Card style={{ marginHorizontal: 16, marginTop: 16, gap: 10 }}>
                <Text style={st.name}>Desempate: puntos totales del Super Bowl</Text>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 22 }}>
                  {!locked && draft ? <Step icon="remove" label="Bajar desempate" onPress={() => change({ ...draft, tiebreak: Math.max(0, draft.tiebreak - 1) })} /> : null}
                  <Text style={{ color: colors.text, fontWeight: "900", fontSize: 34, minWidth: 60, textAlign: "center" }}>{tiebreak ?? 45}</Text>
                  {!locked && draft ? <Step icon="add" label="Subir desempate" onPress={() => change({ ...draft, tiebreak: Math.min(200, draft.tiebreak + 1) })} /> : null}
                </View>
                <Text style={[st.muted, { textAlign: "center" }]}>Si dos empatan en puntos, gana el que más se acerque.</Text>
              </Card>
            </>
          )}

          {!locked && official && pool.data ? (
            <>
              <SectionTitle title="¿Quién ya la llenó?" icon="people" />
              <Card style={{ marginHorizontal: 16, paddingVertical: 4 }}>
                {pool.data.members.map((m) => (
                  <View key={m.user_id} style={st.row}>
                    <Avatar uri={m.avatar_url} name={m.display_name} size={30} />
                    <Text style={[st.name, { flex: 1 }]} numberOfLines={1}>{m.display_name}</Text>
                    <Text style={{ color: m.filled ? colors.win : colors.textMuted, fontWeight: "800", fontSize: 12 }}>{m.filled ? "✅ Lista" : "Pendiente"}</Text>
                  </View>
                ))}
              </Card>
            </>
          ) : null}
          <Text style={st.note}>Se pueden ganar hasta {MAX_POINTS} puntos. Como en la NFL, en la ronda divisional la semilla 1 recibe a la peor semilla que siga viva.</Text>
        </QueryState>
      </ScrollView>

      {open ? (
        <View style={st.bar}>
          <Button title={isComplete(myPicks) ? (mine && !dirty ? "✅ Quiniela guardada" : mine ? "Guardar cambios" : "🔒 Guardar mi quiniela") : `Faltan ${13 - countPicks(myPicks)} por elegir`}
            onPress={onSave} disabled={!isComplete(myPicks) || (!!mine && !dirty)} loading={save.isPending} />
        </View>
      ) : null}
    </View>
  );
}

function Status({ official, locked, ready, saved, dirty }: { official: boolean; locked: boolean; ready: boolean; saved: boolean; dirty: boolean }) {
  const [icon, title, text] =
    locked ? ["🔒", "Quiniela cerrada", "Los playoffs ya empezaron. La tabla se actualiza con cada resultado."]
    : !official ? ["🧪", "Modo práctica", "Estos cruces son con las posiciones de hoy y van a cambiar. La quiniela oficial abre cuando termine la semana 18 y cierra al empezar el primer juego de comodines. Lo que elijas aquí se guarda solo en tu teléfono."]
    : !ready ? ["📱", "Guardada en tu teléfono", "La quiniela del grupo todavía no está activada, por ahora solo tú la ves."]
    : saved && !dirty ? ["✅", "Tu quiniela está guardada", "La puedes cambiar hasta que empiece el primer juego. Los cuadros de los demás se revelan ese día."]
    : ["✍️", "¡Ya está abierta!", "Llena tu cuadro y guárdalo antes de que empiece el primer juego de comodines."];
  return (
    <View style={st.status}>
      <Text style={{ fontSize: 22 }}>{icon}</Text>
      <View style={{ flex: 1 }}>
        <Text style={st.name}>{title}</Text>
        <Text style={st.dim}>{text}</Text>
      </View>
    </View>
  );
}

function Progress({ n }: { n: number }) {
  return (
    <View style={{ paddingHorizontal: 16, marginTop: 14, gap: 5 }}>
      <Text style={st.muted}>{n} de 13 elegidos</Text>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: "hidden" }}><View style={{ width: `${(n / 13) * 100}%`, height: "100%", backgroundColor: n === 13 ? colors.win : colors.primary }} /></View>
    </View>
  );
}

function Step({ icon, label, onPress }: { icon: "add" | "remove"; label: string; onPress: () => void }) {
  return <Pressable onPress={onPress} hitSlop={8} accessibilityLabel={label} style={st.step}><Ionicons name={icon} size={24} color={colors.primary} /></Pressable>;
}

function MatchCard({ m, winner, real, full, onPick }: { m: Match; winner: string | null; real: ReturnType<typeof results>; full: boolean; onPick?: (team: string) => void }) {
  const side = (t: StandRow | null, i: number) => {
    if (!t) return <View key={i} style={[st.side, { opacity: 0.6 }]}><View style={st.empty} /><Text style={[st.muted, { flex: 1 }]}>Por definir</Text></View>;
    const on = winner === t.team.id;
    const hit = on && real.winners[m.round].includes(t.team.id);
    const miss = on && !hit && real.out.has(t.team.id);
    const c = hit ? colors.win : miss ? colors.loss : colors.primary;
    return (
      <Pressable key={i} disabled={!onPick || !m.a || !m.b} onPress={() => onPick?.(t.team.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
        style={[st.side, on && { borderColor: c, backgroundColor: `${c}22` }, winner && !on && { opacity: 0.5 }]}>
        <Text style={st.seed}>{t.seed}</Text>
        <Logo uri={t.team.logo} size={28} />
        <Text style={[st.name, { flex: 1 }]} numberOfLines={1}>{full ? t.team.short : t.team.abbr}</Text>
        {on ? <Text style={{ color: c, fontWeight: "900" }}>{miss ? "✗" : "✓"}</Text> : null}
      </Pressable>
    );
  };
  return (
    <View style={[st.match, m.round === 4 && { borderColor: colors.gold }]}>
      {m.conf ? <Text style={{ fontSize: 10, fontWeight: "900", color: m.conf === "AFC" ? "#F87171" : "#60A5FA" }}>{m.conf}</Text> : null}
      {side(m.a, 0)}
      {side(m.b, 1)}
    </View>
  );
}

const st = StyleSheet.create({
  hero: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 16 },
  kicker: { color: "#CBD5E1", fontWeight: "900", fontSize: 11, letterSpacing: 2 },
  title: { color: "#FFF", fontWeight: "900", fontSize: 26 },
  heroSub: { color: "#E2E8F0", marginTop: 4, fontWeight: "700" },
  status: { flexDirection: "row", gap: 12, alignItems: "center", margin: 16, marginBottom: 0, padding: 12, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  name: { color: colors.text, fontWeight: "800", fontSize: 14 },
  dim: { color: colors.textDim, fontSize: 12, lineHeight: 17 },
  muted: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  note: { color: colors.textMuted, fontSize: 12, lineHeight: 18, padding: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, paddingHorizontal: 4, borderRadius: 8 },
  pos: { width: 20, textAlign: "center", color: colors.textMuted, fontWeight: "900" },
  pts: { color: colors.text, fontWeight: "900", fontSize: 20, minWidth: 30, textAlign: "right" },
  roundHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, marginTop: 20, marginBottom: 8 },
  round: { color: colors.text, fontWeight: "900", fontSize: 17 },
  grid: { flexDirection: "row", gap: 10, paddingHorizontal: 16 },
  match: { gap: 6, padding: 8, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  side: { flexDirection: "row", alignItems: "center", gap: 7, minHeight: 44, paddingHorizontal: 8, borderRadius: 10, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.cardAlt },
  seed: { width: 12, color: colors.textMuted, fontWeight: "900", fontSize: 12 },
  empty: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.border },
  step: { width: 46, height: 46, borderRadius: 23, borderWidth: 1.5, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  bar: { padding: 12, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bgElevated },
});
