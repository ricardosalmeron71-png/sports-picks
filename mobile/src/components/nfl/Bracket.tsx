// Cuadro de playoffs: columnas Comodines → Divisional → Conferencia → Super Bowl.
import { StyleSheet, Text, View } from "react-native";
import { WideScroll } from "@/components/SwipeTabs";
import { confOf, logoFor, type NflGame, ROUND_ES, type StandRow } from "@/lib/nfl";
import { colors } from "@/lib/theme";
import { Logo, nflStyles } from "./common";

export interface BracketSide {
  abbr?: string;
  logo?: string;
  seed?: number;
  score?: number;
  winner?: boolean;
  placeholder?: string;
}
export interface BracketGame { key: string; conf?: string; a: BracketSide; b: BracketSide }

export function fromGames(games: NflGame[]): BracketGame[][] {
  return [1, 2, 3, 4].map((r) =>
    games.filter((g) => g.week === r)
      .sort((x, y) => confOf(x.home.team.abbr).localeCompare(confOf(y.home.team.abbr)))
      .map((g) => ({
        key: g.id,
        conf: r < 4 ? confOf(g.home.team.abbr) : undefined,
        a: { abbr: g.away.team.abbr, logo: g.away.team.logo || logoFor(g.away.team.abbr), score: g.state === "pre" ? undefined : g.away.score, winner: g.away.winner },
        b: { abbr: g.home.team.abbr, logo: g.home.team.logo || logoFor(g.home.team.abbr), score: g.state === "pre" ? undefined : g.home.score, winner: g.home.winner },
      })),
  );
}

/** Cuadro proyectado con las semillas actuales. */
export function projected(afc: StandRow[], nfc: StandRow[]): BracketGame[][] {
  const side = (r?: StandRow): BracketSide => (r ? { abbr: r.team.abbr, logo: r.team.logo, seed: r.seed } : { placeholder: "Por definir" });
  const wc: BracketGame[] = [];
  const dv: BracketGame[] = [];
  const cf: BracketGame[] = [];
  for (const [conf, s] of [["AFC", afc], ["NFC", nfc]] as const) {
    for (const [hi, lo] of [[1, 6], [2, 5], [3, 4]]) wc.push({ key: `${conf}-wc-${hi}`, conf, a: side(s[lo]), b: side(s[hi]) });
    dv.push({ key: `${conf}-dv-1`, conf, a: { placeholder: "Peor semilla viva" }, b: side(s[0]) });
    dv.push({ key: `${conf}-dv-2`, conf, a: { placeholder: "Ganador comodín" }, b: { placeholder: "Ganador comodín" } });
    cf.push({ key: `${conf}-cf`, conf, a: { placeholder: "Ganador divisional" }, b: { placeholder: "Ganador divisional" } });
  }
  return [wc, dv, cf, [{ key: "sb", a: { placeholder: "Campeón AFC" }, b: { placeholder: "Campeón NFC" } }]];
}

function Side({ s }: { s: BracketSide }) {
  return (
    <View style={[st.side, s.winner && st.won]}>
      {s.seed ? <Text style={st.seed}>{s.seed}</Text> : null}
      {s.logo ? <Logo uri={s.logo} size={22} /> : <View style={st.empty} />}
      <Text style={[st.abbr, s.placeholder && { color: colors.textMuted, fontSize: 9, fontWeight: "600" }]} numberOfLines={2}>{s.abbr ?? s.placeholder}</Text>
      {s.score !== undefined ? <Text style={[st.score, !s.winner && { color: colors.textMuted }]}>{s.score}</Text> : null}
    </View>
  );
}

export function Bracket({ rounds, titles = ROUND_ES }: { rounds: BracketGame[][]; titles?: string[] }) {
  return (
    <WideScroll showsHorizontalScrollIndicator contentContainerStyle={{ paddingHorizontal: 12, gap: 10, paddingBottom: 10 }}>
      {rounds.map((games, i) => (
        <View key={i} style={{ width: 132, justifyContent: "space-around", gap: 8 }}>
          <Text style={[st.round, i === 3 && { color: colors.gold }]}>{titles[i + 1].toUpperCase()}</Text>
          <View style={{ flex: 1, justifyContent: "space-around", gap: 8 }}>
            {games.map((g) => (
              <View key={g.key} style={[st.game, i === 3 && { borderColor: colors.gold }]}>
                {g.conf ? <Text style={[nflStyles.muted, { fontSize: 9, fontWeight: "900", color: ["AFC", "Este", "Americana"].includes(g.conf) ? "#F87171" : "#60A5FA" }]}>{g.conf.toUpperCase()}</Text> : null}
                <Side s={g.a} />
                <Side s={g.b} />
              </View>
            ))}
            {!games.length ? <Text style={[nflStyles.muted, { textAlign: "center" }]}>Por definir</Text> : null}
          </View>
        </View>
      ))}
    </WideScroll>
  );
}

const st = StyleSheet.create({
  round: { color: colors.textDim, fontSize: 10, fontWeight: "900", textAlign: "center", letterSpacing: 0.5 },
  game: { backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.border, padding: 5, gap: 3 },
  side: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 4, paddingVertical: 3, borderRadius: 6 },
  won: { backgroundColor: "rgba(34,197,94,0.16)" },
  seed: { width: 10, color: colors.textMuted, fontSize: 10, fontWeight: "900" },
  empty: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.cardAlt },
  abbr: { flex: 1, color: colors.text, fontSize: 12, fontWeight: "900" },
  score: { color: colors.text, fontWeight: "900", fontSize: 13, fontVariant: ["tabular-nums"] },
});
