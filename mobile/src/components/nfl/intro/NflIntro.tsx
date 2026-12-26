// Entrada de NFL Central (10 s): el monito atrapa el pase, se quita a todos los rivales
// y llega al touchdown mientras pasan volando los 32 escudos. Debajo ya se están cargando los datos.
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useFavorites, useTeams } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { colors, hex } from "@/lib/theme";
import { Ball, type Kit, type Limbs, PH, Player, PW } from "./Player";
import { arc, between, bump, ClockProvider, mix, Move, type Pose, type PoseFn, smooth, TOTAL } from "./timeline";

const native = Platform.OS !== "web";
const TEAMS = ["buf", "mia", "ne", "nyj", "bal", "cin", "cle", "pit", "hou", "ind", "jax", "ten", "den", "kc", "lv", "lac", "dal", "nyg", "phi", "wsh", "chi", "det", "gb", "min", "atl", "car", "no", "tb", "ari", "lar", "sf", "sea"];
const shield = (t: string) => `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/500-dark/${t}.png&w=128&h=128`;

const PHRASES = [
  "Acomodando la formación…",
  "Leyendo la defensiva…",
  "Abriendo el playbook…",
  "Midiendo el primero y diez…",
  "Revisando la repetición…",
  "Entrando a la zona roja…",
  "¡Touchdown! Datos listos 🏈",
];

// Guion: en qué segundo pasa cada cosa
const CATCH = 1.2;
const HIT = { hurdle: 2.65, juke: 3.8, spin: 4.95, stiff: 6.05, duck: 7.15 };
const TD = 8.35;
const STEP = 130; // px entre líneas de 5 yardas
const RUN = 2200; // px que recorre la cámara
const camera = (s: number) => RUN * between(s, 0.3, 8.0);
const SPEED = RUN / 7.7;

const RIVAL_KITS: Kit[] = [
  { jersey: "#7F1D1D", trim: "#FCA5A5", pants: "#D1D5DB", helmet: "#991B1B", number: "99", skin: "#C68642" },
  { jersey: "#14532D", trim: "#BBF7D0", pants: "#E5E7EB", helmet: "#166534", number: "54", skin: "#8D5524" },
  { jersey: "#4C1D95", trim: "#FDE68A", pants: "#E5E7EB", helmet: "#5B21B6", number: "31", skin: "#E0AC69" },
  { jersey: "#7C2D12", trim: "#FED7AA", pants: "#D6D3D1", helmet: "#9A3412", number: "66", skin: "#8D5524" },
];

// ---------------------------------------------------------------- movimiento de piernas y brazos
const cycle = (s: number, offset = 0) => s * 2.6 * 2 * Math.PI + offset;
const legs = (amp: (s: number) => number, offset = 0, rest: { thigh: number; knee: number }[] = [{ thigh: -14, knee: 10 }, { thigh: 14, knee: 10 }]) => {
  const thigh = (i: number): PoseFn => (s) => ({ r: mix(rest[i].thigh, -14 + 46 * Math.sin(cycle(s, offset + i * Math.PI)), amp(s)) });
  const knee = (i: number): PoseFn => (s) => ({ r: mix(rest[i].knee, 14 + 78 * Math.max(0, -Math.cos(cycle(s, offset + i * Math.PI))), amp(s)) });
  return { thighA: thigh(0), kneeA: knee(0), thighB: thigh(1), kneeB: knee(1) };
};

function runnerLimbs(): Limbs {
  const amp = (s: number) => (s > TD ? 0 : 1 - 0.75 * Math.max(bump(s, 0.98, 1.42), bump(s, HIT.hurdle - 0.34, HIT.hurdle + 0.34), bump(s, TD - 0.45, TD)));
  const up = (s: number) => bump(s, 0.45, CATCH + 0.12, 0.2); // manos arriba para atrapar
  const party = (s: number) => smooth(between(s, TD + 0.1, TD + 0.35));
  const wave = (s: number) => 14 * Math.sin(s * 16);
  return {
    ...legs(amp, 0, [{ thigh: -30, knee: 22 }, { thigh: 24, knee: 14 }]),
    armA: (s) => ({ r: mix(mix(24, -162, up(s)), 128 + wave(s), party(s)) }),
    elbowA: (s) => ({ r: mix(mix(-112, -14, up(s)), 34, party(s)) }),
    armB: (s) => {
      const pump = -10 - 52 * Math.sin(cycle(s));
      const stiff = bump(s, HIT.stiff - 0.3, HIT.stiff + 0.28, 0.12);
      return { r: mix(mix(mix(pump, -152, up(s)), -92, stiff), -112 - wave(s), party(s)) };
    },
    elbowB: (s) => ({ r: mix(mix(-78, -10, Math.max(up(s), bump(s, HIT.stiff - 0.3, HIT.stiff + 0.28, 0.12))), -48, party(s)) }),
  };
}

const rivalLimbs = (fallAt: number, offset: number): Limbs => ({
  ...legs((s) => 1 - smooth(between(s, fallAt, fallAt + 0.15)), offset),
  armA: (s) => ({ r: -78 - 12 * Math.sin(s * 14 + offset) }),
  elbowA: () => ({ r: -14 }),
  armB: (s) => ({ r: -96 + 12 * Math.sin(s * 14 + offset) }),
  elbowB: () => ({ r: -10 }),
});

// ---------------------------------------------------------------- guion de cada personaje
interface Rival { key: string; mirrored?: boolean; kit: Kit; pose: PoseFn; fallAt: number; front?: boolean }

function script(W: number) {
  const base = Math.round(Math.min(W * 0.3, 260));
  const endX = Math.round(W * 0.58);
  const LYING = PH / 2 - 22; // cuánto baja el centro al quedar acostado

  const runner: PoseFn = (s) => {
    const enter = smooth(between(s, 0, 0.9));
    const x = mix(-PW, base, enter) + (endX - base) * smooth(between(s, 7.75, TD + 0.1));
    const duck = bump(s, HIT.duck - 0.3, HIT.duck + 0.3);
    const spin = between(s, HIT.spin - 0.35, HIT.spin + 0.35);
    const juke = Math.sin(Math.PI * between(s, HIT.juke - 0.42, HIT.juke + 0.42));
    const sy = 1 - 0.4 * duck;
    const hops = s > 8.75 ? 26 * Math.abs(Math.sin((s - 8.75) * Math.PI * 2)) * (s < 9.75 ? 1 : 0) : 0;
    const flip = smooth(between(s, TD - 0.45, TD));
    return {
      x: x - PW / 2,
      y: -40 * arc(s, 0.95, 1.45) - 92 * arc(s, HIT.hurdle - 0.38, HIT.hurdle + 0.38) - 74 * arc(s, TD - 0.45, TD) - hops + 26 * juke + ((1 - sy) * PH) / 2,
      r: (s < TD ? 9 : 0) - 16 * bump(s, HIT.hurdle - 0.3, HIT.hurdle + 0.3) + 20 * Math.sin(2 * Math.PI * between(s, HIT.juke - 0.42, HIT.juke + 0.42)) + 360 * flip - 6 * bump(s, HIT.stiff - 0.25, HIT.stiff + 0.25),
      sx: spin > 0 && spin < 1 ? Math.cos(spin * 4 * Math.PI) : 1,
      sy,
    };
  };

  // De frente: corre hacia el monito y, tras fallar, se queda tirado mientras la cámara avanza.
  const front = (hit: number, extra: (s: number) => Pose & { dx?: number }): PoseFn => (s) => {
    const rel = s < hit ? (hit - s) * (SPEED + 170) : -(s - hit) * SPEED;
    const e = extra(s);
    const x = base + rel + (e.dx ?? 0);
    return { ...e, x: x - PW / 2, sx: -1, o: x > W + 90 || x < -110 ? 0 : 1 };
  };

  const rivals: Rival[] = [
    {
      key: "hurdle", kit: RIVAL_KITS[0], fallAt: HIT.hurdle - 0.35,
      mirrored: true, pose: front(HIT.hurdle, (s) => {
        const p = smooth(between(s, HIT.hurdle - 0.42, HIT.hurdle - 0.05));
        return { r: -86 * p, y: LYING * p - 16 * arc(s, HIT.hurdle - 0.42, HIT.hurdle - 0.05) };
      }),
    },
    {
      key: "juke", kit: RIVAL_KITS[1], fallAt: HIT.juke,
      mirrored: true, pose: front(HIT.juke, (s) => {
        const p = smooth(between(s, HIT.juke - 0.12, HIT.juke + 0.32));
        return { r: -88 * p, y: -14 + (LYING + 4) * p };
      }),
    },
    {
      key: "spin", kit: RIVAL_KITS[2], fallAt: HIT.spin + 0.05,
      mirrored: true, pose: front(HIT.spin, (s) => {
        const p = smooth(between(s, HIT.spin, HIT.spin + 0.4));
        return { r: -90 * p, y: -12 + (LYING + 4) * p - 24 * arc(s, HIT.spin, HIT.spin + 0.4) };
      }),
    },
    {
      key: "stiff", kit: RIVAL_KITS[3], fallAt: HIT.stiff - 0.05,
      mirrored: true, pose: front(HIT.stiff, (s) => {
        const p = between(s, HIT.stiff, HIT.stiff + 0.75);
        return { dx: 62 + 300 * p, y: -120 * arc(s, HIT.stiff, HIT.stiff + 0.75) + LYING * smooth(between(s, HIT.stiff + 0.55, HIT.stiff + 0.75)), r: 450 * p };
      }),
    },
    {
      key: "duckFront", kit: RIVAL_KITS[0], fallAt: HIT.duck - 0.2, front: true,
      mirrored: true, pose: front(HIT.duck, (s) => {
        const p = smooth(between(s, HIT.duck, HIT.duck + 0.45));
        return { dx: 34 + 26 * p, y: -104 * smooth(between(s, HIT.duck - 0.42, HIT.duck - 0.04)) * (1 - between(s, HIT.duck + 0.05, HIT.duck + 0.45) ** 2) + LYING * p, r: -50 * between(s, HIT.duck - 0.42, HIT.duck) + 140 * p };
      }),
    },
    {
      // Este llega por atrás y choca en el aire con el otro
      key: "duckBack", kit: RIVAL_KITS[1], fallAt: HIT.duck - 0.2,
      pose: (s) => {
        const rel = s < HIT.duck ? -(HIT.duck - s) * 210 - 34 : -34 - (s - HIT.duck) * SPEED;
        const p = smooth(between(s, HIT.duck, HIT.duck + 0.45));
        const x = base + rel;
        return {
          x: x - PW / 2,
          y: -104 * smooth(between(s, HIT.duck - 0.42, HIT.duck - 0.04)) * (1 - between(s, HIT.duck + 0.05, HIT.duck + 0.45) ** 2) + LYING * p,
          r: 50 * between(s, HIT.duck - 0.42, HIT.duck) - 140 * p,
          o: x < -110 ? 0 : 1,
        };
      },
    },
    {
      // El último lo persigue y se avienta a los pies en la línea de gol
      key: "chaser", kit: RIVAL_KITS[2], fallAt: TD - 0.5,
      pose: (s) => {
        const dive = smooth(between(s, TD - 0.5, TD - 0.1));
        const x = mix(-110, endX - 128, smooth(between(s, 7.35, TD - 0.05)));
        return { x: x - PW / 2, y: LYING * dive - 30 * arc(s, TD - 0.5, TD - 0.1), r: 86 * dive, o: s < 7.35 ? 0 : 1 };
      },
    },
  ];
  return { runner, rivals, base, endX };
}

const CALLS: { at: number; text: string; color: string }[] = [
  { at: CATCH, text: "¡ATRAPADA!", color: colors.primary },
  { at: HIT.hurdle, text: "¡SALTO!", color: "#34D399" },
  { at: HIT.juke, text: "¡FINTA!", color: "#F472B6" },
  { at: HIT.spin, text: "¡GIRO!", color: colors.accent },
  { at: HIT.stiff, text: "¡QUÍTATE!", color: "#FB923C" },
  { at: HIT.duck, text: "¡CHOCARON!", color: "#60A5FA" },
];

// ---------------------------------------------------------------- escena
function Scene({ W, H, jersey }: { W: number; H: number; jersey?: string }) {
  const panel = 132;
  const fieldTop = Math.round(H - panel - Math.min(210, H * 0.28));
  const feet = fieldTop + 74; // línea donde pisan
  const top = feet - PH; // esquina superior de los monitos
  const { runner, rivals, base, endX } = useMemo(() => script(W), [W]);
  const limbs = useMemo(runnerLimbs, []);
  const goal = RUN + W * 0.44; // línea de gol, en coordenadas del campo
  const lines = Array.from({ length: Math.ceil(goal / STEP) }, (_, i) => i + 1);
  const kit: Kit = { jersey: jersey ?? "#0E7490", trim: "#FFFFFF", pants: "#F1F5F9", helmet: jersey ?? "#0891B2", number: "7", skin: "#E0AC69" };

  const flags = useMemo(() => TEAMS.map((t, i) => {
    const start = -0.5 + i * 0.262;
    const life = 2.5 + (i % 4) * 0.35;
    const size = 46 + (i % 3) * 12;
    const lane = 14 + ((i * 5) % 8) * ((top - 78) / 8);
    const f: PoseFn = (s) => {
      const p = (s - start) / life;
      return {
        x: mix(W + size, -size * 1.6, p),
        y: lane + 16 * Math.sin(p * 9 + i),
        r: 16 * Math.sin(p * 7 + i * 2),
        o: p < 0 || p > 1 ? 0 : 1,
      };
    };
    return { t, size, f };
  }), [W, top]);

  const confetti = useMemo(() => Array.from({ length: 34 }, (_, i) => {
    const x0 = ((i * 67) % 100) / 100 * W;
    const delay = TD + ((i * 13) % 10) / 18;
    const f: PoseFn = (s) => {
      const p = between(s, delay, delay + 1.5);
      return { x: x0 + 26 * Math.sin(p * 8 + i), y: mix(-20, feet + 20, p), r: p * 720 * (i % 2 ? 1 : -1), sx: Math.cos(p * 14 + i), o: p > 0 && p < 1 ? 1 : 0 };
    };
    return { f, color: [colors.gold, colors.primary, "#F472B6", "#34D399", "#FFF"][i % 5] };
  }), [W, feet]);

  const pass: PoseFn = (s) => {
    const p = between(s, 0.15, CATCH);
    return { x: mix(-50, base + 18, p), y: mix(top + 30, top - 48, p) - 130 * 4 * p * (1 - p) * 0.55, r: -24 + 50 * p, o: s < 0.15 || s > CATCH ? 0 : 1 };
  };
  const spike: PoseFn = (s) => {
    const down = between(s, 8.8, 9.0);
    const a = between(s, 9.0, 9.55);
    const x = endX + 34 + 14 * down + 74 * a;
    return { x, y: s < 9 ? mix(top - 14, feet - 16, down * down) : feet - 16 - 118 * 4 * a * (1 - a), r: 720 * between(s, 8.8, 9.6), o: s < 8.8 ? 0 : 1 };
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient colors={["#060A18", "#10204A", "#27407F"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: fieldTop }} />
      {/* Reflectores */}
      {[0.12, 0.88].map((k) => (
        <View key={k} style={{ position: "absolute", left: W * k - 34, top: fieldTop - 178, alignItems: "center" }}>
          <View style={st.lamps}>{[0, 1, 2, 3, 4, 5].map((n) => <View key={n} style={st.lamp} />)}</View>
          <View style={{ width: 5, height: 120, backgroundColor: "#334155" }} />
        </View>
      ))}
      {/* Tribuna */}
      <View style={[st.stand, { top: fieldTop - 62 }]}>
        <Move f={(s) => ({ x: -camera(s) * 0.09 })} style={{ width: W + RUN * 0.1, height: 62 }}>
          {[0, 1, 2, 3].map((row) => (
            <View key={row} style={{ flexDirection: "row", gap: 7, position: "absolute", top: 7 + row * 13, left: row % 2 ? 0 : -9 }}>
              {Array.from({ length: Math.ceil((W + RUN * 0.1) / 18) }, (_, i) => (
                <View key={i} style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: ["#475569", "#64748B", "#B45309", "#1D4ED8", "#9F1239", "#0F766E"][(i * 7 + row * 3) % 6] }} />
              ))}
            </View>
          ))}
        </Move>
      </View>

      {/* Campo */}
      <View style={{ position: "absolute", left: 0, right: 0, top: fieldTop, bottom: 0, backgroundColor: "#15803D", overflow: "hidden" }}>
        <Move f={(s) => ({ x: -camera(s) })} style={StyleSheet.absoluteFill}>
          {lines.map((n) => {
            const x = goal - n * STEP;
            return (
              <View key={n} style={{ position: "absolute", left: x, top: 0, bottom: 0, width: STEP }}>
                {n % 2 ? <View style={st.darkGrass} /> : null}
                <View style={st.yardLine} />
              </View>
            );
          })}
          {lines.filter((n) => n % 2 === 0).map((n) => (
            <Text key={n} style={[st.yard, { left: goal - n * STEP - 30 }]}>{n * 5 > 50 ? 100 - n * 5 : n * 5}</Text>
          ))}
          <View style={{ position: "absolute", left: goal, top: 0, bottom: 0, width: W, backgroundColor: kit.jersey }}>
            <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 7, backgroundColor: "#FFF" }} />
            <Text style={[st.endzone, { width: W * 0.56 - 14, fontSize: Math.min(44, (W * 0.56 - 24) / 7.6) }]} numberOfLines={1}>TOUCHDOWN</Text>
          </View>
        </Move>
        <View style={st.sideline} />
      </View>
      {/* Postes */}
      <Move f={(s) => ({ x: goal + W * 0.4 - camera(s) })} style={{ position: "absolute", left: -32, top: fieldTop - 150, width: 64, height: 174 }}>
        <View style={[st.post, { left: 0, top: 0, width: 5, height: 98 }]} />
        <View style={[st.post, { right: 0, top: 0, width: 5, height: 98 }]} />
        <View style={[st.post, { left: 0, right: 0, top: 96, height: 6 }]} />
        <View style={[st.post, { left: 28, top: 96, width: 8, height: 78 }]} />
      </Move>

      {/* Los 32 escudos */}
      {flags.map(({ t, size, f }) => (
        <Move key={t} f={f} style={{ position: "absolute", left: 0, top: 0 }}>
          <Image source={{ uri: shield(t) }} style={{ width: size, height: size }} contentFit="contain" cachePolicy="memory-disk" />
        </Move>
      ))}

      {/* Jugadores */}
      <Move f={(s) => { const p = runner(s); return { x: (p.x ?? 0) + 18, sx: 1 - 0.004 * Math.max(0, -(p.y ?? 0)), o: 0.35 }; }} style={[st.shadow, { top: feet - 5 }]} />
      {rivals.filter((r) => !r.front).map((r, i) => (
        <Move key={r.key} f={r.pose} style={{ position: "absolute", left: 0, top }}><Player kit={r.kit} limbs={rivalLimbs(r.fallAt, i)} angry mirrored={r.mirrored} /></Move>
      ))}
      <Move f={runner} style={{ position: "absolute", left: 0, top }}>
        <Player kit={kit} limbs={limbs} held={(s) => ({ o: s >= CATCH && s < 8.8 ? 1 : 0, r: -20 })} />
      </Move>
      {rivals.filter((r) => r.front).map((r, i) => (
        <Move key={r.key} f={r.pose} style={{ position: "absolute", left: 0, top }}><Player kit={r.kit} limbs={rivalLimbs(r.fallAt, i + 3)} angry mirrored={r.mirrored} /></Move>
      ))}
      <Move f={pass} style={{ position: "absolute", left: 0, top: 0 }}><Ball size={36} /></Move>
      <Move f={spike} style={{ position: "absolute", left: 0, top: 0 }}><Ball size={34} /></Move>

      {/* Golpes */}
      {[{ at: HIT.stiff, dx: 58, y: top + 36 }, { at: HIT.duck, dx: 0, y: top - 66 }].map((b) => (
        <Move key={b.at} f={(s) => { const p = between(s, b.at - 0.04, b.at + 0.36); return { sx: 0.5 + p, sy: 0.5 + p, o: p > 0 && p < 1 ? 1 - p * 0.7 : 0 }; }} style={{ position: "absolute", left: base + b.dx - 24, top: b.y }}>
          <Text style={{ fontSize: 46 }}>💥</Text>
        </Move>
      ))}

      {/* Gritos */}
      {CALLS.map((c) => (
        <Move key={c.text} f={(s) => { const p = between(s, c.at - 0.05, c.at + 0.12); return { y: -10 * between(s, c.at, c.at + 0.75), sx: mix(0.4, 1, p), sy: mix(0.4, 1, p), r: -5, o: p * (1 - between(s, c.at + 0.55, c.at + 0.78)) }; }} style={[st.call, { top: Math.max(56, top - 118) }]}>
          <Text style={[st.callText, { color: c.color }]}>{c.text}</Text>
        </Move>
      ))}
      <Move f={(s) => { const p = between(s, TD - 0.02, TD + 0.2); const beat = s > TD + 0.2 ? 0.045 * Math.sin((s - TD) * 13) : 0; const k = mix(2.4, 1, smooth(p)) + beat; return { sx: k, sy: k, r: -4, o: p }; }} style={[st.call, { top: Math.max(70, top - 190) }]}>
        <Text style={[st.td, { fontSize: Math.min(72, W / 8.8) }]}>¡TOUCHDOWN!</Text>
      </Move>
      {confetti.map((c, i) => <Move key={i} f={c.f} style={[st.confetti, { backgroundColor: c.color }]} />)}
    </View>
  );
}

function LoadingBar({ W, start }: { W: number; start: number }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec(Math.min(TOTAL, (Date.now() - start) / 1000)), 120);
    return () => clearInterval(id);
  }, [start]);
  const pct = Math.min(100, Math.round((sec / TD) * 100));
  const phrase = PHRASES[sec >= TD ? PHRASES.length - 1 : Math.min(PHRASES.length - 2, Math.floor((sec / TD) * (PHRASES.length - 1)))];
  const track = Math.min(W - 48, 520);
  return (
    <View style={st.panel} accessible accessibilityLabel="Cargando datos de la NFL">
      <View style={{ width: track, flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Text style={st.loading}>CARGANDO DATOS</Text>
        <Text style={st.pct}>{pct}%</Text>
      </View>
      <View style={[st.track, { width: track }]}>
        <Move f={(s) => ({ x: -track * (1 - between(s, 0, TD)) })} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: track, backgroundColor: "#22C55E" }} />
        {Array.from({ length: 9 }, (_, i) => <View key={i} style={{ position: "absolute", left: `${(i + 1) * 10}%`, top: 0, bottom: 0, width: 1.5, backgroundColor: "rgba(255,255,255,0.4)" }} />)}
      </View>
      <Move f={(s) => ({ x: (track - 30) * between(s, 0, TD), r: 6 * Math.sin(s * 18) })} style={{ alignSelf: "center", width: track, height: 0 }}>
        <View style={{ marginTop: -20 }}><Ball size={32} /></View>
      </Move>
      <Text style={st.phrase}>{phrase}</Text>
    </View>
  );
}

export function NflIntro({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const [size, setSize] = useState<{ W: number; H: number } | null>(null);
  const [reduce, setReduce] = useState<boolean | null>(null);
  const [start, setStart] = useState(0);
  const clock = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;
  const leaving = useRef(false);

  // El uniforme lleva el color de tu equipo favorito de la NFL, si sigues a alguno
  const { userId } = useAuth();
  const favorites = useFavorites(userId);
  const teams = useTeams("nfl");
  const mine = teams.data?.find((t) => favorites.data?.some((f) => f.team_id === t.id));

  const leave = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    Animated.timing(out, { toValue: 0, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: native }).start(onDone);
    setTimeout(onDone, 700); // por si el navegador pausa la animación
  }, [onDone, out]);

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v), () => alive && setReduce(false));
    return () => { alive = false; };
  }, []);

  const ready = reduce !== null && size !== null;
  useEffect(() => {
    if (ready) setStart(Date.now());
  }, [ready]);
  // El reloj arranca cuando la escena ya está montada, para no perder los primeros cuadros
  useEffect(() => {
    if (!start) return;
    const timers = [setTimeout(leave, reduce ? 1500 : TOTAL * 1000)];
    if (!reduce) {
      Animated.timing(clock, { toValue: TOTAL, duration: TOTAL * 1000, easing: Easing.linear, useNativeDriver: native }).start();
      if (native) {
        for (const at of [CATCH, HIT.stiff, HIT.duck]) timers.push(setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}), at * 1000));
        timers.push(setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), TD * 1000));
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [start, reduce, clock, leave]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, st.root, { opacity: out }]}
      onLayout={(e) => !size && setSize({ W: e.nativeEvent.layout.width || width, H: e.nativeEvent.layout.height || height })}
    >
      {ready && start ? (
        <ClockProvider value={clock}>
          {reduce ? null : <Scene W={size.W} H={size.H} jersey={mine?.color ? hex(mine.color) : undefined} />}
          {reduce ? (
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 14 }}><Text style={{ fontSize: 64 }}>🏈</Text><Text style={st.loading}>CARGANDO DATOS</Text></View>
          ) : <LoadingBar W={size.W} start={start} />}
        </ClockProvider>
      ) : null}
      <Pressable onPress={leave} style={st.skip} hitSlop={10} accessibilityRole="button" accessibilityLabel="Saltar animación de NFL">
        <Text style={st.skipText}>Saltar ⏭</Text>
      </Pressable>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  root: { zIndex: 50, backgroundColor: "#060A18", overflow: "hidden" },
  lamps: { width: 68, flexDirection: "row", flexWrap: "wrap", gap: 5, padding: 6, borderRadius: 6, backgroundColor: "#1E293B", justifyContent: "center" },
  lamp: { width: 14, height: 14, borderRadius: 7, backgroundColor: "#FEF9C3" },
  stand: { position: "absolute", left: 0, right: 0, height: 62, backgroundColor: "#1E293B", overflow: "hidden", borderTopWidth: 3, borderTopColor: "#475569" },
  darkGrass: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "#166534" },
  yardLine: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3, backgroundColor: "rgba(255,255,255,0.75)" },
  yard: { position: "absolute", top: 92, width: 63, textAlign: "center", color: "rgba(255,255,255,0.85)", fontWeight: "900", fontSize: 28 },
  endzone: { position: "absolute", left: 10, top: 94, textAlign: "center", color: "rgba(255,255,255,0.9)", fontWeight: "900", letterSpacing: 1 },
  sideline: { position: "absolute", left: 0, right: 0, top: 0, height: 5, backgroundColor: "#FFF" },
  post: { position: "absolute", backgroundColor: "#FACC15", borderRadius: 3 },
  shadow: { position: "absolute", left: 0, width: 74, height: 12, borderRadius: 37, backgroundColor: "#000" },
  call: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  callText: { fontSize: 38, fontWeight: "900", fontStyle: "italic", textShadowColor: "#000", textShadowOffset: { width: 2, height: 3 }, textShadowRadius: 2 },
  td: { color: colors.gold, fontWeight: "900", fontStyle: "italic", textShadowColor: "#7C2D12", textShadowOffset: { width: 3, height: 4 }, textShadowRadius: 1 },
  confetti: { position: "absolute", left: 0, top: 0, width: 9, height: 14, borderRadius: 2 },
  panel: { position: "absolute", left: 0, right: 0, bottom: 0, height: 132, paddingTop: 16, alignItems: "center", backgroundColor: "#0B0F1A", borderTopWidth: 1, borderTopColor: colors.border },
  loading: { color: colors.text, fontWeight: "900", fontSize: 16, letterSpacing: 2 },
  pct: { color: colors.primary, fontWeight: "900", fontSize: 18, fontVariant: ["tabular-nums"] },
  track: { height: 18, marginTop: 8, borderRadius: 9, backgroundColor: "#1C2540", overflow: "hidden", borderWidth: 1, borderColor: colors.border },
  phrase: { color: colors.textDim, fontWeight: "700", fontSize: 13, marginTop: 14 },
  skip: { position: "absolute", top: 12, right: 12, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: "rgba(11,15,26,0.8)", borderWidth: 1, borderColor: colors.border },
  skipText: { color: colors.text, fontWeight: "800", fontSize: 13 },
});
