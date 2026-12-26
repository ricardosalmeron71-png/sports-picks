import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { SwipeTabs } from "@/components/SwipeTabs";
import { colors } from "@/lib/theme";

const ORDER = ["index", "sports", "picks", "groups", "compare", "profile"];

const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: unknown; size: number }) =>
  <Ionicons name={name} color={color as string} size={size} />;

export default function TabsLayout() {
  return (
    <Tabs
      screenLayout={({ children, route, navigation }) => (
        <SwipeTabs index={ORDER.indexOf(route.name)} count={ORDER.length} slide={false} style={{ backgroundColor: colors.bg }}
          onIndex={(i) => navigation.navigate(ORDER[i] as never)}>
          {children}
        </SwipeTabs>
      )}
      screenOptions={{
        headerShown: false,
        animation: "shift",
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.bgElevated, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontWeight: "700", fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "En vivo", tabBarIcon: icon("pulse") }} />
      <Tabs.Screen name="sports" options={{ title: "Deportes", tabBarIcon: icon("trophy") }} />
      <Tabs.Screen name="picks" options={{ title: "Picks", tabBarIcon: icon("checkmark-done-circle") }} />
      <Tabs.Screen name="groups" options={{ title: "Grupos", tabBarIcon: icon("people") }} />
      <Tabs.Screen name="compare" options={{ title: "Comparar", tabBarIcon: icon("git-compare") }} />
      <Tabs.Screen name="profile" options={{ title: "Perfil", tabBarIcon: icon("person-circle") }} />
    </Tabs>
  );
}
