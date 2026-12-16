import React, { useCallback, useEffect, useState } from "react";
import api from "../api/axios.js";
import Alert from "./Alert.jsx";
import "../styles/cse300.css";

const WARD_TYPES = ["general", "icu", "pediatric", "maternity", "surgical", "emergency", "private"];

export default function WardsManager({ role }) {
  const isAdmin = role === "admin";
  const [overview, setOverview] = useState(null);
  const [wards, setWards] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [selectedWard, setSelectedWard] = useState(null);
  const [wardBeds, setWardBeds] = useState([]);
  const [admitWardId, setAdmitWardId] = useState("");
  const [admitBeds, setAdmitBeds] = useState([]);
  const [admit, setAdmit] = useState({ patientId: "", bedId: "", reason: "" });
  const [newWard, setNewWard] = useState({ name: "", type: "general", floor: 1, dailyRate: 0 });
  const [bedCount, setBedCount] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    const [o, w, a] = await Promise.all([
      api.get("/wards/overview"),
      api.get("/wards"),
      api.get("/admissions?status=admitted"),
    ]);
    setOverview(o.data);
    setWards(w.data);
    setAdmissions(a.data);
  }, []);

  useEffect(() => {
    loadAll().catch(() => setError("Could not load ward data."));
    api.get("/patients").then((res) => setPatients(res.data)).catch(() => {});
  }, [loadAll]);

  const loadWardBeds = useCallback(async (ward) => {
    const res = await api.get(`/wards/${ward._id}/beds`);
    setWardBeds(res.data);
  }, []);

  const selectWard = async (ward) => {
    setSelectedWard(ward);
    setError("");
    try {
      await loadWardBeds(ward);
    } catch {
      setError("Could not load beds.");
    }
  };

  const chooseAdmitWard = async (wardId) => {
    setAdmitWardId(wardId);
    setAdmit((prev) => ({ ...prev, bedId: "" }));
    if (!wardId) {
      setAdmitBeds([]);
      return;
    }
    const res = await api.get(`/wards/${wardId}/beds`);
    setAdmitBeds(res.data.filter((b) => b.status === "available"));
  };

  const refresh = async () => {
    await loadAll();
    if (selectedWard) await loadWardBeds(selectedWard);
    if (admitWardId) await chooseAdmitWard(admitWardId);
  };

  const run = async (action, success) => {
    setError("");
    setMessage("");
    try {
      const result = await action();
      if (success) setMessage(typeof success === "function" ? success(result) : success);
      await refresh();
    } catch (err) {
      setError(err.response?.data?.message || "Something went wrong.");
    }
  };

  const submitAdmit = (e) => {
    e.preventDefault();
    run(() => api.post("/admissions", admit), "Patient admitted.").then(() => {
      setAdmit({ patientId: "", bedId: "", reason: "" });
    });
  };

  const discharge = (admission) =>
    run(
      () => api.post(`/admissions/${admission._id}/discharge`, {}),
      (res) =>
        res.data.invoice
          ? `Discharged ${admission.patient?.name}. Invoice of ৳${res.data.invoice.amount} created.`
          : `Discharged ${admission.patient?.name}.`
    );

  const submitWard = (e) => {
    e.preventDefault();
    run(() => api.post("/wards", newWard), "Ward created.").then(() => {
      setNewWard({ name: "", type: "general", floor: 1, dailyRate: 0 });
    });
  };

  const addBeds = () =>
    run(() => api.post(`/wards/${selectedWard._id}/beds`, { count: Number(bedCount), prefix: selectedWard.name.slice(0, 1).toUpperCase() }), "Beds added.");

  const toggleBed = (bed) => {
    if (!isAdmin || bed.status === "occupied") return;
    const status = bed.status === "available" ? "maintenance" : "available";
    run(() => api.put(`/wards/beds/${bed._id}`, { status }));
  };

  const removeWard = () =>
    run(() => api.delete(`/wards/${selectedWard._id}`), "Ward removed.").then(() => {
      setSelectedWard(null);
      setWardBeds([]);
    });

  return (
    <div>
      <Alert message={error} />
      <Alert type="success" message={message} />

      {overview && (
        <div className="stat-row">
          <div className="mini-stat"><span>Total beds</span><strong>{overview.totalBeds}</strong></div>
          <div className="mini-stat"><span>Available</span><strong>{overview.available}</strong></div>
          <div className="mini-stat"><span>Occupied</span><strong>{overview.occupied}</strong></div>
          <div className="mini-stat"><span>Occupancy</span><strong>{overview.occupancyRate}%</strong></div>
        </div>
      )}

      <div className="card">
        <h3>Wards</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Ward</th>
              <th>Type</th>
              <th>Floor</th>
              <th>Daily rate</th>
              <th>Beds free / total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {wards.map((w) => (
              <tr key={w._id} className={selectedWard?._id === w._id ? "row-selected" : ""}>
                <td>{w.name}</td>
                <td>{w.type}</td>
                <td>{w.floor}</td>
                <td>৳{w.dailyRate}</td>
                <td>
                  {w.bedCounts.available} / {w.bedCounts.total}
                </td>
                <td>
                  <button className="btn-link" onClick={() => selectWard(w)}>
                    View beds
                  </button>
                </td>
              </tr>
            ))}
            {wards.length === 0 && (
              <tr>
                <td colSpan={6}>No wards yet.</td>
              </tr>
            )}
          </tbody>
        </table>

        {selectedWard && (
          <div>
            <h4>Beds in {selectedWard.name}</h4>
            <div className="bed-grid">
              {wardBeds.map((b) =>
                isAdmin && b.status !== "occupied" ? (
                  <button key={b._id} className={`bed-chip ${b.status}`} onClick={() => toggleBed(b)} title="Click to toggle maintenance">
                    {b.label} · {b.status}
                  </button>
                ) : (
                  <span key={b._id} className={`bed-chip ${b.status}`}>
                    {b.label} · {b.status}
                    {b.currentAdmission?.patient?.name ? ` · ${b.currentAdmission.patient.name}` : ""}
                  </span>
                )
              )}
              {wardBeds.length === 0 && <span className="muted-note">This ward has no beds yet.</span>}
            </div>
            {isAdmin && (
              <div className="inline-form">
                <div>
                  <label htmlFor="bed-count">Beds to add</label>
                  <input id="bed-count" type="number" min="1" max="50" value={bedCount} onChange={(e) => setBedCount(e.target.value)} />
                </div>
                <button className="btn btn-primary" onClick={addBeds}>
                  Add beds
                </button>
                <button className="btn btn-secondary" onClick={removeWard}>
                  Delete ward
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="card">
          <h3>Add ward</h3>
          <form className="inline-form" onSubmit={submitWard}>
            <div>
              <label htmlFor="ward-name">Ward name</label>
              <input id="ward-name" value={newWard.name} onChange={(e) => setNewWard({ ...newWard, name: e.target.value })} required />
            </div>
            <div>
              <label htmlFor="ward-type">Type</label>
              <select id="ward-type" value={newWard.type} onChange={(e) => setNewWard({ ...newWard, type: e.target.value })}>
                {WARD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ward-floor">Floor</label>
              <input id="ward-floor" type="number" value={newWard.floor} onChange={(e) => setNewWard({ ...newWard, floor: Number(e.target.value) })} />
            </div>
            <div>
              <label htmlFor="ward-rate">Daily rate (৳)</label>
              <input id="ward-rate" type="number" min="0" value={newWard.dailyRate} onChange={(e) => setNewWard({ ...newWard, dailyRate: Number(e.target.value) })} />
            </div>
            <button className="btn btn-primary" type="submit">
              Add ward
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h3>Admit a patient</h3>
        <form className="inline-form" onSubmit={submitAdmit}>
          <div>
            <label htmlFor="admit-patient">Patient</label>
            <select id="admit-patient" value={admit.patientId} onChange={(e) => setAdmit({ ...admit, patientId: e.target.value })} required>
              <option value="">Select patient</option>
              {patients.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="admit-ward">Ward</label>
            <select id="admit-ward" value={admitWardId} onChange={(e) => chooseAdmitWard(e.target.value)} required>
              <option value="">Select ward</option>
              {wards.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="admit-bed">Bed</label>
            <select id="admit-bed" value={admit.bedId} onChange={(e) => setAdmit({ ...admit, bedId: e.target.value })} required disabled={!admitBeds.length}>
              <option value="">Select bed</option>
              {admitBeds.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="admit-reason">Reason</label>
            <input id="admit-reason" value={admit.reason} onChange={(e) => setAdmit({ ...admit, reason: e.target.value })} />
          </div>
          <button className="btn btn-primary" type="submit">
            Admit patient
          </button>
        </form>
      </div>

      <div className="card">
        <h3>Current inpatients</h3>
        <table className="table">
          <thead>
            <tr>
              <th>Patient</th>
              <th>Ward / Bed</th>
              <th>Doctor</th>
              <th>Admitted</th>
              <th>Reason</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {admissions.map((a) => (
              <tr key={a._id}>
                <td>{a.patient?.name}</td>
                <td>
                  {a.ward?.name} / {a.bed?.label}
                </td>
                <td>{a.doctor?.user?.name || "-"}</td>
                <td>{new Date(a.admittedAt).toLocaleDateString()}</td>
                <td>{a.reason}</td>
                <td>
                  <button className="btn-link danger" onClick={() => discharge(a)}>
                    Discharge
                  </button>
                </td>
              </tr>
            ))}
            {admissions.length === 0 && (
              <tr>
                <td colSpan={6}>No patients are currently admitted.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
