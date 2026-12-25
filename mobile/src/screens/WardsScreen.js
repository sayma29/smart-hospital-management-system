import React, { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, RefreshControl } from "react-native";
import { api } from "../api";
import { colors, shared } from "../theme";

export default function WardsScreen() {
  const [overview, setOverview] = useState(null);
  const [wards, setWards] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [o, w] = await Promise.all([api.get("/wards/overview"), api.get("/wards")]);
      setOverview(o);
      setWards(w);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={shared.screen}>
      <Text style={shared.heading}>Beds and wards</Text>
      {error ? <Text style={shared.error}>{error}</Text> : null}
      <FlatList
        data={wards}
        keyExtractor={(w) => w._id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListEmptyComponent={<Text style={shared.empty}>No wards yet.</Text>}
        ListHeaderComponent={
          overview ? (
            <View style={[shared.card, shared.row]}>
              <Stat label="Beds" value={overview.totalBeds} />
              <Stat label="Free" value={overview.available} />
              <Stat label="Occupied" value={overview.occupied} />
              <Stat label="Occupancy" value={`${overview.occupancyRate}%`} />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={shared.card}>
            <View style={shared.row}>
              <Text style={shared.title}>{item.name}</Text>
              <Text style={{ color: colors.primary, fontWeight: "700" }}>
                {item.bedCounts.available}/{item.bedCounts.total} free
              </Text>
            </View>
            <Text style={shared.subtitle}>
              {item.type} · floor {item.floor} · ৳{item.dailyRate}/day
            </Text>
          </View>
        )}
      />
    </View>
  );
}

function Stat({ label, value }) {
  return (
    <View style={{ alignItems: "center" }}>
      <Text style={{ fontSize: 20, fontWeight: "800", color: colors.primary }}>{value}</Text>
      <Text style={shared.subtitle}>{label}</Text>
    </View>
  );
}
