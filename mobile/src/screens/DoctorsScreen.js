import React, { useEffect, useState } from "react";
import { View, Text, TextInput, FlatList, Image, ActivityIndicator } from "react-native";
import { api } from "../api";
import { colors, shared } from "../theme";

export default function DoctorsScreen() {
  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/doctors")
      .then(setDoctors)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const term = search.toLowerCase();
  const visible = doctors.filter(
    (d) =>
      d.user?.name?.toLowerCase().includes(term) ||
      d.specialization?.toLowerCase().includes(term) ||
      d.department?.toLowerCase().includes(term)
  );

  return (
    <View style={shared.screen}>
      <Text style={shared.heading}>Find a doctor</Text>
      <TextInput
        style={[shared.input, { marginHorizontal: 14 }]}
        placeholder="Search by name, specialization or department"
        value={search}
        onChangeText={setSearch}
      />
      {error ? <Text style={shared.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 30 }} />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(d) => d._id}
          ListEmptyComponent={<Text style={shared.empty}>No doctors found.</Text>}
          renderItem={({ item }) => (
            <View style={[shared.card, { flexDirection: "row", gap: 12 }]}>
              {item.photoUrl ? (
                <Image source={{ uri: item.photoUrl }} style={{ width: 56, height: 56, borderRadius: 28 }} />
              ) : (
                <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primary }} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={shared.title}>{item.user?.name}</Text>
                <Text style={shared.subtitle}>
                  {item.specialization} · {item.department}
                </Text>
                <Text style={{ color: colors.success, fontWeight: "700", marginTop: 4 }}>Fee: ৳{item.consultationFee}</Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}
