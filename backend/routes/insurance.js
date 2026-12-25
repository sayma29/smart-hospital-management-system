import express from "express";
import mongoose from "mongoose";
import InsurancePolicy from "../models/InsurancePolicy.js";
import InsuranceClaim from "../models/InsuranceClaim.js";
import Invoice from "../models/Invoice.js";
import User from "../models/User.js";
import { protect, authorize } from "../middleware/auth.js";
import { listProviders, verifyPolicy, submitClaim } from "../services/insurance/providers.js";

const router = express.Router();
const STAFF = ["admin", "receptionist"];

function ownsOrStaff(user, patientId) {
  return STAFF.includes(user.role) || String(patientId) === String(user._id);
}

// GET /api/insurance/providers
router.get("/providers", protect, (req, res) => {
  res.json(listProviders());
});

// POST /api/insurance/policies   verifies the policy with the provider before saving it
router.post("/policies", protect, authorize("patient", ...STAFF), async (req, res) => {
  try {
    const { providerCode, policyNumber, holderName } = req.body;
    if (!providerCode || !policyNumber || !holderName) {
      return res.status(400).json({ message: "providerCode, policyNumber and holderName are required" });
    }

    let patientId = req.user._id;
    if (req.user.role !== "patient") {
      if (!req.body.patientId || !mongoose.isValidObjectId(req.body.patientId)) {
        return res.status(400).json({ message: "patientId is required when adding a policy for a patient" });
      }
      const patient = await User.findOne({ _id: req.body.patientId, role: "patient" });
      if (!patient) return res.status(404).json({ message: "Patient not found" });
      patientId = patient._id;
    }

    const check = await verifyPolicy({ providerCode, policyNumber, holderName });
    if (!check.valid) return res.status(422).json({ message: check.reason });

    const duplicate = await InsurancePolicy.findOne({
      providerCode: String(providerCode).toUpperCase(),
      policyNumber: String(policyNumber).toUpperCase(),
    });
    if (duplicate) return res.status(409).json({ message: "This policy is already registered" });

    const policy = await InsurancePolicy.create({
      patient: patientId,
      providerCode,
      providerName: check.providerName,
      policyNumber,
      holderName,
      coveragePercent: check.coveragePercent,
      annualLimit: check.annualLimit,
      validUntil: check.validUntil,
      status: check.status,
      verifiedAt: new Date(),
    });
    res.status(201).json(policy);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "This policy is already registered" });
    res.status(500).json({ message: err.message });
  }
});

// GET /api/insurance/policies/mine
router.get("/policies/mine", protect, authorize("patient"), async (req, res) => {
  try {
    res.json(await InsurancePolicy.find({ patient: req.user._id }).sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/insurance/policies?patientId=...   staff lookup
router.get("/policies", protect, authorize(...STAFF), async (req, res) => {
  try {
    const filter = {};
    if (req.query.patientId && mongoose.isValidObjectId(req.query.patientId)) filter.patient = req.query.patientId;
    res.json(await InsurancePolicy.find(filter).populate("patient", "name email").sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// DELETE /api/insurance/policies/:id
router.delete("/policies/:id", protect, authorize("patient", ...STAFF), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Policy not found" });
    const policy = await InsurancePolicy.findById(req.params.id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });
    if (!ownsOrStaff(req.user, policy.patient)) return res.status(403).json({ message: "Not allowed" });
    await policy.deleteOne();
    res.json({ message: "Policy removed" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

async function loadClaimContext(req) {
  const { invoiceId, policyId } = req.body;
  if (!invoiceId || !policyId || !mongoose.isValidObjectId(invoiceId) || !mongoose.isValidObjectId(policyId)) {
    return { error: { code: 400, message: "invoiceId and policyId are required" } };
  }
  const [invoice, policy] = await Promise.all([Invoice.findById(invoiceId), InsurancePolicy.findById(policyId)]);
  if (!invoice) return { error: { code: 404, message: "Invoice not found" } };
  if (!policy) return { error: { code: 404, message: "Policy not found" } };
  if (!ownsOrStaff(req.user, invoice.patient) || String(policy.patient) !== String(invoice.patient)) {
    return { error: { code: 403, message: "The invoice and policy must belong to you" } };
  }
  if (invoice.status === "paid") return { error: { code: 400, message: "This invoice is already paid" } };
  if (invoice.amountDue <= 0) return { error: { code: 400, message: "Nothing is due on this invoice" } };
  return { invoice, policy };
}

// POST /api/insurance/claims/verify   eligibility check, nothing is saved
router.post("/claims/verify", protect, authorize("patient", ...STAFF), async (req, res) => {
  try {
    const ctx = await loadClaimContext(req);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });
    const { invoice, policy } = ctx;

    const check = await verifyPolicy({
      providerCode: policy.providerCode,
      policyNumber: policy.policyNumber,
      holderName: policy.holderName,
    });
    if (!check.valid) return res.json({ eligible: false, reason: check.reason });

    const due = invoice.amountDue;
    const remainingLimit = Math.max(0, check.annualLimit - policy.usedAmount);
    const estimatedCoverage = Math.min(Math.round((due * check.coveragePercent) / 100), remainingLimit);
    if (estimatedCoverage <= 0) return res.json({ eligible: false, reason: "Annual coverage limit reached" });

    res.json({
      eligible: true,
      providerName: check.providerName,
      coveragePercent: check.coveragePercent,
      remainingLimit,
      amountDue: due,
      estimatedCoverage,
      estimatedPatientPayable: due - estimatedCoverage,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/insurance/claims   submits the claim to the provider and applies the decision to the invoice
router.post("/claims", protect, authorize("patient", ...STAFF), async (req, res) => {
  try {
    const ctx = await loadClaimContext(req);
    if (ctx.error) return res.status(ctx.error.code).json({ message: ctx.error.message });
    const { invoice, policy } = ctx;

    const existing = await InsuranceClaim.findOne({ invoice: invoice._id, status: { $ne: "rejected" } });
    if (existing) return res.status(409).json({ message: "This invoice already has an insurance claim" });

    const due = invoice.amountDue;
    const decision = await submitClaim({
      providerCode: policy.providerCode,
      policyNumber: policy.policyNumber,
      holderName: policy.holderName,
      amount: due,
      alreadyUsed: policy.usedAmount,
      reference: String(invoice._id).slice(-8).toUpperCase(),
    });

    const approved = decision.decision === "approved" ? decision.approvedAmount : 0;
    const status = approved <= 0 ? "rejected" : approved < due ? "partially_approved" : "approved";

    const claim = await InsuranceClaim.create({
      invoice: invoice._id,
      patient: invoice.patient,
      policy: policy._id,
      claimedAmount: due,
      approvedAmount: approved,
      status,
      providerReference: decision.providerReference,
      rejectionReason: status === "rejected" ? decision.reason : "",
    });

    if (approved > 0) {
      invoice.insuranceCovered = (invoice.insuranceCovered || 0) + approved;
      if (invoice.amountDue <= 0) {
        invoice.status = "paid";
        invoice.paymentMethod = "insurance";
        invoice.paidAt = new Date();
      }
      await invoice.save();
      policy.usedAmount += approved;
      await policy.save();
    }

    res.status(201).json({ claim, invoice });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/insurance/claims/mine
router.get("/claims/mine", protect, authorize("patient"), async (req, res) => {
  try {
    const claims = await InsuranceClaim.find({ patient: req.user._id })
      .populate("policy", "providerName policyNumber")
      .populate("invoice", "description amount")
      .sort({ createdAt: -1 });
    res.json(claims);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/insurance/claims   staff overview
router.get("/claims", protect, authorize(...STAFF), async (req, res) => {
  try {
    const claims = await InsuranceClaim.find()
      .populate("patient", "name")
      .populate("policy", "providerName policyNumber")
      .populate("invoice", "description amount")
      .sort({ createdAt: -1 });
    res.json(claims);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
