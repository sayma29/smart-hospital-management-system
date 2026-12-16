import express from "express";
import mongoose from "mongoose";
import Admission from "../models/Admission.js";
import Bed from "../models/Bed.js";
import Ward from "../models/Ward.js";
import Doctor from "../models/Doctor.js";
import User from "../models/User.js";
import Invoice from "../models/Invoice.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();
const STAFF = ["admin", "receptionist", "doctor"];

const populateAll = [
  { path: "patient", select: "name email phone" },
  { path: "ward", select: "name type dailyRate" },
  { path: "bed", select: "label" },
  { path: "doctor", populate: { path: "user", select: "name" } },
];

// POST /api/admissions   admit a patient to a bed
router.post("/", protect, authorize(...STAFF), async (req, res) => {
  try {
    const { patientId, bedId, doctorId, reason } = req.body;
    if (!patientId || !bedId) return res.status(400).json({ message: "patientId and bedId are required" });
    if (!mongoose.isValidObjectId(patientId) || !mongoose.isValidObjectId(bedId)) {
      return res.status(400).json({ message: "Invalid patient or bed" });
    }

    const patient = await User.findOne({ _id: patientId, role: "patient" });
    if (!patient) return res.status(404).json({ message: "Patient not found" });

    const already = await Admission.findOne({ patient: patient._id, status: "admitted" });
    if (already) return res.status(409).json({ message: "This patient is already admitted" });

    let attending = doctorId;
    if (!attending && req.user.role === "doctor") {
      const profile = await Doctor.findOne({ user: req.user._id });
      attending = profile?._id;
    }
    if (attending && !mongoose.isValidObjectId(attending)) return res.status(400).json({ message: "Invalid doctor" });

    const bed = await Bed.findOneAndUpdate({ _id: bedId, status: "available" }, { status: "occupied" }, { new: true });
    if (!bed) return res.status(409).json({ message: "This bed is not available" });

    try {
      const admission = await Admission.create({
        patient: patient._id,
        doctor: attending || undefined,
        ward: bed.ward,
        bed: bed._id,
        reason,
        admittedBy: req.user._id,
      });
      bed.currentAdmission = admission._id;
      await bed.save();
      const populated = await Admission.findById(admission._id).populate(populateAll);
      res.status(201).json(populated);
    } catch (err) {
      await Bed.findByIdAndUpdate(bed._id, { status: "available", currentAdmission: null });
      throw err;
    }
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/admissions/mine   a patient's own admissions
router.get("/mine", protect, authorize("patient"), async (req, res) => {
  try {
    const admissions = await Admission.find({ patient: req.user._id }).populate(populateAll).sort({ admittedAt: -1 });
    res.json(admissions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/admissions?status=admitted|discharged
router.get("/", protect, authorize(...STAFF), async (req, res) => {
  try {
    const filter = {};
    if (["admitted", "discharged"].includes(req.query.status)) filter.status = req.query.status;
    const admissions = await Admission.find(filter).populate(populateAll).sort({ admittedAt: -1 });
    res.json(admissions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/admissions/:id/discharge   frees the bed and bills the stay
router.post("/:id/discharge", protect, authorize(...STAFF), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Admission not found" });
    const admission = await Admission.findById(req.params.id);
    if (!admission) return res.status(404).json({ message: "Admission not found" });
    if (admission.status !== "admitted") return res.status(409).json({ message: "Patient is already discharged" });

    const ward = await Ward.findById(admission.ward);
    const bed = await Bed.findById(admission.bed);

    const now = new Date();
    const days = Math.max(1, Math.ceil((now.getTime() - admission.admittedAt.getTime()) / 86400000));
    const amount = days * (ward?.dailyRate || 0);

    let invoice = null;
    if (amount > 0) {
      invoice = await Invoice.create({
        patient: admission.patient,
        doctor: admission.doctor,
        admission: admission._id,
        amount,
        description: `Inpatient stay - ${ward?.name || "ward"}, bed ${bed?.label || ""} (${days} day${days > 1 ? "s" : ""})`,
      });
    }

    admission.status = "discharged";
    admission.dischargedAt = now;
    admission.dischargeNotes = req.body.notes || "";
    if (invoice) admission.invoice = invoice._id;
    await admission.save();

    if (bed) {
      bed.status = "available";
      bed.currentAdmission = null;
      await bed.save();
    }

    const populated = await Admission.findById(admission._id).populate(populateAll);
    res.json({ admission: populated, invoice });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
