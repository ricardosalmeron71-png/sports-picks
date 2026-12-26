import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "@/lib/theme";
import { openHighlights } from "@/lib/youtube";

/** Versión de solo icono para filas de historiales. */
export function HighlightsIcon({ query }: { query: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Ver highlights en YouTube"
      hitSlop={8}
      onPress={(e) => {
        e.stopPropagation();
        openHighlights(query);
      }}
    >
      <Ionicons name="logo-youtube" size={20} color="#FF4444" />
    </Pressable>
  );
}

export function HighlightsButton({ query, label = "Ver highlights", compact }: { query: string; label?: string; compact?: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={(e) => {
        e.stopPropagation(); // que no abra también la tarjeta que lo contiene
        openHighlights(query);
      }}
      style={({ pressed }) => [st.btn, compact && st.compact, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name="logo-youtube" size={compact ? 14 : 18} color="#FF4444" />
      <Text style={[st.text, compact && { fontSize: 11 }]}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  btn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: "rgba(255,0,0,0.12)", borderWidth: 1, borderColor: "rgba(255,68,68,0.45)" },
  compact: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, gap: 5, alignSelf: "flex-start" },
  text: { color: colors.text, fontWeight: "800", fontSize: 13 },
});
