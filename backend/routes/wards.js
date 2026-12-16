import express from "express";
import mongoose from "mongoose";
import Ward from "../models/Ward.js";
import Bed from "../models/Bed.js";
import Admission from "../models/Admission.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();
const STAFF = ["admin", "receptionist", "doctor"];

const badId = (id) => !mongoose.isValidObjectId(id);

function countsFor(beds) {
  const counts = { total: 0, available: 0, occupied: 0, maintenance: 0 };
  for (const bed of beds) {
    counts.total += 1;
    counts[bed.status] += 1;
  }
  return counts;
}

// GET /api/wards/overview  hospital-wide bed occupancy
router.get("/overview", protect, authorize(...STAFF), async (req, res) => {
  try {
    const beds = await Bed.find().select("status");
    const counts = countsFor(beds);
    const activeAdmissions = await Admission.countDocuments({ status: "admitted" });
    res.json({
      totalBeds: counts.total,
      available: counts.available,
      occupied: counts.occupied,
      maintenance: counts.maintenance,
      occupancyRate: counts.total ? Math.round((counts.occupied / counts.total) * 100) : 0,
      activeAdmissions,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/wards
router.get("/", protect, authorize(...STAFF), async (req, res) => {
  try {
    const [wards, beds] = await Promise.all([Ward.find().sort({ name: 1 }), Bed.find().select("ward status")]);
    const result = wards.map((ward) => {
      const own = beds.filter((b) => String(b.ward) === String(ward._id));
      return { ...ward.toObject(), bedCounts: countsFor(own) };
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/wards
router.post("/", protect, authorize("admin"), async (req, res) => {
  try {
    const { name, type, floor, description, dailyRate } = req.body;
    if (!name) return res.status(400).json({ message: "Ward name is required" });
    const ward = await Ward.create({ name, type, floor, description, dailyRate });
    res.status(201).json(ward);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "A ward with this name already exists" });
    if (err.name === "ValidationError") return res.status(400).json({ message: err.message });
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/wards/beds/:bedId  mark a bed available or under maintenance
router.put("/beds/:bedId", protect, authorize("admin"), async (req, res) => {
  try {
    if (badId(req.params.bedId)) return res.status(404).json({ message: "Bed not found" });
    const { status } = req.body;
    if (!["available", "maintenance"].includes(status)) {
      return res.status(400).json({ message: "status must be available or maintenance" });
    }
    const bed = await Bed.findById(req.params.bedId);
    if (!bed) return res.status(404).json({ message: "Bed not found" });
    if (bed.status === "occupied") return res.status(409).json({ message: "An occupied bed cannot be changed" });
    bed.status = status;
    await bed.save();
    res.json(bed);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/wards/beds/:bedId
router.delete("/beds/:bedId", protect, authorize("admin"), async (req, res) => {
  try {
    if (badId(req.params.bedId)) return res.status(404).json({ message: "Bed not found" });
    const bed = await Bed.findById(req.params.bedId);
    if (!bed) return res.status(404).json({ message: "Bed not found" });
    if (bed.status === "occupied") return res.status(409).json({ message: "An occupied bed cannot be removed" });
    await bed.deleteOne();
    res.json({ message: "Bed removed" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/wards/:id
router.put("/:id", protect, authorize("admin"), async (req, res) => {
  try {
    if (badId(req.params.id)) return res.status(404).json({ message: "Ward not found" });
    const ward = await Ward.findById(req.params.id);
    if (!ward) return res.status(404).json({ message: "Ward not found" });
    for (const field of ["name", "type", "floor", "description", "dailyRate"]) {
      if (req.body[field] !== undefined) ward[field] = req.body[field];
    }
    await ward.save();
    res.json(ward);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "A ward with this name already exists" });
    if (err.name === "ValidationError") return res.status(400).json({ message: err.message });
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/wards/:id
router.delete("/:id", protect, authorize("admin"), async (req, res) => {
  try {
    if (badId(req.params.id)) return res.status(404).json({ message: "Ward not found" });
    const ward = await Ward.findById(req.params.id);
    if (!ward) return res.status(404).json({ message: "Ward not found" });
    const occupied = await Bed.countDocuments({ ward: ward._id, status: "occupied" });
    if (occupied > 0) return res.status(409).json({ message: "Discharge all patients before deleting this ward" });
    await Bed.deleteMany({ ward: ward._id });
    await ward.deleteOne();
    res.json({ message: "Ward removed" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/wards/:id/beds
router.get("/:id/beds", protect, authorize(...STAFF), async (req, res) => {
  try {
    if (badId(req.params.id)) return res.status(404).json({ message: "Ward not found" });
    const beds = await Bed.find({ ward: req.params.id })
      .populate({ path: "currentAdmission", populate: { path: "patient", select: "name" } })
      .sort({ label: 1 });
    res.json(beds);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/wards/:id/beds   body: { label } or { count, prefix }
router.post("/:id/beds", protect, authorize("admin"), async (req, res) => {
  try {
    if (badId(req.params.id)) return res.status(404).json({ message: "Ward not found" });
    const ward = await Ward.findById(req.params.id);
    if (!ward) return res.status(404).json({ message: "Ward not found" });

    const { label, count, prefix } = req.body;
    const existing = await Bed.find({ ward: ward._id }).select("label");
    const taken = new Set(existing.map((b) => b.label));

    const labels = [];
    if (label) {
      labels.push(String(label).trim());
    } else if (Number(count) > 0) {
      const total = Math.min(Number(count), 50);
      const base = String(prefix || "B").trim();
      let n = existing.length;
      while (labels.length < total) {
        n += 1;
        const candidate = `${base}${String(n).padStart(2, "0")}`;
        if (!taken.has(candidate)) labels.push(candidate);
      }
    } else {
      return res.status(400).json({ message: "Provide a bed label, or a count to create several beds" });
    }

    if (labels.some((l) => taken.has(l))) {
      return res.status(409).json({ message: "A bed with this label already exists in the ward" });
    }

    const beds = await Bed.insertMany(labels.map((l) => ({ ward: ward._id, label: l })));
    res.status(201).json(beds);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "A bed with this label already exists in the ward" });
    res.status(500).json({ message: err.message });
  }
});

export default router;
