// Deslizar a los lados para cambiar de pestaña. Solo usa lo que ya trae React Native (sirve igual en Android y en la web).
import { createContext, type ReactNode, useContext, useLayoutEffect, useMemo, useRef } from "react";
import { Animated, type GestureResponderEvent, PanResponder, Platform, ScrollView, type ScrollViewProps, type StyleProp, StyleSheet, useWindowDimensions, View, type ViewStyle } from "react-native";

const EDGE = 30; // las orillas son del gesto "atrás" del teléfono
const native = Platform.OS !== "web";

// El dedo empezó sobre algo que ya se desliza a los lados (fila de botones, carrusel, cuadro de playoffs): eso manda.
// Se guarda por lado: el dedo hacia la izquierda y hacia la derecha.
const held = { left: false, right: false };
const hold = (left: boolean, right: boolean) => { held.left = left; held.right = right; };
/** Va en `onTouchStart` de cada ScrollView horizontal que viva dentro de unas pestañas deslizables. */
export const holdSwipe = () => hold(true, true);

/** Cambia a la pestaña de al lado (1 = siguiente, -1 = anterior); si no hay, lo intentan las de afuera. */
const Step = createContext<(dir: 1 | -1) => void>(() => {});

/** Contenido ancho que llena la pantalla (cuadro de playoffs): al llegar a su orilla, el siguiente deslizamiento cambia de pestaña. */
export function WideScroll(props: ScrollViewProps) {
  const step = useContext(Step);
  const m = useRef({ x: 0, view: 0, content: 0, start: 0 }).current;
  const max = () => Math.max(0, m.content - m.view);
  return (
    <ScrollView
      {...props}
      horizontal
      scrollEventThrottle={16}
      onLayout={(e) => { m.view = e.nativeEvent.layout.width; }}
      onContentSizeChange={(w) => { m.content = w; }}
      onScroll={(e) => { m.x = e.nativeEvent.contentOffset.x; }}
      onTouchStart={() => (native ? hold(true, true) : hold(m.x < max() - 2, m.x > 2))}
      // En Android este ScrollView siempre se queda con el dedo: si no se movió porque ya estaba en la orilla, cambia de pestaña al soltar.
      onScrollBeginDrag={native ? (e) => { m.start = e.nativeEvent.contentOffset.x; } : undefined}
      onScrollEndDrag={native ? (e) => {
        const x = e.nativeEvent.contentOffset.x;
        const v = e.nativeEvent.velocity?.x ?? 0; // negativa = el dedo va a la izquierda
        if (Math.abs(x - m.start) > 2 || Math.abs(v) < 0.15) return;
        if (v < 0 && x >= max() - 2) step(1);
        else if (v > 0 && x <= 2) step(-1);
      } : undefined}
    />
  );
}

const pageX = (e: GestureResponderEvent) => {
  const n = e.nativeEvent as unknown as { pageX?: number; touches?: ArrayLike<{ pageX: number }> };
  return n.touches?.[0]?.pageX ?? n.pageX ?? 100;
};

/**
 * Envuelve el contenido de una pestaña. Si está en una orilla, el gesto pasa a las pestañas de afuera (si las hay).
 * `slide={false}` cuando el navegador ya anima el cambio.
 */
export function SwipeTabs({ index, count, onIndex, slide = true, style, children }: {
  index: number;
  count: number;
  onIndex: (i: number) => void;
  slide?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const now = useRef({ index, count, onIndex, slide, width });
  now.current = { index, count, onIndex, slide, width };
  const edge = useRef(false);
  const busy = useRef(false);
  const base = useRef(0); // lo recorrido antes de tomar el gesto
  const from = useRef(0); // lado por el que entra la pestaña nueva

  useLayoutEffect(() => {
    busy.current = false;
    if (!from.current) return;
    x.setValue(from.current * now.current.width * 0.3);
    from.current = 0;
    Animated.timing(x, { toValue: 0, duration: 170, useNativeDriver: native }).start();
  }, [index, x]);

  const outer = useContext(Step);
  const outerRef = useRef(outer);
  outerRef.current = outer;

  const { pan, step } = useMemo(() => {
    const back = () => Animated.spring(x, { toValue: 0, bounciness: 0, speed: 24, useNativeDriver: native }).start();
    const end = (dx: number, go: boolean) => {
      const { index: i, count: n, onIndex: change, slide: anim, width: w } = now.current;
      const next = i + (dx < 0 ? 1 : -1);
      if (!go || next < 0 || next >= n) return back();
      if (!anim) {
        change(next);
        x.setValue(0);
        return;
      }
      busy.current = true;
      const dir = dx < 0 ? 1 : -1;
      Animated.timing(x, { toValue: -dir * w * 0.6, duration: 110, useNativeDriver: native }).start(() => {
        from.current = dir;
        change(next);
      });
    };
    const step = (dir: 1 | -1) => {
      const next = now.current.index + dir;
      if (busy.current) return;
      if (next < 0 || next >= now.current.count) outerRef.current(dir);
      else end(-dir, true);
    };
    const pan = PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => {
        if ((g.dx < 0 ? held.left : held.right) || edge.current || busy.current || g.numberActiveTouches > 1) return false;
        if (Math.abs(g.dx) < 12 || Math.abs(g.dx) < Math.abs(g.dy) * 1.8) return false;
        const next = now.current.index + (g.dx < 0 ? 1 : -1);
        if (next < 0 || next >= now.current.count) return false;
        base.current = g.dx;
        return true;
      },
      onPanResponderTerminationRequest: () => false, // con pestañas dentro de pestañas, la de adentro no suelta el gesto
      onPanResponderMove: (_, g) => {
        const dx = g.dx + base.current;
        // no deja asomar el lado donde no hay pestaña
        x.setValue(Math.sign(dx) === Math.sign(base.current) ? dx * 0.8 : 0);
      },
      onPanResponderRelease: (_, g) => {
        const dx = g.dx + base.current;
        const same = Math.sign(dx) === Math.sign(base.current);
        end(dx, same && (Math.abs(dx) > Math.min(90, now.current.width * 0.22) || (Math.abs(dx) > 28 && g.vx * dx > 0 && Math.abs(g.vx) > 0.3)));
      },
      // En Android la lista vertical se queda con el gesto en cuanto el dedo sube o baja un poco: si ya iba claro de lado, cuenta.
      onPanResponderTerminate: (_, g) => {
        const dx = g.dx + base.current;
        end(dx, Math.sign(dx) === Math.sign(base.current) && Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(g.dy) * 2);
      },
    });
    return { pan, step };
  }, [x]);

  return (
    <View
      style={[st.fill, style]}
      onTouchStartCapture={(e: GestureResponderEvent) => {
        hold(false, false);
        const at = pageX(e);
        edge.current = at < EDGE || at > now.current.width - EDGE;
      }}
      {...pan.panHandlers}
    >
      <Animated.View style={[st.fill, { transform: [{ translateX: x }] }]}>
        <Step.Provider value={step}>{children}</Step.Provider>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({ fill: { flex: 1, minHeight: 0, overflow: "hidden" } });
