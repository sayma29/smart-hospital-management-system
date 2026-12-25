import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useAuth } from "../auth";
import { colors, shared, topInset } from "../theme";

export default function LoginScreen() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError("");
    setBusy(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={[shared.screen, { paddingTop: topInset, justifyContent: "center" }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ padding: 24 }}>
        <Text style={{ fontSize: 32, fontWeight: "800", color: colors.primary }}>MediCare+</Text>
        <Text style={[shared.subtitle, { marginBottom: 24 }]}>Smart Hospital Management System</Text>

        <TextInput
          style={shared.input}
          placeholder="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput style={shared.input} placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
        {error ? <Text style={[shared.error, { marginHorizontal: 0 }]}>{error}</Text> : null}

        <TouchableOpacity style={shared.button} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={shared.buttonText}>Log in</Text>}
        </TouchableOpacity>
        <Text style={[shared.subtitle, { marginTop: 16, textAlign: "center" }]}>Patients can register on the website.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}
