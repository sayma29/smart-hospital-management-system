import { StyleSheet, Platform, StatusBar } from "react-native";

export const colors = {
  primary: "#0f766e",
  mint: "#14b8a6",
  text: "#1e293b",
  muted: "#64748b",
  border: "#e2e8f0",
  background: "#f8fafc",
  card: "#ffffff",
  danger: "#dc2626",
  success: "#16a34a",
  warning: "#d97706",
};

export const topInset = Platform.OS === "android" ? StatusBar.currentHeight || 24 : 50;

export const shared = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginHorizontal: 14,
    marginBottom: 10,
  },
  title: { fontSize: 17, fontWeight: "700", color: colors.text },
  subtitle: { fontSize: 13, color: colors.muted, marginTop: 2 },
  heading: { fontSize: 20, fontWeight: "800", color: colors.primary, padding: 14 },
  button: { backgroundColor: colors.primary, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14, alignItems: "center" },
  buttonText: { color: "#fff", fontWeight: "700" },
  buttonGhost: { borderWidth: 1, borderColor: colors.primary, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12, alignItems: "center" },
  buttonGhostText: { color: colors.primary, fontWeight: "700" },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, backgroundColor: "#fff", marginBottom: 10, fontSize: 15 },
  error: { color: colors.danger, marginHorizontal: 14, marginBottom: 8 },
  empty: { textAlign: "center", color: colors.muted, marginTop: 30 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
