// Centro de Fórmula 1: carreras, campeonatos, duelos entre compañeros, circuitos y noticias.
import { useLocalSearchParams } from "expo-router";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { SwipeTabs } from "@/components/SwipeTabs";
import { LeagueGames } from "@/components/hub/LeagueHub";
import { LeagueNews } from "@/components/News";
import { TabBar, type TabDef } from "@/components/nfl/common";
import { F1Championship } from "./Championship";
import { F1Circuits } from "./Circuits";
import { F1Duels } from "./Duels";

type Tab = "races" | "champ" | "duels" | "circuits" | "news" | "drivers";
const TABS: TabDef<Tab>[] = [
  { key: "races", label: "Carreras", icon: "flag" },
  { key: "champ", label: "Campeonatos", icon: "trophy" },
  { key: "duels", label: "Compañeros", icon: "people" },
  { key: "circuits", label: "Circuitos", icon: "map" },
  { key: "news", label: "Noticias", icon: "newspaper" },
  { key: "drivers", label: "Pilotos", icon: "person" },
];

export function F1Hub({ drivers }: { drivers: ReactNode }) {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(TABS.find((t) => t.key === params.tab)?.key ?? "races");
  return (
    <View style={{ flex: 1 }}>
      <TabBar tabs={TABS} value={tab} onChange={setTab} />
      <SwipeTabs index={TABS.findIndex((t) => t.key === tab)} count={TABS.length} onIndex={(i) => setTab(TABS[i].key)}>
        {tab === "races" ? <LeagueGames league="f1" labels={["Calendario", "Resultados"]} /> : null}
        {tab === "champ" ? <F1Championship /> : null}
        {tab === "duels" ? <F1Duels /> : null}
        {tab === "circuits" ? <F1Circuits /> : null}
        {tab === "news" ? <LeagueNews league="f1" /> : null}
        {tab === "drivers" ? drivers : null}
      </SwipeTabs>
    </View>
  );
}
