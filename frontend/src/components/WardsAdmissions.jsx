
import React, { useEffect, useState } from "react";
import api from "../api/axios.js";
import Alert from "./Alert.jsx";

export default function WardsAdmissions() {
  const [overview, setOverview] = useState(null);
  const [wards, setWards] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [beds, setBeds] = useState([]);

  const [selectedWard, setSelectedWard] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [wardForm, setWardForm] = useState({
    name: "",
    type: "general",
    floor: 1,
    description: "",
    dailyRate: 0,
  });

  const [bedForm, setBedForm] = useState({
    prefix: "BED",
    count: 1,
  });

  const [admissionForm, setAdmissionForm] = useState({
    patientId: "",
    bedId: "",
    doctorId: "",
    reason: "",
  });

  const loadData = async () => {
    try {
      setError("");

      const [overviewRes, wardsRes, admissionsRes, patientsRes, doctorsRes] =
        await Promise.all([
          api.get("/wards/overview"),
          api.get("/wards"),
          api.get("/admissions?status=admitted"),
          api.get("/patients"),
          api.get("/doctors"),
        ]);

      setOverview(overviewRes.data);
      setWards(wardsRes.data);
      setAdmissions(admissionsRes.data);
      setPatients(patientsRes.data);
      setDoctors(doctorsRes.data);

      if (wardsRes.data.length > 0) {
        const exists = wardsRes.data.some(
          (w) => w._id === selectedWard
        );

        if (!selectedWard || !exists) {
          setSelectedWard(wardsRes.data[0]._id);
        }
      } else {
        setSelectedWard("");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not load ward and admission information."
      );
    }
  };

  const loadBeds = async (wardId) => {
    if (!wardId) {
      setBeds([]);
      return;
    }

    try {
      const res = await api.get(`/wards/${wardId}/beds`);
      setBeds(res.data);
    } catch (err) {
      setError(
        err.response?.data?.message || "Could not load beds."
      );
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    loadBeds(selectedWard);
  }, [selectedWard]);

  const createWard = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      await api.post("/wards", {
        ...wardForm,
        floor: Number(wardForm.floor),
        dailyRate: Number(wardForm.dailyRate),
      });

      setWardForm({
        name: "",
        type: "general",
        floor: 1,
        description: "",
        dailyRate: 0,
      });

      setMessage("Ward created successfully.");
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not create ward.");
    }
  };

  const addBeds = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      await api.post(`/wards/${selectedWard}/beds`, {
        prefix: bedForm.prefix,
        count: Number(bedForm.count),
      });

      setMessage("Beds added successfully.");
      await loadBeds(selectedWard);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not add beds.");
    }
  };

  const changeBedStatus = async (bedId, status) => {
    setError("");
    setMessage("");

    try {
      await api.put(`/wards/beds/${bedId}`, { status });
      setMessage("Bed status updated.");
      await loadBeds(selectedWard);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Could not update bed.");
    }
  };

  const createAdmission = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      await api.post("/admissions", {
        ...admissionForm,
        doctorId: admissionForm.doctorId || undefined,
      });

      setAdmissionForm({
        patientId: "",
        bedId: "",
        doctorId: "",
        reason: "",
      });

      setMessage("Patient admitted successfully.");
      await loadData();
      await loadBeds(selectedWard);
    } catch (err) {
      setError(err.response?.data?.message || "Could not admit patient.");
    }
  };

  const dischargePatient = async (id) => {
    const notes = window.prompt("Enter discharge notes (optional):");
    if (notes === null) return;

    setError("");
    setMessage("");

    try {
      await api.post(`/admissions/${id}/discharge`, {
        dischargeNotes: notes,
      });

      setMessage("Patient discharged successfully.");
      await loadData();
      await loadBeds(selectedWard);
    } catch (err) {
      setError(err.response?.data?.message || "Could not discharge patient.");
    }
  };

  const statusClass = (status) => {
    if (status === "available") return "badge-paid";
    if (status === "occupied") return "badge-pending";
    return "badge-cancelled";
  };

  return (
    <div>
      <Alert message={error} />
      <Alert type="success" message={message} />

      {/* Overview */}
      <div className="card">
        <h3>🏥 Ward & Inpatient Overview</h3>

        {overview ? (
          <div className="stats-grid">
            <div className="stat-card">
              <h4>Total Beds</h4>
              <p>{overview.totalBeds ?? 0}</p>
            </div>
            <div className="stat-card">
              <h4>Available Beds</h4>
              <p>{overview.available ?? 0}</p>
            </div>
            <div className="stat-card">
              <h4>Occupied Beds</h4>
              <p>{overview.occupied ?? 0}</p>
            </div>
            <div className="stat-card">
              <h4>Maintenance</h4>
              <p>{overview.maintenance ?? 0}</p>
            </div>
            <div className="stat-card">
              <h4>Active Admissions</h4>
              <p>{overview.activeAdmissions ?? 0}</p>
            </div>
            <div className="stat-card">
              <h4>Occupancy Rate</h4>
              <p>{overview.occupancyRate ?? 0}%</p>
            </div>
          </div>
        ) : (
          <p>Loading overview...</p>
        )}
      </div>

      {/* Create Ward */}
      <div className="card">
        <h3>➕ Create New Ward</h3>

        <form className="form-grid" onSubmit={createWard}>
          <div>
            <label>Ward Name</label>
            <input
              value={wardForm.name}
              onChange={(e) =>
                setWardForm({ ...wardForm, name: e.target.value })
              }
              placeholder="e.g. General Ward A"
              required
            />
          </div>

          <div>
            <label>Ward Type</label>
            <select
              value={wardForm.type}
              onChange={(e) =>
                setWardForm({ ...wardForm, type: e.target.value })
              }
            >
              {[
                "general",
                "icu",
                "pediatric",
                "maternity",
                "surgical",
                "emergency",
                "private",
              ].map((type) => (
                <option key={type} value={type}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label>Floor</label>
            <input
              type="number"
              min="1"
              value={wardForm.floor}
              onChange={(e) =>
                setWardForm({ ...wardForm, floor: e.target.value })
              }
            />
          </div>

          <div>
            <label>Daily Rate (৳)</label>
            <input
              type="number"
              min="0"
              value={wardForm.dailyRate}
              onChange={(e) =>
                setWardForm({ ...wardForm, dailyRate: e.target.value })
              }
            />
          </div>

          <div className="span-2">
            <label>Description</label>
            <input
              value={wardForm.description}
              onChange={(e) =>
                setWardForm({ ...wardForm, description: e.target.value })
              }
            />
          </div>

          <button className="btn btn-primary span-2" type="submit">
            Create Ward
          </button>
        </form>
      </div>

      {/* Ward and Bed Management */}
      <div className="card">
        <h3>🛏️ Ward & Bed Management</h3>

        <label>Select Ward</label>
        <select
          value={selectedWard}
          onChange={(e) => setSelectedWard(e.target.value)}
        >
          {wards.map((ward) => (
            <option key={ward._id} value={ward._id}>
              {ward.name} ({ward.type})
            </option>
          ))}
        </select>

        {wards.length === 0 && <p>No wards created yet.</p>}

        {selectedWard && (
          <>
            <form className="form-grid" onSubmit={addBeds}>
              <div>
                <label>Bed Prefix</label>
                <input
                  value={bedForm.prefix}
                  onChange={(e) =>
                    setBedForm({ ...bedForm, prefix: e.target.value })
                  }
                  required
                />
              </div>

              <div>
                <label>Number of Beds (max 50)</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={bedForm.count}
                  onChange={(e) =>
                    setBedForm({ ...bedForm, count: e.target.value })
                  }
                  required
                />
              </div>

              <button className="btn btn-primary span-2" type="submit">
                Add Beds
              </button>
            </form>

            <h4>Bed List</h4>
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Bed</th>
                    <th>Status</th>
                    <th>Current Patient</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {beds.map((bed) => (
                    <tr key={bed._id}>
                      <td>{bed.label}</td>
                      <td>
                        <span className={`badge ${statusClass(bed.status)}`}>
                          {bed.status}
                        </span>
                      </td>
                      <td>
                        {bed.currentAdmission?.patient?.name || "—"}
                      </td>
                      <td>
                        {bed.status !== "occupied" && (
                          <button
                            className="btn-link"
                            onClick={() =>
                              changeBedStatus(
                                bed._id,
                                bed.status === "available"
                                  ? "maintenance"
                                  : "available"
                              )
                            }
                          >
                            {bed.status === "available"
                              ? "Set Maintenance"
                              : "Mark Available"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}

                  {beds.length === 0 && (
                    <tr>
                      <td colSpan={4}>No beds in this ward yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Patient Admission */}
      <div className="card">
        <h3>📝 Admit Patient</h3>

        <form className="form-grid" onSubmit={createAdmission}>
          <div>
            <label>Patient</label>
            <select
              value={admissionForm.patientId}
              onChange={(e) =>
                setAdmissionForm({
                  ...admissionForm,
                  patientId: e.target.value,
                })
              }
              required
            >
              <option value="">Select Patient</option>
              {patients.map((patient) => (
                <option key={patient._id} value={patient._id}>
                  {patient.name} ({patient.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label>Available Bed</label>
            <select
              value={admissionForm.bedId}
              onChange={(e) =>
                setAdmissionForm({
                  ...admissionForm,
                  bedId: e.target.value,
                })
              }
              required
            >
              <option value="">Select Bed</option>
              {beds
                .filter((bed) => bed.status === "available")
                .map((bed) => (
                  <option key={bed._id} value={bed._id}>
                    {bed.label}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label>Assigned Doctor (optional)</label>
            <select
              value={admissionForm.doctorId}
              onChange={(e) =>
                setAdmissionForm({
                  ...admissionForm,
                  doctorId: e.target.value,
                })
              }
            >
              <option value="">Select Doctor</option>
              {doctors.map((doctor) => (
                <option key={doctor._id} value={doctor._id}>
                  {doctor.user?.name || "Doctor"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label>Admission Reason</label>
            <input
              value={admissionForm.reason}
              onChange={(e) =>
                setAdmissionForm({
                  ...admissionForm,
                  reason: e.target.value,
                })
              }
              placeholder="Reason for admission"
            />
          </div>

          <button
            className="btn btn-primary span-2"
            type="submit"
            disabled={!selectedWard || !beds.some(
              (bed) => bed._id === admissionForm.bedId &&
                bed.status === "available"
            )}
          >
            Admit Patient
          </button>
        </form>
      </div>

      {/* Active Admissions */}
      <div className="card">
        <h3>📋 Active Admissions</h3>

        <div style={{ overflowX: "auto" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Patient</th>
                <th>Ward</th>
                <th>Bed</th>
                <th>Doctor</th>
                <th>Admitted</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {admissions.map((admission) => (
                <tr key={admission._id}>
                  <td>{admission.patient?.name || "—"}</td>
                  <td>{admission.ward?.name || "—"}</td>
                  <td>{admission.bed?.label || "—"}</td>
                  <td>{admission.doctor?.user?.name || "—"}</td>
                  <td>
                    {admission.admittedAt
                      ? new Date(admission.admittedAt).toLocaleDateString()
                      : "—"}
                  </td>
                  <td>
                    <button
                      className="btn-link danger"
                      onClick={() => dischargePatient(admission._id)}
                    >
                      Discharge
                    </button>
                  </td>
                </tr>
              ))}

              {admissions.length === 0 && (
                <tr>
                  <td colSpan={6}>No active admissions.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <button className="btn btn-secondary" onClick={loadData}>
        Refresh Ward Data
      </button>
    </div>
  );
}
