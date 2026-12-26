// Animación de entrada: los deportes giran hacia el centro, salta la copa y aparece el nombre.
// Usa solo Animated de React Native, así llega por actualización sin compilar otro APK.
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, leagueColor } from "@/lib/theme";

const native = Platform.OS !== "web";
const SPORTS = [
  { icon: "🏈", color: leagueColor.nfl },
  { icon: "🏀", color: leagueColor.nba },
  { icon: "🥊", color: leagueColor.ufc },
  { icon: "🏎️", color: leagueColor.f1 },
  { icon: "⚾", color: leagueColor.mlb },
];
const TITLE = "SPORTS PICKS".split("");
const FAR = 330;
const ORBIT = 118;

const to = (v: Animated.Value, toValue: number, duration: number, easing = Easing.out(Easing.cubic)) =>
  Animated.timing(v, { toValue, duration, easing, useNativeDriver: native });

export function Intro() {
  const [visible, setVisible] = useState(true);
  const fly = useRef(new Animated.Value(0)).current; // 0 lejos → 1 en órbita
  const spin = useRef(new Animated.Value(0)).current;
  const cup = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const letters = useRef(TITLE.map(() => new Animated.Value(0))).current;
  const tag = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(0)).current;
  const leaving = useRef(false);

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    to(out, 1, 320, Easing.in(Easing.cubic)).start(() => setVisible(false));
  }, [out]);

  useEffect(() => {
    let alive = true;
    // Pase lo que pase, la app nunca se queda tapada por la animación
    const safety = setTimeout(() => setVisible(false), 4500);
    const run = (reduce: boolean) => {
      if (!alive) return;
      if (reduce) {
        // "Reducir movimiento" activado en el teléfono: solo un desvanecido
        [cup, tag, ...letters].forEach((v) => v.setValue(1));
        setTimeout(leave, 700);
        return;
      }
      to(spin, 1, 2300, Easing.out(Easing.quad)).start();
      Animated.sequence([
        to(fly, 1, 700),
        Animated.parallel([
          Animated.spring(cup, { toValue: 1, friction: 4.5, tension: 90, useNativeDriver: native }),
          to(ring, 1, 750),
          Animated.stagger(35, letters.map((l) => to(l, 1, 300, Easing.out(Easing.back(1.8))))),
          Animated.sequence([Animated.delay(450), to(tag, 1, 350)]),
        ]),
      ]).start();
      setTimeout(() => alive && leave(), 2300);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(run, () => run(false));
    return () => {
      alive = false;
      clearTimeout(safety);
    };
  }, [cup, fly, leave, letters, ring, spin, tag]);

  if (!visible) return null;
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["-150deg", "40deg"] });
  const unrotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["150deg", "-40deg"] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 1000, opacity: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
      <Pressable style={st.fill} onPress={leave} accessibilityLabel="Saltar animación">
        <Animated.View style={[st.stage, { transform: [{ scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }]}>
          {[1, 1.5].map((k) => (
            <Animated.View key={k} style={[st.ring, {
              opacity: ring.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.8 / k, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.4, 2 * k] }) }],
            }]} />
          ))}
          <Animated.View style={[st.center, { transform: [{ rotate }] }]}>
            {SPORTS.map((s, i) => {
              const a = (i / SPORTS.length) * 2 * Math.PI - Math.PI / 2;
              const move = (unit: number) => fly.interpolate({ inputRange: [0, 1], outputRange: [unit * FAR, unit * ORBIT] });
              return (
                <Animated.View key={s.icon} style={[st.ball, {
                  borderColor: s.color,
                  opacity: fly.interpolate({ inputRange: [0, 0.35], outputRange: [0, 1], extrapolate: "clamp" }),
                  transform: [{ translateX: move(Math.cos(a)) }, { translateY: move(Math.sin(a)) }, { rotate: unrotate }],
                }]}>
                  <Text style={{ fontSize: 27 }}>{s.icon}</Text>
                </Animated.View>
              );
            })}
          </Animated.View>
          <Animated.View style={{ transform: [{ scale: cup.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) }] }}>
            <Image source={require("../../assets/splash-icon.png")} style={{ width: 112, height: 112 }} resizeMode="contain" />
          </Animated.View>
        </Animated.View>

        <View style={{ flexDirection: "row" }} accessible accessibilityLabel="Sports Picks">
          {TITLE.map((ch, i) => (
            <Animated.Text key={i} style={[st.letter, i > 6 && { color: colors.primary }, {
              opacity: letters[i].interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }),
              transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }],
            }]}>{ch === " " ? "\u00A0" : ch}</Animated.Text>
          ))}
        </View>
        <Animated.Text style={[st.tag, { opacity: tag }]}>En vivo · Picks · Amigos</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  stage: { width: 300, height: 300, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  center: { position: "absolute", width: 58, height: 58 },
  ball: { position: "absolute", width: 58, height: 58, borderRadius: 29, borderWidth: 2, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: 130, height: 130, borderRadius: 65, borderWidth: 3, borderColor: colors.primary },
  letter: { color: colors.text, fontSize: 32, fontWeight: "900", fontStyle: "italic", letterSpacing: 1 },
  tag: { color: colors.textDim, fontSize: 13, fontWeight: "700", marginTop: 8, letterSpacing: 1 },
});
