import React, { useCallback, useEffect, useState } from "react";
import api from "../api/axios.js";
import Alert from "./Alert.jsx";
import "../styles/cse300.css";

const money = (n) => `৳${Number(n || 0).toLocaleString()}`;

function PolicyForm({ providers, patientId, onSaved, setError, setMessage }) {
  const [form, setForm] = useState({ providerCode: "", policyNumber: "", holderName: "" });

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      await api.post("/insurance/policies", { ...form, ...(patientId ? { patientId } : {}) });
      setMessage("Policy verified and saved.");
      setForm({ providerCode: "", policyNumber: "", holderName: "" });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || "Could not add the policy.");
    }
  };

  return (
    <form className="inline-form" onSubmit={submit}>
      <div>
        <label htmlFor="policy-provider">Insurance provider</label>
        <select id="policy-provider" value={form.providerCode} onChange={(e) => setForm({ ...form, providerCode: e.target.value })} required>
          <option value="">Select provider</option>
          {providers.map((p) => (
            <option key={p.code} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="policy-number">Policy number</label>
        <input id="policy-number" value={form.policyNumber} onChange={(e) => setForm({ ...form, policyNumber: e.target.value })} required />
      </div>
      <div>
        <label htmlFor="policy-holder">Policy holder name</label>
        <input id="policy-holder" value={form.holderName} onChange={(e) => setForm({ ...form, holderName: e.target.value })} required />
      </div>
      <button className="btn btn-primary" type="submit">
        Verify and add policy
      </button>
    </form>
  );
}

function ClaimsTable({ claims }) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Invoice</th>
          <th>Policy</th>
          <th>Claimed</th>
          <th>Approved</th>
          <th>Status</th>
          <th>Reference</th>
        </tr>
      </thead>
      <tbody>
        {claims.map((c) => (
          <tr key={c._id}>
            <td>{c.invoice?.description}</td>
            <td>{c.policy?.policyNumber}</td>
            <td>{money(c.claimedAmount)}</td>
            <td>{money(c.approvedAmount)}</td>
            <td>
              <span className={`badge badge-${c.status}`}>{c.status.replace("_", " ")}</span>
              {c.rejectionReason ? <div className="muted-note">{c.rejectionReason}</div> : null}
            </td>
            <td>{c.providerReference}</td>
          </tr>
        ))}
        {claims.length === 0 && (
          <tr>
            <td colSpan={6}>No claims yet.</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

export default function InsurancePanel() {
  const [providers, setProviders] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [claims, setClaims] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [pol, clm] = await Promise.all([api.get("/insurance/policies/mine"), api.get("/insurance/claims/mine")]);
    setPolicies(pol.data);
    setClaims(clm.data);
  }, []);

  useEffect(() => {
    api.get("/insurance/providers").then((res) => setProviders(res.data)).catch(() => {});
    load().catch(() => setError("Could not load insurance data."));
  }, [load]);

  const remove = async (id) => {
    setError("");
    try {
      await api.delete(`/insurance/policies/${id}`);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Could not remove the policy.");
    }
  };

  return (
    <div>
      <Alert message={error} />
      <Alert type="success" message={message} />
      <div className="card">
        <h3>Add insurance policy</h3>
        <p className="muted-note">
          The policy is verified live with the insurance provider before it is saved. Demo policy: MediShield, MSH-100001, holder
          name Karim Hossain.
        </p>
        <PolicyForm providers={providers} onSaved={load} setError={setError} setMessage={setMessage} />
      </div>

      <div className="card">
        <h3>My policies</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Provider</th>
              <th>Policy number</th>
              <th>Coverage</th>
              <th>Used / limit</th>
              <th>Valid until</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p) => (
              <tr key={p._id}>
                <td>{p.providerName || p.providerCode}</td>
                <td>{p.policyNumber}</td>
                <td>{p.coveragePercent}%</td>
                <td>
                  {money(p.usedAmount)} / {money(p.annualLimit)}
                </td>
                <td>{p.validUntil ? new Date(p.validUntil).toLocaleDateString() : "-"}</td>
                <td>
                  <button className="btn-link danger" onClick={() => remove(p._id)}>
                    Remove
                  </button>
                </td>
              </tr>
            ))}
            {policies.length === 0 && (
              <tr>
                <td colSpan={6}>No policies added yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>My claims</h3>
        <ClaimsTable claims={claims} />
      </div>
    </div>
  );
}

export function StaffInsurance() {
  const [providers, setProviders] = useState([]);
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState("");
  const [policies, setPolicies] = useState([]);
  const [claims, setClaims] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadPolicies = useCallback(async (id) => {
    const res = await api.get(`/insurance/policies${id ? `?patientId=${id}` : ""}`);
    setPolicies(res.data);
  }, []);

  useEffect(() => {
    api.get("/insurance/providers").then((res) => setProviders(res.data)).catch(() => {});
    api.get("/patients").then((res) => setPatients(res.data)).catch(() => {});
    api.get("/insurance/claims").then((res) => setClaims(res.data)).catch(() => setError("Could not load claims."));
    loadPolicies("").catch(() => {});
  }, [loadPolicies]);

  return (
    <div>
      <Alert message={error} />
      <Alert type="success" message={message} />
      <div className="card">
        <h3>Register a policy for a patient</h3>
        <div className="inline-form">
          <div>
            <label htmlFor="staff-policy-patient">Patient</label>
            <select id="staff-policy-patient" value={patientId} onChange={(e) => { setPatientId(e.target.value); loadPolicies(e.target.value); }}>
              <option value="">Select patient</option>
              {patients.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.email})
                </option>
              ))}
            </select>
          </div>
        </div>
        {patientId && (
          <PolicyForm providers={providers} patientId={patientId} onSaved={() => loadPolicies(patientId)} setError={setError} setMessage={setMessage} />
        )}
      </div>

      <div className="card">
        <h3>Registered policies</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Patient</th>
              <th>Provider</th>
              <th>Policy number</th>
              <th>Coverage</th>
              <th>Used / limit</th>
            </tr>
          </thead>
          <tbody>
            {policies.map((p) => (
              <tr key={p._id}>
                <td>{p.patient?.name}</td>
                <td>{p.providerName || p.providerCode}</td>
                <td>{p.policyNumber}</td>
                <td>{p.coveragePercent}%</td>
                <td>
                  {money(p.usedAmount)} / {money(p.annualLimit)}
                </td>
              </tr>
            ))}
            {policies.length === 0 && (
              <tr>
                <td colSpan={5}>No policies found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>All insurance claims</h3>
        <ClaimsTable claims={claims} />
      </div>
    </div>
  );
}

export function ClaimModal({ invoice, onClose, onDone }) {
  const [policies, setPolicies] = useState([]);
  const [policyId, setPolicyId] = useState("");
  const [estimate, setEstimate] = useState(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.get("/insurance/policies/mine").then((res) => setPolicies(res.data)).catch(() => setError("Could not load your policies."));
  }, []);

  const check = async () => {
    setError("");
    setEstimate(null);
    try {
      const res = await api.post("/insurance/claims/verify", { invoiceId: invoice._id, policyId });
      setEstimate(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Could not check coverage.");
    }
  };

  const submit = async () => {
    setError("");
    try {
      const res = await api.post("/insurance/claims", { invoiceId: invoice._id, policyId });
      setResult(res.data.claim);
      onDone();
    } catch (err) {
      setError(err.response?.data?.message || "Could not submit the claim.");
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Use insurance for {money(invoice.amountDue)}</h3>
        <Alert message={error} />
        {result ? (
          <div className="coverage-box">
            <p>
              <strong>Claim {result.status.replace("_", " ")}</strong>
            </p>
            {result.approvedAmount > 0 && <p>Insurance paid {money(result.approvedAmount)}.</p>}
            {result.rejectionReason && <p>{result.rejectionReason}</p>}
            <p className="muted-note">Reference: {result.providerReference}</p>
          </div>
        ) : (
          <>
            <label htmlFor="claim-policy">Policy</label>
            <select id="claim-policy" value={policyId} onChange={(e) => { setPolicyId(e.target.value); setEstimate(null); }}>
              <option value="">Select policy</option>
              {policies.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.providerName || p.providerCode} - {p.policyNumber}
                </option>
              ))}
            </select>
            {policies.length === 0 && <p className="muted-note">Add a policy in the Insurance tab first.</p>}
            {estimate && (
              <div className="coverage-box">
                {estimate.eligible ? (
                  <>
                    <p>Coverage: {estimate.coveragePercent}%</p>
                    <p>Insurance would pay: {money(estimate.estimatedCoverage)}</p>
                    <p>You would pay: {money(estimate.estimatedPatientPayable)}</p>
                  </>
                ) : (
                  <p>Not eligible: {estimate.reason}</p>
                )}
              </div>
            )}
          </>
        )}
        <div className="modal-actions">
          <button className="btn btn-secondary" type="button" onClick={onClose}>
            {result ? "Close" : "Cancel"}
          </button>
          {!result && (
            <>
              <button className="btn btn-secondary" type="button" onClick={check} disabled={!policyId}>
                Check coverage
              </button>
              <button className="btn btn-primary" type="button" onClick={submit} disabled={!estimate?.eligible}>
                Submit claim
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
