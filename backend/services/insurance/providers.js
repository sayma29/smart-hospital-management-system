// Insurance provider adapters.
//
// Real insurers only expose claim and eligibility APIs under a commercial agreement, so this module
// defines the interface the rest of the system depends on and ships a simulated provider network
// (two demo providers with fixed test policies) behind it. To connect a real insurer, implement
// verifyPolicy and submitClaim with the same return shapes and register it in PROVIDERS.

const PROVIDERS = {
  MEDISHIELD: {
    code: "MEDISHIELD",
    name: "MediShield Health (demo provider)",
    policies: {
      "MSH-100001": { holder: "Karim Hossain", coveragePercent: 80, annualLimit: 50000, validUntil: "2030-12-31", status: "active" },
      "MSH-100002": { holder: "Fatema Begum", coveragePercent: 50, annualLimit: 10000, validUntil: "2030-12-31", status: "active" },
      "MSH-100003": { holder: "Rakib Ahmed", coveragePercent: 100, annualLimit: 5000, validUntil: "2030-12-31", status: "active" },
      "MSH-200001": { holder: "Mim Akter", coveragePercent: 70, annualLimit: 20000, validUntil: "2020-01-31", status: "active" },
      "MSH-300001": { holder: "Sabbir Khan", coveragePercent: 60, annualLimit: 20000, validUntil: "2030-12-31", status: "suspended" },
    },
  },
  CAREPLUS: {
    code: "CAREPLUS",
    name: "CarePlus Insurance (demo provider)",
    policies: {
      "CPL-500001": { holder: "Sayma Rahman", coveragePercent: 75, annualLimit: 40000, validUntil: "2030-12-31", status: "active" },
      "CPL-500002": { holder: "MD Salman", coveragePercent: 90, annualLimit: 30000, validUntil: "2030-12-31", status: "active" },
    },
  },
};

export function listProviders() {
  return Object.values(PROVIDERS).map((p) => ({ code: p.code, name: p.name }));
}

export async function verifyPolicy({ providerCode, policyNumber, holderName }) {
  const provider = PROVIDERS[String(providerCode || "").toUpperCase()];
  if (!provider) return { valid: false, reason: "Unknown insurance provider" };

  const record = provider.policies[String(policyNumber || "").toUpperCase()];
  if (!record) return { valid: false, reason: "Policy number not found with this provider" };

  if (String(record.holder).trim().toLowerCase() !== String(holderName || "").trim().toLowerCase()) {
    return { valid: false, reason: "Policy holder name does not match the provider record" };
  }
  if (record.status === "suspended") return { valid: false, reason: "Policy is suspended" };
  if (new Date(record.validUntil) < new Date()) return { valid: false, reason: "Policy has expired" };

  return {
    valid: true,
    providerName: provider.name,
    coveragePercent: record.coveragePercent,
    annualLimit: record.annualLimit,
    validUntil: record.validUntil,
    status: record.status,
  };
}

export async function submitClaim({ providerCode, policyNumber, holderName, amount, alreadyUsed, reference }) {
  const check = await verifyPolicy({ providerCode, policyNumber, holderName });
  if (!check.valid) {
    return { decision: "rejected", approvedAmount: 0, reason: check.reason, providerReference: `${providerCode}-REJ-${reference}` };
  }

  const covered = Math.round((amount * check.coveragePercent) / 100);
  const remaining = Math.max(0, check.annualLimit - (alreadyUsed || 0));
  const approvedAmount = Math.min(covered, remaining);

  if (approvedAmount <= 0) {
    return { decision: "rejected", approvedAmount: 0, reason: "Annual coverage limit reached", providerReference: `${providerCode}-REJ-${reference}` };
  }

  return {
    decision: "approved",
    approvedAmount,
    reason: approvedAmount < amount ? "Partially covered" : "Fully covered",
    providerReference: `${providerCode}-CLM-${reference}`,
  };
}
