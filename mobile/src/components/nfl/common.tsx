// Piezas compartidas de la sección NFL: segmentos, barras con logos, cabeceras y estados.
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { type ComponentRef, type ReactNode, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Empty, Loading } from "@/components/ui";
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
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, paddingVertical: 4 }}>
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

export function QueryState({ loading, error, empty, emptyText, children }: {
  loading?: boolean;
  error?: unknown;
  empty?: boolean;
  emptyText?: string;
  children: ReactNode;
}) {
  if (loading) return <Loading />;
  if (error) return <Empty icon="cloud-offline-outline" title="No se pudo cargar de ESPN" subtitle="Revisa tu conexión y vuelve a intentar." />;
  if (empty) return <Empty icon="stats-chart-outline" title={emptyText ?? "Sin datos todavía"} />;
  return <>{children}</>;
}

export const nflStyles = StyleSheet.create({
  muted: { color: colors.textMuted, fontSize: 11 },
  dim: { color: colors.textDim, fontSize: 12 },
  bold: { color: colors.text, fontWeight: "800" },
});

const st = StyleSheet.create({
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
