// Lesiones: tablero por liga y resumen por equipo (para el partido y la ficha del equipo).
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Avatar } from "@/components/ui";
import { type Injury, type InjuryLevel, relevant, type TeamInjuries } from "@/lib/espn";
import { useTeams } from "@/lib/api";
import { useInjuries } from "@/lib/espnQueries";
import { colors } from "@/lib/theme";
import { fmtDate } from "@/lib/time";
import type { LeagueId } from "@/lib/types";
import { Chips, Logo, QueryState } from "./nfl/common";
import { openPlayer } from "./nfl/Leaders";

const COLOR: Record<InjuryLevel, string> = { out: colors.loss, doubt: colors.push, reserve: colors.textMuted };
/** Escudo por id de ESPN, tomado de nuestros equipos (la dirección por id no tiene versión para fondo oscuro). */
function Badge({ league, id, size }: { league: LeagueId; id: string; size: number }) {
  const teams = useTeams(league);
  const t = teams.data?.find((x) => x.external_id === id);
  return t?.logo_url ? <Logo uri={t.logo_url} size={size} /> : <View style={{ width: size, height: size }} />;
}

export function InjuryRow({ i, league }: { i: Injury; league: LeagueId }) {
  return (
    <Pressable onPress={() => i.athleteId && openPlayer(league, i.athleteId)} style={st.row}>
      <Avatar uri={i.headshot} name={i.name} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={st.name} numberOfLines={1}>{i.name} <Text style={st.muted}>{i.pos}</Text></Text>
        <Text style={st.dim} numberOfLines={2}>{i.what || "Sin detallar"}{i.returns ? ` · posible regreso ${fmtDate(i.returns)}` : ""}</Text>
      </View>
      <Text style={[st.badge, { color: COLOR[i.level], borderColor: COLOR[i.level] }]}>{i.status}</Text>
    </Pressable>
  );
}

function TeamCard({ t, league, list, startOpen }: { t: TeamInjuries; league: LeagueId; list: Injury[]; startOpen?: boolean }) {
  const [open, setOpen] = useState(!!startOpen);
  const n = (l: InjuryLevel) => list.filter((i) => i.level === l).length;
  return (
    <View style={st.card}>
      <Pressable onPress={() => setOpen(!open)} style={st.head} accessibilityRole="button">
        <Badge league={league} id={t.teamId} size={30} />
        <Text style={[st.name, { flex: 1, fontSize: 15 }]} numberOfLines={1}>{t.name}</Text>
        {n("out") ? <Text style={[st.count, { color: COLOR.out }]}>{n("out")} fuera</Text> : null}
        {n("doubt") ? <Text style={[st.count, { color: COLOR.doubt }]}>{n("doubt")} en duda</Text> : null}
        {!n("out") && !n("doubt") && n("reserve") ? <Text style={[st.count, { color: COLOR.reserve }]}>{n("reserve")} en reserva</Text> : null}
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={colors.textMuted} />
      </Pressable>
      {open ? list.map((i) => <InjuryRow key={i.id} i={i} league={league} />) : null}
    </View>
  );
}

type Filter = "now" | "all" | "qb";

export function InjuryBoard({ league }: { league: LeagueId }) {
  const q = useInjuries(league);
  const [filter, setFilter] = useState<Filter>("now");
  const teams = (q.data ?? [])
    .map((t) => ({ t, list: filter === "all" ? t.list : filter === "qb" ? t.list.filter((i) => i.pos === "QB" && i.health) : relevant(t) }))
    .filter((x) => x.list.length)
    .sort((a, b) => a.t.name.localeCompare(b.t.name));
  const options: { key: Filter; label: string }[] = [{ key: "now", label: "Fuera y en duda" }, ...(league === "nfl" ? [{ key: "qb" as const, label: "Mariscales" }] : []), { key: "all", label: "Todos" }];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      <Chips options={options} value={filter} onChange={setFilter} />
      <Text style={[st.muted, { paddingHorizontal: 16, paddingTop: 6 }]}>Revísalo antes de guardar tus picks. Reporte de ESPN, se actualiza solo.</Text>
      <QueryState loading={q.isLoading} error={q.error} empty={!teams.length} emptyText="Sin lesionados en este filtro">
        {teams.map((x) => <TeamCard key={`${x.t.teamId}-${filter}`} t={x.t} league={league} list={x.list} startOpen={filter === "qb"} />)}
      </QueryState>
    </ScrollView>
  );
}

/** Lesionados de uno o dos equipos (ids de ESPN). */
export function TeamInjuryList({ league, teamIds, title, limit = 6 }: { league: LeagueId; teamIds: string[]; title: React.ReactNode; limit?: number }) {
  const q = useInjuries(league);
  const [all, setAll] = useState(false);
  const teams = teamIds.flatMap((id) => q.data?.find((t) => t.teamId === id) ?? []).map((t) => ({ t, list: relevant(t) }));
  if (!teams.some((x) => x.list.length)) return null;
  const more = teams.some((x) => x.list.length > limit);
  return (
    <>
      {title}
      {teams.map(({ t, list }) => (
        <View key={t.teamId} style={[st.card, { marginHorizontal: 16 }]}>
          {teamIds.length > 1 ? <View style={st.head}><Badge league={league} id={t.teamId} size={24} /><Text style={[st.name, { flex: 1 }]}>{t.name}</Text><Text style={st.muted}>{list.length ? `${list.length} ${list.length === 1 ? "baja o duda" : "bajas o dudas"}` : "Equipo completo ✅"}</Text></View> : null}
          {(all ? list : list.slice(0, limit)).map((i) => <InjuryRow key={i.id} i={i} league={league} />)}
        </View>
      ))}
      {more ? <Text onPress={() => setAll(!all)} style={st.more}>{all ? "Ver menos" : "Ver todos los lesionados"}</Text> : null}
    </>
  );
}

const st = StyleSheet.create({
  card: { marginHorizontal: 12, marginTop: 10, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  name: { color: colors.text, fontWeight: "800", fontSize: 13 },
  dim: { color: colors.textDim, fontSize: 12 },
  muted: { color: colors.textMuted, fontSize: 11, fontWeight: "600" },
  badge: { fontSize: 11, fontWeight: "900", borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, overflow: "hidden" },
  count: { fontSize: 12, fontWeight: "900" },
  more: { color: colors.primary, fontWeight: "800", fontSize: 12, textAlign: "center", paddingVertical: 12 },
});
