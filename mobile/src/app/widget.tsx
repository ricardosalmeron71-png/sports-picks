import { useMutation, useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import React from "react";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import { Button, Card, SectionTitle } from "@/components/ui";
import { showAlert } from "@/lib/dialog";
import { colors } from "@/lib/theme";
import { androidWidget, iosWidgetCode, syncAndroidWidget, widgetUrl } from "@/lib/widget";

/** Cómo poner los juegos que sigo en la pantalla de inicio. */
export default function WidgetScreen() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 60 }}>
      <Text style={{ color: colors.textDim, padding: 16, paddingBottom: 0, lineHeight: 20 }}>
        Los marcadores y los próximos juegos de tus favoritos, en la pantalla de inicio y sin abrir la app.
      </Text>
      {Platform.OS === "web" ? <IPhone /> : <Android />}
    </ScrollView>
  );
}

function Steps({ items }: { items: string[] }) {
  return (
    <View style={{ gap: 12 }}>
      {items.map((t, i) => (
        <View key={t} style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primaryDim, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 12 }}>{i + 1}</Text>
          </View>
          <Text style={{ color: colors.text, flex: 1, lineHeight: 20 }}>{t}</Text>
        </View>
      ))}
    </View>
  );
}

function Android() {
  const add = useMutation({
    mutationFn: async () => {
      await syncAndroidWidget();
      if (!androidWidget?.pinWidget()) showAlert("Agrégalo a mano", "Mantén presionado un espacio vacío de la pantalla de inicio, toca Widgets, busca Sports Picks y arrastra «Mis juegos».");
    },
    onError: (e) => showAlert("No se pudo", e.message),
  });
  if (!androidWidget) {
    return (
      <Card style={{ margin: 16 }}>
        <Text style={{ color: colors.text, lineHeight: 20 }}>Para usar el widget necesitas instalar el APK más nuevo de Sports Picks encima de esta app.</Text>
      </Card>
    );
  }
  return (
    <>
      <SectionTitle title="Agregar en Android" icon="logo-android" />
      <Card style={{ marginHorizontal: 16, gap: 14 }}>
        <Button title="Agregar a la pantalla de inicio" icon="add-circle" onPress={() => add.mutate()} loading={add.isPending} />
        <Steps items={[
          "Toca el botón y acepta «Agregar».",
          "Si no aparece nada: mantén presionado un espacio vacío de la pantalla de inicio, toca Widgets, busca Sports Picks y arrastra «Mis juegos».",
          "Mantén presionado el widget para hacerlo más alto y ver más juegos, o más angosto para ver solo uno en grande.",
        ]} />
      </Card>
      <Text style={{ color: colors.textMuted, fontSize: 12, padding: 16, lineHeight: 18 }}>
        Se actualiza solo. Si quieres el dato de este momento, toca ↻ en el widget. Toca un juego para abrirlo en la app.
      </Text>
    </>
  );
}

function IPhone() {
  // Se prepara antes de tocar el botón: iPhone solo deja copiar justo al momento del toque
  const code = useQuery({ queryKey: ["widget-code"], queryFn: async () => iosWidgetCode(await widgetUrl()), staleTime: Infinity });
  const copy = async () => {
    if (!code.data) return;
    try {
      await Clipboard.setStringAsync(code.data);
      showAlert("Código copiado ✅", "Ahora ábrelo en Scriptable y pégalo.");
    } catch {
      showAlert("No se pudo copiar", "Mantén presionado el código de abajo, elige Seleccionar todo y Copiar.");
    }
  };
  return (
    <>
      <SectionTitle title="Agregar en iPhone" icon="logo-apple" />
      <Card style={{ marginHorizontal: 16, gap: 14 }}>
        <Steps items={["Instala Scriptable, una app gratis de la App Store.", "Copia tu código con este botón."]} />
        <Button title="Instalar Scriptable" variant="ghost" icon="download" onPress={() => Linking.openURL("https://apps.apple.com/app/id1405459188")} />
        {code.isError ? <Text style={{ color: colors.loss }}>{code.error.message}</Text> : null}
        {code.isError
          ? <Button title="Intentar de nuevo" icon="refresh" onPress={() => code.refetch()} loading={code.isFetching} />
          : <Button title="Copiar mi código" icon="copy" onPress={copy} loading={code.isPending} />}
      </Card>
      <SectionTitle title="En Scriptable" icon="code-slash" />
      <Card style={{ marginHorizontal: 16 }}>
        <Steps items={[
          "Abre Scriptable, toca + arriba a la derecha y pega el código.",
          "Toca ▶ abajo: deben salir tus juegos. Toca el título de arriba, ponle «Sports Picks» y luego Done.",
          "En la pantalla de inicio mantén presionado un espacio vacío, toca Editar → Agregar widget y busca Scriptable. El tamaño mediano muestra 3 juegos.",
          "Mantén presionado el widget nuevo, toca Editar widget y en Script elige «Sports Picks».",
          "Para la pantalla de bloqueo: mantenla presionada, toca Personalizar, agrega el widget de Scriptable y elige el mismo Script.",
        ]} />
      </Card>
      <Text style={{ color: colors.textMuted, fontSize: 12, padding: 16, lineHeight: 18 }}>
        iPhone decide cada cuánto se actualiza, así que el marcador puede ir varios minutos atrasado. Toca el widget para verlo al momento.
        No compartas tu código: muestra los juegos de tus favoritos, pero no da acceso a tu cuenta.
      </Text>
      {code.data ? (
        <Card style={{ marginHorizontal: 16 }}>
          <Text selectable style={{ color: colors.textDim, fontSize: 11, fontFamily: "monospace" }}>{code.data}</Text>
        </Card>
      ) : null}
      <Text style={{ color: colors.textMuted, fontSize: 12, padding: 16 }}>¿Tienes Android? Abre esta misma pantalla desde la app instalada con el APK.</Text>
    </>
  );
}
