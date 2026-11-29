// Piezas de interfaz compartidas.
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { COLORS } from "./config";

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  kind = "primary",
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "ghost" | "dark";
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        s.btn,
        kind === "ghost" && s.btnGhost,
        kind === "dark" && s.btnDark,
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={[s.btnText, kind === "ghost" && { color: COLORS.navy }]}>{label}</Text>
    </Pressable>
  );
}

export function Pill({ label, soft }: { label: string; soft?: boolean }) {
  return (
    <View style={[s.pill, soft && s.pillSoft]}>
      <Text style={[s.pillText, soft && { color: COLORS.orangeDark }]}>{label}</Text>
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={s.label}>{children}</Text>;
}

export const s = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 16,
    gap: 8,
  },
  btn: {
    backgroundColor: COLORS.orange,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: COLORS.line },
  btnDark: { backgroundColor: COLORS.navy },
  btnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  pill: { backgroundColor: COLORS.orange, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start" },
  pillSoft: { backgroundColor: COLORS.orangeSoft },
  pillText: { color: "#FFFFFF", fontWeight: "800", fontSize: 13 },
  label: { fontSize: 12, fontWeight: "800", letterSpacing: 1.2, textTransform: "uppercase", color: COLORS.muted, marginTop: 8 },
  h1: { fontSize: 24, fontWeight: "800", color: COLORS.navy },
  h2: { fontSize: 18, fontWeight: "800", color: COLORS.navy },
  body: { fontSize: 15, color: COLORS.body, lineHeight: 21 },
  small: { fontSize: 13, color: COLORS.muted, lineHeight: 18 },
});
