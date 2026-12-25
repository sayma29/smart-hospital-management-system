import React, { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, RefreshControl } from "react-native";
import { api } from "../api";
import { useAuth } from "../auth";
import { colors, shared } from "../theme";

const STATUS_COLORS = { pending: colors.warning, confirmed: "#1d4ed8", completed: colors.success, cancelled: colors.danger };

export default function AppointmentsScreen() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const path = user.role === "patient" ? "/appointments/mine" : user.role === "doctor" ? "/appointments/doctor" : "/appointments";

  const load = useCallback(async () => {
    setError("");
    try {
      setItems(await api.get(path));
    } catch (err) {
      setError(err.message);
    }
  }, [path]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const setStatus = async (id, status) => {
    setError("");
    try {
      await api.put(`/appointments/${id}`, { status });
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const who = (a) => (user.role === "patient" ? a.doctor?.user?.name : a.patient?.name);

  return (
    <View style={shared.screen}>
      <Text style={shared.heading}>Appointments</Text>
      {error ? <Text style={shared.error}>{error}</Text> : null}
      <FlatList
        data={items}
        keyExtractor={(a) => a._id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListEmptyComponent={<Text style={shared.empty}>No appointments.</Text>}
        renderItem={({ item }) => (
          <View style={shared.card}>
            <View style={shared.row}>
              <Text style={shared.title}>{who(item) || "-"}</Text>
              <Text style={{ color: STATUS_COLORS[item.status], fontWeight: "700", textTransform: "capitalize" }}>{item.status}</Text>
            </View>
            <Text style={shared.subtitle}>
              {item.department} · {item.date} at {item.time}
            </Text>
            {item.reason ? <Text style={{ marginTop: 4, color: colors.text }}>{item.reason}</Text> : null}

            <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
              {user.role === "doctor" && item.status === "pending" && (
                <TouchableOpacity style={shared.button} onPress={() => setStatus(item._id, "confirmed")}>
                  <Text style={shared.buttonText}>Confirm</Text>
                </TouchableOpacity>
              )}
              {["patient", "doctor"].includes(user.role) && ["pending", "confirmed"].includes(item.status) && (
                <TouchableOpacity style={shared.buttonGhost} onPress={() => setStatus(item._id, "cancelled")}>
                  <Text style={shared.buttonGhostText}>Cancel</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      />
    </View>
  );
}
