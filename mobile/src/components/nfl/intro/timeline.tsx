// Animación escrita como funciones del tiempo (segundos). Cada pieza se muestrea una vez y se reproduce:
//  · Android/iOS nativo: un solo reloj Animated con interpolaciones en el driver nativo.
//  · Web (iPhone): keyframes del navegador, que corren en el compositor sin pasar por React.
import { type ComponentRef, createContext, type ReactNode, useContext, useEffect, useMemo, useRef } from "react";
import { Animated, Platform, type StyleProp, View, type ViewStyle } from "react-native";

export const TOTAL = 10;

export interface Pose { x?: number; y?: number; r?: number; sx?: number; sy?: number; o?: number }
export type PoseFn = (s: number) => Pose;
type Frame = Required<Pose> & { s: number };

const REST: Required<Pose> = { x: 0, y: 0, r: 0, sx: 1, sy: 1, o: 1 };
const KEYS = ["x", "y", "r", "sx", "sy", "o"] as const;
const TOL: Required<Pose> = { x: 0.4, y: 0.4, r: 0.6, sx: 0.01, sy: 0.01, o: 0.01 };

/** Muestrea la función y quita los cuadros que ya salen por interpolación lineal. */
export function sample(f: PoseFn, step = 0.04): Frame[] {
  const n = Math.round(TOTAL / step);
  const all: Frame[] = Array.from({ length: n + 1 }, (_, i) => ({ ...REST, ...f((i * TOTAL) / n), s: (i * TOTAL) / n }));
  if (all.every((a) => KEYS.every((c) => a[c] === all[0][c]))) return [all[0], all[n]];
  const out = [all[0]];
  let anchor = 0;
  for (let i = 1; i < n; i++) {
    const a = all[anchor];
    const b = all[i + 1];
    let straight = i - anchor < 25; // tope de 1 s por tramo: mantiene barato el cálculo
    for (let j = anchor + 1; j <= i && straight; j++) {
      const k = (all[j].s - a.s) / (b.s - a.s);
      straight = KEYS.every((c) => Math.abs(a[c] + (b[c] - a[c]) * k - all[j][c]) <= TOL[c]);
    }
    if (!straight) {
      out.push(all[i]);
      anchor = i;
    }
  }
  out.push(all[n]);
  return out;
}

const Clock = createContext<Animated.Value | null>(null);
export const ClockProvider = Clock.Provider;

function nativeStyle(clock: Animated.Value, frames: Frame[]) {
  const inputRange = frames.map((f) => f.s);
  const channel = (c: (typeof KEYS)[number]) => {
    const v = frames.map((f) => f[c]);
    return v.every((n) => n === v[0]) ? v[0] : clock.interpolate({ inputRange, outputRange: v, extrapolate: "clamp" });
  };
  const deg = frames.map((f) => `${f.r}deg`);
  return {
    opacity: channel("o"),
    transform: [
      { translateX: channel("x") },
      { translateY: channel("y") },
      { rotate: deg.every((d) => d === deg[0]) ? deg[0] : clock.interpolate({ inputRange, outputRange: deg, extrapolate: "clamp" }) },
      { scaleX: channel("sx") },
      { scaleY: channel("sy") },
    ],
  };
}

const cssFrame = (f: Frame) => ({
  offset: f.s / TOTAL,
  opacity: f.o,
  transform: `translateX(${f.x.toFixed(1)}px) translateY(${f.y.toFixed(1)}px) rotate(${f.r.toFixed(1)}deg) scaleX(${f.sx.toFixed(3)}) scaleY(${f.sy.toFixed(3)})`,
});

/** Vista que sigue una función del tiempo. `f` se lee solo al montar. */
export function Move({ f, style, children }: { f: PoseFn; style?: StyleProp<ViewStyle>; children?: ReactNode }) {
  const clock = useContext(Clock);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const frames = useMemo(() => sample(f), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = ref.current as unknown as HTMLElement | null;
    const anim = node?.animate?.(frames.map(cssFrame), { duration: TOTAL * 1000, fill: "both", easing: "linear" });
    return () => anim?.cancel();
  }, [frames]);

  if (Platform.OS === "web" || !clock) {
    const first = frames[0];
    return <View ref={ref} style={[style, { opacity: first.o, transform: [{ translateX: first.x }, { translateY: first.y }] }]}>{children}</View>;
  }
  return <Animated.View style={[style, nativeStyle(clock, frames)]}>{children}</Animated.View>;
}

// --- utilidades de tiempo ---
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Avance 0→1 entre dos instantes */
export const between = (s: number, a: number, b: number) => clamp01((s - a) / (b - a));
export const smooth = (p: number) => p * p * (3 - 2 * p);
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;
/** Salto: 0 → 1 → 0 en parábola */
export const arc = (s: number, a: number, b: number) => {
  const p = (s - a) / (b - a);
  return p <= 0 || p >= 1 ? 0 : 4 * p * (1 - p);
};
/** Sube y baja suave (con meseta) */
export const bump = (s: number, a: number, b: number, edge = 0.14) => smooth(between(s, a, a + edge)) * (1 - smooth(between(s, b - edge, b)));
