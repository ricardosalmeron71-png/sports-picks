// Piezas compartidas de la sección NFL: segmentos, barras con logos, cabeceras y estados.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import { type LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { holdSwipe } from "@/components/SwipeTabs";
import { Empty, Loading } from "@/components/ui";
import type { TeamStats } from "@/lib/nfl";
import { colors, darkLogo } from "@/lib/theme";

export function Logo({ uri, size = 28 }: { uri: string; size?: number }) {
  return <Image source={{ uri: darkLogo(uri) }} style={{ width: size, height: size }} contentFit="contain" transition={150} cachePolicy="memory-disk" />;
}

export function Chips<T extends string | number>({ options, value, onChange }: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (k: T) => void;
}) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  return (
    <ScrollView ref={ref} horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, paddingVertical: 4 }}>
      {options.map((o) => (
        <Pressable
          key={o.key}
          onPress={() => onChange(o.key)}
          // La primera vez, muestra la opción elegida (p. ej. la semana actual)
          onLayout={value === o.key ? (e) => {
            if (placed.current) return;
            placed.current = true;
            ref.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 120), animated: false });
          } : undefined}
          style={[st.chip, value === o.key && st.chipOn]}
        >
          <Text style={[st.chipText, value === o.key && { color: colors.bg }]}>{o.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function Panel({ title, subtitle, icon, children }: {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  children: ReactNode;
}) {
  return (
    <View style={st.panel}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 2 }}>
        {icon ? <Ionicons name={icon} size={16} color={colors.primary} /> : null}
        <Text style={st.panelTitle}>{title}</Text>
      </View>
      {subtitle ? <Text style={st.panelSub}>{subtitle}</Text> : null}
      <View style={{ marginTop: 10 }}>{children}</View>
    </View>
  );
}

export interface RankItem {
  key: string;
  logo: string;
  label: string;
  value: number;
  display: string;
  color?: string;
  onPress?: () => void;
}

/** Barras horizontales con logo, ordenadas como llegan. `max` fija la escala (p. ej. 100 en porcentajes). */
export function RankBars({ items, color = colors.primary, max: fixed }: { items: RankItem[]; color?: string; max?: number }) {
  const max = fixed ?? Math.max(1e-9, ...items.map((i) => Math.abs(i.value)));
  return (
    <View style={{ gap: 7 }}>
      {items.map((it, idx) => (
        <Pressable key={it.key} onPress={it.onPress} style={st.barRow}>
          <Text style={st.barRank}>{idx + 1}</Text>
          <Logo uri={it.logo} size={22} />
          <Text style={st.barLabel} numberOfLines={1}>{it.label}</Text>
          <View style={st.barTrack}>
            <View style={{ width: `${Math.max(2, (Math.abs(it.value) / max) * 100)}%`, height: "100%", borderRadius: 4, backgroundColor: it.color ?? color }} />
          </View>
          <Text style={st.barValue}>{it.display}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Barras a izquierda/derecha desde cero (diferencial de puntos). */
export function DivergingBars({ items }: { items: RankItem[] }) {
  const max = Math.max(1, ...items.map((i) => Math.abs(i.value)));
  return (
    <View style={{ gap: 5 }}>
      {items.map((it) => {
        const pos = it.value >= 0;
        const w = `${(Math.abs(it.value) / max) * 100}%` as const;
        return (
          <Pressable key={it.key} onPress={it.onPress} style={st.barRow}>
            <Logo uri={it.logo} size={20} />
            <Text style={st.barLabel}>{it.label}</Text>
            <View style={{ flex: 1, flexDirection: "row", height: 12 }}>
              <View style={{ flex: 1, alignItems: "flex-end" }}>{!pos ? <View style={{ width: w, height: "100%", backgroundColor: colors.loss, borderTopLeftRadius: 4, borderBottomLeftRadius: 4 }} /> : null}</View>
              <View style={{ width: 1, backgroundColor: colors.border }} />
              <View style={{ flex: 1 }}>{pos ? <View style={{ width: w, height: "100%", backgroundColor: colors.win, borderTopRightRadius: 4, borderBottomRightRadius: 4 }} /> : null}</View>
            </View>
            <Text style={[st.barValue, { color: pos ? colors.win : colors.loss }]}>{it.display}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface TabDef<T extends string> { key: T; label: string; icon: keyof typeof Ionicons.glyphMap }

/** Barra de pestañas de una sección (NFL, NBA, MLB, F1). */
export function TabBar<T extends string>({ tabs, value, onChange }: { tabs: TabDef<T>[]; value: T; onChange: (t: T) => void }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const at = useRef<Record<string, number>>({});
  const show = (key: T, animated: boolean) => {
    if (at.current[key] !== undefined) ref.current?.scrollTo({ x: Math.max(0, at.current[key] - 120), animated });
  };
  useEffect(() => show(value, true), [value]); // al deslizar, la barra acompaña
  return (
    <ScrollView ref={ref} horizontal onTouchStart={holdSwipe} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10, gap: 8 }}>
      {tabs.map((t) => (
        <Pressable
          key={t.key}
          onPress={() => onChange(t.key)}
          onLayout={(e) => {
            const first = at.current[t.key] === undefined;
            at.current[t.key] = e.nativeEvent.layout.x;
            if (first && value === t.key) show(t.key, false);
          }}
          style={[st.tab, value === t.key && st.chipOn]}
        >
          <Ionicons name={t.icon} size={16} color={value === t.key ? colors.bg : colors.primary} />
          <Text style={[st.tabText, value === t.key && { color: colors.bg }]}>{t.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export interface Metric {
  key: string;
  label: string;
  get: (t: TeamStats) => number;
  asc?: boolean; // menor es mejor
  fmt?: (n: number) => string;
}

/** Ranking de equipos con selector de estadística. */
export function Ranking({ title, icon, metrics, teams, color, onTeam }: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  metrics: Metric[];
  teams: TeamStats[];
  color: string;
  onTeam: (espnId: string) => void;
}) {
  const [key, setKey] = useState(metrics[0].key);
  const [all, setAll] = useState(false);
  const m = metrics.find((x) => x.key === key)!;
  const sorted = [...teams].filter((t) => Number.isFinite(m.get(t))).sort((a, b) => (m.asc ? m.get(a) - m.get(b) : m.get(b) - m.get(a)));
  const show = m.fmt ?? ((n: number) => Math.round(n).toLocaleString("en-US"));
  return (
    <Panel title={title} subtitle={m.asc ? "Menos es mejor" : undefined} icon={icon}>
      <View style={{ marginHorizontal: -14, marginBottom: 8 }}>
        <Chips options={metrics.map((x) => ({ key: x.key, label: x.label }))} value={key} onChange={setKey} />
      </View>
      <RankBars color={color} items={(all ? sorted : sorted.slice(0, 10)).map((t) => ({
        key: t.team.id, logo: t.team.logo, label: t.team.abbr, value: m.get(t), display: show(m.get(t)), onPress: () => onTeam(t.team.id),
      }))} />
      <Text onPress={() => setAll(!all)} style={{ color: colors.primary, fontWeight: "800", fontSize: 12, textAlign: "center", marginTop: 10 }}>
        {all ? "Ver solo top 10" : `Ver los ${sorted.length} equipos`}
      </Text>
    </Panel>
  );
}

/** Dispersión con logos: derecha = más `x`; arriba = menos `y`. Líneas = promedio. */
export function LogoScatter({ title, subtitle, points }: { title: string; subtitle: string; points: { id: string; logo: string; x: number; y: number }[] }) {
  const [w, setW] = useState(320);
  const h = Math.min(w, 380);
  const pts = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const size = 24;
  const px = (x: number) => ((x - x0) / Math.max(1e-9, x1 - x0)) * (w - size);
  const py = (y: number) => ((y - y0) / Math.max(1e-9, y1 - y0)) * (h - size);
  return (
    <Panel title={title} subtitle={subtitle} icon="git-compare">
      <View onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)} style={{ height: h }}>
        <View style={{ position: "absolute", left: px(avg(xs)) + size / 2, top: 0, bottom: 0, width: 1, backgroundColor: colors.border }} />
        <View style={{ position: "absolute", top: py(avg(ys)) + size / 2, left: 0, right: 0, height: 1, backgroundColor: colors.border }} />
        <Text style={[nflStyles.muted, { position: "absolute", right: 0, top: 0, color: colors.win, fontWeight: "900" }]}>ÉLITE</Text>
        <Text style={[nflStyles.muted, { position: "absolute", left: 0, bottom: 0, color: colors.loss, fontWeight: "900" }]}>EN PROBLEMAS</Text>
        {pts.map((p) => (
          <View key={p.id} style={{ position: "absolute", left: px(p.x), top: py(p.y) }}><Logo uri={p.logo} size={size} /></View>
        ))}
      </View>
    </Panel>
  );
}

export function QueryState({ loading, error, empty, emptyText, children }: {
  loading?: boolean;
  error?: unknown;
  empty?: boolean;
  emptyText?: string;
  children: ReactNode;
}) {
  if (loading) return <Loading />;
  if (error) return <Empty icon="cloud-offline-outline" title="No se pudieron cargar los datos" subtitle="Revisa tu conexión y vuelve a intentar." />;
  if (empty) return <Empty icon="stats-chart-outline" title={emptyText ?? "Sin datos todavía"} />;
  return <>{children}</>;
}

export const nflStyles = StyleSheet.create({
  muted: { color: colors.textMuted, fontSize: 11 },
  dim: { color: colors.textDim, fontSize: 12 },
  bold: { color: colors.text, fontWeight: "800" },
});

const st = StyleSheet.create({
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  tabText: { color: colors.text, fontWeight: "900", fontSize: 13 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textDim, fontWeight: "800", fontSize: 12 },
  panel: { marginHorizontal: 12, marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  panelTitle: { color: colors.text, fontWeight: "900", fontSize: 15 },
  panelSub: { color: colors.textMuted, fontSize: 11 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  barRank: { width: 16, color: colors.textMuted, fontSize: 11, fontWeight: "800" },
  barLabel: { width: 34, color: colors.text, fontSize: 11, fontWeight: "800" },
  barTrack: { flex: 1, height: 12, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: "hidden" },
  barValue: { minWidth: 42, textAlign: "right", color: colors.text, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
