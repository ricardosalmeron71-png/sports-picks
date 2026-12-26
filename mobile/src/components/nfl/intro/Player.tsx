// Monito jugador: casco grande, cuerpo chico y extremidades con dos articulaciones.
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import { Move, type PoseFn } from "./timeline";

export const PW = 110;
export const PH = 140;

export interface Limbs { thighA: PoseFn; kneeA: PoseFn; thighB: PoseFn; kneeB: PoseFn; armA: PoseFn; elbowA: PoseFn; armB: PoseFn; elbowB: PoseFn }
export interface Kit { jersey: string; trim: string; pants: string; helmet: string; number: string; skin: string }

/** Segmento que gira alrededor de su extremo superior (x, y). */
function Bone({ f, x, y, len, width, color, children }: { f: PoseFn; x: number; y: number; len: number; width: number; color: string; children?: React.ReactNode }) {
  const box = 60;
  return (
    <Move f={f} style={{ position: "absolute", left: x - box / 2, top: y - len, width: box, height: len * 2 }}>
      <View style={{ position: "absolute", left: (box - width) / 2, top: len - width / 2, width, height: len + width, borderRadius: width / 2, backgroundColor: color, borderWidth: 1.5, borderColor: "rgba(0,0,0,0.35)" }} />
      <View style={{ position: "absolute", left: 0, top: len * 2, width: box, height: 0 }}>{children}</View>
    </Move>
  );
}

function Leg({ thigh, knee, kit, dim }: { thigh: PoseFn; knee: PoseFn; kit: Kit; dim?: boolean }) {
  return (
    <Bone f={thigh} x={52} y={88} len={21} width={15} color={dim ? shade(kit.pants) : kit.pants}>
      <Bone f={knee} x={30} y={0} len={21} width={12} color={dim ? shade(kit.trim) : kit.trim}>
        <View style={{ position: "absolute", left: 22, top: -1, width: 23, height: 10, borderTopLeftRadius: 5, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: "#111827", borderWidth: 1, borderColor: "#475569" }} />
      </Bone>
    </Bone>
  );
}

function Arm({ arm, elbow, kit, dim, children }: { arm: PoseFn; elbow: PoseFn; kit: Kit; dim?: boolean; children?: React.ReactNode }) {
  return (
    <Bone f={arm} x={dim ? 60 : 47} y={56} len={15} width={14} color={dim ? shade(kit.jersey) : kit.jersey}>
      <Bone f={elbow} x={30} y={0} len={15} width={10} color={kit.skin}>
        <View style={{ position: "absolute", left: 23, top: -4, width: 14, height: 14, borderRadius: 7, backgroundColor: "#F8FAFC", borderWidth: 1, borderColor: "rgba(0,0,0,0.35)" }} />
        {children}
      </Bone>
    </Bone>
  );
}

export function Ball({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 0.66} viewBox="0 0 30 20">
      <Path d="M1 10 C6 0 24 0 29 10 C24 20 6 20 1 10Z" fill="#9A4A1C" stroke="#4A1F08" strokeWidth={1.4} />
      <Path d="M6 5.5 Q8.5 10 6 14.5 M24 5.5 Q21.5 10 24 14.5" stroke="#FFF" strokeWidth={1.8} fill="none" />
      <Path d="M10.5 10 H19.5 M12.5 8 V12 M15 8 V12 M17.5 8 V12" stroke="#FFF" strokeWidth={1.4} />
    </Svg>
  );
}

function Head({ kit, angry }: { kit: Kit; angry?: boolean }) {
  return (
    <Svg width={66} height={60} viewBox="0 0 66 60" style={{ position: "absolute", left: 24, top: 0 }}>
      <Ellipse cx={42} cy={35} rx={17} ry={17} fill={kit.skin} stroke="#1F2937" strokeWidth={1.4} />
      <Path d="M56 24 C52 8 40 2 28 3 C12 4 3 16 4 31 C5 45 14 54 27 55 C31 55 33 52 32 47 L30 37 C29 31 33 26 40 25 Z" fill={kit.helmet} stroke="#1F2937" strokeWidth={1.6} />
      <Path d="M10 15 C18 5 34 2 48 11" stroke={kit.trim} strokeWidth={4.5} fill="none" strokeLinecap="round" />
      <Circle cx={23} cy={37} r={4} fill="#1F2937" opacity={0.55} />
      <Ellipse cx={50} cy={32} rx={3} ry={4.2} fill="#111827" />
      <Ellipse cx={41} cy={32} rx={2.7} ry={4} fill="#111827" />
      <Circle cx={51} cy={30.5} r={1.1} fill="#FFF" />
      <Circle cx={41.8} cy={30.5} r={1} fill="#FFF" />
      {angry ? <Path d="M36 26 L44 29 M55 26 L47 29" stroke="#111827" strokeWidth={2.2} strokeLinecap="round" /> : null}
      <Path d={angry ? "M42 43 Q47 39 52 43" : "M41 41 Q47 47 53 40"} stroke="#111827" strokeWidth={2} fill="none" strokeLinecap="round" />
      <Path d="M31 40 C42 38 54 38 61 40 M32 47 C42 47 54 47 60 46 M61 40 L60 46 M54 38.5 L55 54 C50 55 42 54 34 50" stroke={kit.trim} strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

export function Player({ kit, limbs, angry, held, mirrored }: { kit: Kit; limbs: Limbs; angry?: boolean; held?: PoseFn; mirrored?: boolean }) {
  return (
    <View style={{ width: PW, height: PH }}>
      <Arm arm={limbs.armB} elbow={limbs.elbowB} kit={kit} dim />
      <Leg thigh={limbs.thighB} knee={limbs.kneeB} kit={kit} dim />
      <Leg thigh={limbs.thighA} knee={limbs.kneeA} kit={kit} />
      <View style={[st.torso, { backgroundColor: kit.jersey }]}>
        <View style={[st.stripe, { backgroundColor: kit.trim }]} />
        <Text style={[st.number, { color: kit.trim, transform: [{ scaleX: mirrored ? -1 : 1 }] }]}>{kit.number}</Text>
      </View>
      <Head kit={kit} angry={angry} />
      <Arm arm={limbs.armA} elbow={limbs.elbowA} kit={kit}>
        {held ? <Move f={held} style={{ position: "absolute", left: 13, top: -8 }}><Ball size={34} /></Move> : null}
      </Arm>
    </View>
  );
}

function shade(hexColor: string) {
  const n = parseInt(hexColor.slice(1), 16);
  const c = (sh: number) => Math.round(((n >> sh) & 255) * 0.68);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

const st = StyleSheet.create({
  torso: { position: "absolute", left: 34, top: 46, width: 38, height: 49, borderRadius: 14, borderWidth: 1.5, borderColor: "rgba(0,0,0,0.4)", alignItems: "center", overflow: "hidden" },
  stripe: { position: "absolute", bottom: 4, left: 0, right: 0, height: 4 },
  number: { marginTop: 13, fontSize: 17, fontWeight: "900", fontStyle: "italic" },
});
