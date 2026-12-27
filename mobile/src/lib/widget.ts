// Widgets de la pantalla de inicio: el de Android vive en modules/live-score y el de iPhone usa Scriptable (public/widget-ios.js).
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
import { WEB_URL } from "./config";
import { supabase } from "./supabase";

interface WidgetNative {
  setWidgetUrl(url: string): void;
  widgetCount(): number;
  pinWidget(): boolean;
}

const native = Platform.OS === "android" ? requireOptionalNativeModule<Partial<WidgetNative>>("LiveScore") : null;
/** null en la web, en iPhone y en un APK anterior al widget. */
export const androidWidget = native?.setWidgetUrl ? (native as WidgetNative) : null;

/** Dirección personal de los datos del widget. */
export async function widgetUrl(): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ url?: string }>("widget", { method: "POST" });
  if (error || !data?.url) throw new Error("No se pudo preparar el widget. Revisa tu conexión e inténtalo de nuevo.");
  return data.url;
}

/** Le pasa al widget de Android de quién son los juegos y lo actualiza. */
export async function syncAndroidWidget() {
  if (androidWidget) androidWidget.setWidgetUrl(await widgetUrl());
}

/** Lo que se pega en Scriptable: baja el widget y, si no hay internet, usa la última copia. */
export const iosWidgetCode = (url: string) => `// Sports Picks · widget para iPhone
const DATOS = "${url}";
const fm = FileManager.local();
const copia = fm.joinPath(fm.libraryDirectory(), "sports-picks-widget.js");
try {
  const r = new Request("${WEB_URL}/widget-ios.js");
  r.timeoutInterval = 8;
  const nuevo = await r.loadString();
  if (r.response.statusCode === 200 && nuevo.includes("Script.setWidget")) fm.writeString(copia, nuevo);
} catch (e) {}
await eval(fm.readString(copia))(DATOS);
`;
