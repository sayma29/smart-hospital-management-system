import React, { useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "./src/auth";
import { colors, shared, topInset } from "./src/theme";
import LoginScreen from "./src/screens/LoginScreen";
import DoctorsScreen from "./src/screens/DoctorsScreen";
import AppointmentsScreen from "./src/screens/AppointmentsScreen";
import InvoicesScreen from "./src/screens/InvoicesScreen";
import InsuranceScreen from "./src/screens/InsuranceScreen";
import WardsScreen from "./src/screens/WardsScreen";
import ProfileScreen from "./src/screens/ProfileScreen";

const TABS = {
  patient: [
    { key: "doctors", label: "Doctors", Screen: DoctorsScreen },
    { key: "appointments", label: "Visits", Screen: AppointmentsScreen },
    { key: "invoices", label: "Invoices", Screen: InvoicesScreen },
    { key: "insurance", label: "Insurance", Screen: InsuranceScreen },
    { key: "profile", label: "Profile", Screen: ProfileScreen },
  ],
  doctor: [
    { key: "appointments", label: "Schedule", Screen: AppointmentsScreen },
    { key: "wards", label: "Wards", Screen: WardsScreen },
    { key: "profile", label: "Profile", Screen: ProfileScreen },
  ],
  receptionist: [
    { key: "appointments", label: "Visits", Screen: AppointmentsScreen },
    { key: "wards", label: "Wards", Screen: WardsScreen },
    { key: "profile", label: "Profile", Screen: ProfileScreen },
  ],
  admin: [
    { key: "appointments", label: "Visits", Screen: AppointmentsScreen },
    { key: "wards", label: "Wards", Screen: WardsScreen },
    { key: "profile", label: "Profile", Screen: ProfileScreen },
  ],
};

function Shell() {
  const { user, loading } = useAuth();
  const [active, setActive] = useState(null);

  if (loading) {
    return (
      <View style={[shared.screen, { justifyContent: "center" }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }
  if (!user) return <LoginScreen />;

  const tabs = TABS[user.role] || TABS.patient;
  const current = tabs.find((t) => t.key === active) || tabs[0];
  const Screen = current.Screen;

  return (
    <View style={[shared.screen, { paddingTop: topInset }]}>
      <View style={{ flex: 1 }}>
        <Screen />
      </View>
      <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: "#fff" }}>
        {tabs.map((t) => (
          <TouchableOpacity key={t.key} style={{ flex: 1, paddingVertical: 14, alignItems: "center" }} onPress={() => setActive(t.key)}>
            <Text style={{ fontWeight: "700", fontSize: 12, color: t.key === current.key ? colors.primary : colors.muted }}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Shell />
    </AuthProvider>
  );
}
