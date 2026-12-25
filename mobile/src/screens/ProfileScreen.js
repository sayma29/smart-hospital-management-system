import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { useAuth } from "../auth";
import { shared } from "../theme";

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  return (
    <View style={shared.screen}>
      <Text style={shared.heading}>Profile</Text>
      <View style={shared.card}>
        <Text style={shared.title}>{user.name}</Text>
        <Text style={shared.subtitle}>{user.email}</Text>
        <Text style={[shared.subtitle, { textTransform: "capitalize" }]}>Role: {user.role}</Text>
      </View>
      <View style={{ marginHorizontal: 14 }}>
        <TouchableOpacity style={shared.button} onPress={logout}>
          <Text style={shared.buttonText}>Log out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
