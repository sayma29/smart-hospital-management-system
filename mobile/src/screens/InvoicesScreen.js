import React, { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, RefreshControl, Linking } from "react-native";
import { api } from "../api";
import { colors, shared } from "../theme";

export default function InvoicesScreen() {
  const [invoices, setInvoices] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setInvoices(await api.get("/invoices/mine"));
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

  const payWithCard = async (invoice) => {
    setError("");
    try {
      const res = await api.post(`/payments/checkout/${invoice._id}`);
      await Linking.openURL(res.url);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <View style={shared.screen}>
      <Text style={shared.heading}>Invoices</Text>
      {error ? <Text style={shared.error}>{error}</Text> : null}
      <FlatList
        data={invoices}
        keyExtractor={(i) => i._id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListEmptyComponent={<Text style={shared.empty}>No invoices yet.</Text>}
        renderItem={({ item }) => (
          <View style={shared.card}>
            <View style={shared.row}>
              <Text style={shared.title}>{item.description}</Text>
              <Text style={{ fontWeight: "700", color: item.status === "paid" ? colors.success : colors.warning }}>{item.status}</Text>
            </View>
            <Text style={shared.subtitle}>
              Total ৳{item.amount} · Insurance ৳{item.insuranceCovered || 0} · Due ৳{item.amountDue}
            </Text>
            {item.status !== "paid" && item.amountDue > 0 && (
              <TouchableOpacity style={[shared.button, { marginTop: 10 }]} onPress={() => payWithCard(item)}>
                <Text style={shared.buttonText}>Pay with card</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />
      <Text style={[shared.subtitle, { textAlign: "center", padding: 10 }]}>Card payments open Stripe Checkout in your browser. Pull down to refresh afterwards.</Text>
    </View>
  );
}
