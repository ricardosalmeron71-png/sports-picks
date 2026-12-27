// Marcador del partido en la barra de arriba del teléfono (Android). Con tus equipos sale solo; aquí se pone o se quita en cada juego.
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "@/lib/auth";
import { showAlert } from "@/lib/dialog";
import { liveScore, useLiveFollow } from "@/lib/liveScore";
import { colors } from "@/lib/theme";
import type { Competition, SportEvent } from "@/lib/types";

export function LiveFollow({ event, comp }: { event: SportEvent; comp: Competition }) {
  const { userId } = useAuth();
  const { following, auto, loading, toggle } = useLiveFollow(event, comp, userId);
  const live = comp.status === "live";
  const support = liveScore?.support();
  const busy = loading || toggle.isPending;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, gap: 6 }}>
      <Pressable
        disabled={busy}
        onPress={() => toggle.mutate(!following, { onError: (e) => showAlert("No se pudo", e.message) })}
        accessibilityRole="switch"
        accessibilityState={{ checked: following, busy }}
        style={[st.box, following && st.on]}
      >
        <Ionicons name={following ? "radio" : "radio-outline"} size={22} color={following ? colors.live : colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={st.title}>{following ? "Marcador en vivo activado" : "Seguir en vivo"}</Text>
          <Text style={st.sub}>
            {following
              ? live ? "El marcador está en la barra de arriba. Toca para quitarlo." : `El marcador saldrá solo arriba cuando empiece${auto ? ", porque sigues a uno de estos equipos" : ""}. Toca para quitarlo.`
              : "Pon el marcador en la barra de arriba del teléfono, sin abrir la app."}
          </Text>
        </View>
        {busy ? <ActivityIndicator color={colors.primary} /> : null}
      </Pressable>
      {following && support?.chip && !support.allowed ? (
        <Pressable onPress={() => liveScore?.openSettings()} hitSlop={8}>
          <Text style={st.hint}>Para verlo como pastilla, permite las notificaciones en vivo de Sports Picks. Toca para abrir los ajustes.</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.primary },
  on: { borderColor: colors.live },
  title: { color: colors.text, fontWeight: "900", fontSize: 15 },
  sub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  hint: { color: colors.primary, fontSize: 12, paddingHorizontal: 4 },
});
