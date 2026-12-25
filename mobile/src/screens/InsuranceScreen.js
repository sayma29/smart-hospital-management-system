
import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from "react-native";

import { api } from "../api";
import { colors, shared } from "../theme";

export default function InsuranceScreen() {
  const [providers, setProviders] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [claims, setClaims] = useState([]);

  const [form, setForm] = useState({
    providerCode: "",
    policyNumber: "",
    holderName: "",
  });

  const [selectedPolicy, setSelectedPolicy] = useState(null);
  const [selectedInvoice, setSelectedInvoice] = useState(null);

  const [eligibility, setEligibility] = useState(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError("");

    try {
      const [providerData, policyData, invoiceData, claimData] =
        await Promise.all([
          api.get("/insurance/providers"),
          api.get("/insurance/policies/mine"),
          api.get("/invoices/mine"),
          api.get("/insurance/claims/mine"),
        ]);

      setProviders(providerData);
      setPolicies(policyData);
      setInvoices(invoiceData);
      setClaims(claimData);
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

  const addPolicy = async () => {
    setError("");
    setMessage("");

    if (!form.providerCode || !form.policyNumber.trim() || !form.holderName.trim()) {
      setError("Please select a provider and enter all policy details.");
      return;
    }

    setLoading(true);

    try {
      await api.post("/insurance/policies", {
        ...form,
        policyNumber: form.policyNumber.trim(),
        holderName: form.holderName.trim(),
      });

      setMessage("Policy verified and saved successfully.");

      setForm({
        providerCode: "",
        policyNumber: "",
        holderName: "",
      });

      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const checkEligibility = async () => {
    if (!selectedPolicy || !selectedInvoice) {
      setError("Select an insurance policy and an invoice first.");
      return;
    }

    setError("");
    setMessage("");
    setEligibility(null);
    setChecking(true);

    try {
      const result = await api.post("/insurance/claims/verify", {
        invoiceId: selectedInvoice._id,
        policyId: selectedPolicy._id,
      });

      setEligibility(result);

      if (!result.eligible) {
        setError(result.reason || "This claim is not eligible.");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setChecking(false);
    }
  };

  const submitClaim = () => {
    if (!selectedPolicy || !selectedInvoice || !eligibility?.eligible) {
      return;
    }

    Alert.alert(
      "Confirm Insurance Claim",
      `Estimated insurance coverage: ৳${eligibility.estimatedCoverage}\nPatient payable: ৳${eligibility.estimatedPatientPayable}\n\nDo you want to submit this claim?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Submit Claim",
          onPress: async () => {
            setSubmitting(true);
            setError("");
            setMessage("");

            try {
              const result = await api.post("/insurance/claims", {
                invoiceId: selectedInvoice._id,
                policyId: selectedPolicy._id,
              });

              setMessage(
                `Claim submitted successfully. Status: ${result.claim.status}`
              );

              setSelectedPolicy(null);
              setSelectedInvoice(null);
              setEligibility(null);

              await load();
            } catch (err) {
              setError(err.message);
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  };

  const selectPolicy = (policy) => {
    setSelectedPolicy(policy);
    setEligibility(null);
    setError("");
  };

  const selectInvoice = (invoice) => {
    setSelectedInvoice(invoice);
    setEligibility(null);
    setError("");
  };

  const unpaidInvoices = invoices.filter(
    (invoice) => invoice.status !== "paid" && invoice.amountDue > 0
  );

  return (
    <ScrollView
      style={shared.screen}
      contentContainerStyle={{ paddingBottom: 30 }}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} />
      }
    >
      <Text style={shared.heading}>Insurance</Text>

      {error ? (
        <Text style={shared.error}>{error}</Text>
      ) : null}

      {message ? (
        <Text style={{ color: colors.success, marginBottom: 12 }}>
          {message}
        </Text>
      ) : null}

      {/* ADD POLICY */}

      <View style={shared.card}>
        <Text style={shared.title}>Add Insurance Policy</Text>

        <Text style={shared.subtitle}>Select provider</Text>

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 10 }}>
          {providers.map((provider) => (
            <TouchableOpacity
              key={provider.code}
              style={[
                shared.buttonGhost,
                form.providerCode === provider.code && {
                  backgroundColor: colors.primary,
                },
              ]}
              onPress={() =>
                setForm({ ...form, providerCode: provider.code })
              }
            >
              <Text
                style={[
                  shared.buttonGhostText,
                  form.providerCode === provider.code && { color: "#fff" },
                ]}
              >
                {provider.name || provider.code}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TextInput
          style={shared.input}
          placeholder="Policy number"
          autoCapitalize="characters"
          value={form.policyNumber}
          onChangeText={(v) => setForm({ ...form, policyNumber: v })}
        />

        <TextInput
          style={shared.input}
          placeholder="Policy holder name"
          value={form.holderName}
          onChangeText={(v) => setForm({ ...form, holderName: v })}
        />

        <TouchableOpacity
          style={shared.button}
          onPress={addPolicy}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={shared.buttonText}>Verify and Add Policy</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* MY POLICIES */}

      <Text style={shared.heading}>My Policies</Text>

      {policies.length === 0 ? (
        <Text style={shared.empty}>No policies added yet.</Text>
      ) : (
        policies.map((policy) => (
          <TouchableOpacity
            key={policy._id}
            style={[
              shared.card,
              selectedPolicy?._id === policy._id && {
                borderWidth: 2,
                borderColor: colors.primary,
              },
            ]}
            onPress={() => selectPolicy(policy)}
          >
            <Text style={shared.title}>
              {policy.providerName || policy.providerCode}
            </Text>

            <Text style={shared.subtitle}>
              Policy: {policy.policyNumber}
            </Text>

            <Text style={shared.subtitle}>
              Coverage: {policy.coveragePercent}%
            </Text>

            <Text style={shared.subtitle}>
              Used: ৳{policy.usedAmount || 0} / ৳{policy.annualLimit}
            </Text>

            <Text
              style={{
                color:
                  selectedPolicy?._id === policy._id
                    ? colors.primary
                    : colors.muted,
                fontWeight: "700",
                marginTop: 8,
              }}
            >
              {selectedPolicy?._id === policy._id
                ? "Selected"
                : "Tap to select"}
            </Text>
          </TouchableOpacity>
        ))
      )}

      {/* CLAIM SUBMISSION */}

      <Text style={shared.heading}>Submit Insurance Claim</Text>

      <View style={shared.card}>
        <Text style={shared.title}>1. Select an unpaid invoice</Text>

        {unpaidInvoices.length === 0 ? (
          <Text style={shared.empty}>No unpaid invoices available.</Text>
        ) : (
          unpaidInvoices.map((invoice) => (
            <TouchableOpacity
              key={invoice._id}
              style={[
                shared.card,
                selectedInvoice?._id === invoice._id && {
                  borderWidth: 2,
                  borderColor: colors.primary,
                },
              ]}
              onPress={() => selectInvoice(invoice)}
            >
              <Text style={shared.title}>
                {invoice.description || "Hospital Invoice"}
              </Text>

              <Text style={shared.subtitle}>
                Total: ৳{invoice.amount}
              </Text>

              <Text style={shared.subtitle}>
                Insurance covered: ৳{invoice.insuranceCovered || 0}
              </Text>

              <Text style={shared.subtitle}>
                Amount due: ৳{invoice.amountDue}
              </Text>

              <Text
                style={{
                  color:
                    selectedInvoice?._id === invoice._id
                      ? colors.primary
                      : colors.muted,
                  fontWeight: "700",
                  marginTop: 6,
                }}
              >
                {selectedInvoice?._id === invoice._id
                  ? "Selected"
                  : "Tap to select"}
              </Text>
            </TouchableOpacity>
          ))
        )}

        <Text style={[shared.title, { marginTop: 16 }]}>
          2. Selected policy
        </Text>

        <Text style={shared.subtitle}>
          {selectedPolicy
            ? `${selectedPolicy.providerName || selectedPolicy.providerCode} - ${selectedPolicy.policyNumber}`
            : "No policy selected"}
        </Text>

        <TouchableOpacity
          style={shared.button}
          onPress={checkEligibility}
          disabled={checking || submitting || !selectedPolicy || !selectedInvoice}
        >
          {checking ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={shared.buttonText}>Check Claim Eligibility</Text>
          )}
        </TouchableOpacity>

        {/* ELIGIBILITY RESULT */}

        {eligibility?.eligible && (
          <View style={[shared.card, { marginTop: 16 }]}>
            <Text style={shared.title}>Eligibility Result</Text>

            <Text style={shared.subtitle}>
              Provider: {eligibility.providerName}
            </Text>

            <Text style={shared.subtitle}>
              Coverage: {eligibility.coveragePercent}%
            </Text>

            <Text style={shared.subtitle}>
              Invoice due: ৳{eligibility.amountDue}
            </Text>

            <Text style={shared.subtitle}>
              Remaining annual limit: ৳{eligibility.remainingLimit}
            </Text>

            <Text style={{ fontWeight: "800", color: colors.success, marginTop: 10 }}>
              Estimated insurance coverage: ৳{eligibility.estimatedCoverage}
            </Text>

            <Text style={{ fontWeight: "800", color: colors.primary, marginTop: 6 }}>
              Estimated patient payable: ৳{eligibility.estimatedPatientPayable}
            </Text>

            <TouchableOpacity
              style={[shared.button, { marginTop: 14 }]}
              onPress={submitClaim}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={shared.buttonText}>Confirm and Submit Claim</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* CLAIM HISTORY */}

      <Text style={shared.heading}>My Claim History</Text>

      {claims.length === 0 ? (
        <Text style={shared.empty}>No insurance claims submitted yet.</Text>
      ) : (
        claims.map((claim) => (
          <View key={claim._id} style={shared.card}>
            <Text style={shared.title}>
              {claim.policy?.providerName || "Insurance Claim"}
            </Text>

            <Text style={shared.subtitle}>
              Invoice: {claim.invoice?.description || "Hospital Invoice"}
            </Text>

            <Text style={shared.subtitle}>
              Claimed: ৳{claim.claimedAmount}
            </Text>

            <Text style={shared.subtitle}>
              Approved: ৳{claim.approvedAmount}
            </Text>

            <Text style={{ fontWeight: "700", marginTop: 6 }}>
              Status: {claim.status}
            </Text>

            {claim.rejectionReason ? (
              <Text style={shared.error}>
                {claim.rejectionReason}
              </Text>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}
