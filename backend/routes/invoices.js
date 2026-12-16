import express from "express";
import Invoice from "../models/Invoice.js";
import { protect, authorize } from "../middleware/auth.js";

const router = express.Router();

const populateDoctor = { path: "doctor", populate: { path: "user", select: "name" } };

router.get("/mine", protect, authorize("patient"), async (req, res) => {
  try {
    const invoices = await Invoice.find({ patient: req.user._id }).populate(populateDoctor).sort({ createdAt: -1 });
    res.json(invoices);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get("/", protect, authorize("admin"), async (req, res) => {
  try {
    const invoices = await Invoice.find()
      .populate("patient", "name email")
      .populate(populateDoctor)
      .sort({ createdAt: -1 });
    res.json(invoices);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET /api/invoices/:id  (owner or admin) used by the payment result page
router.get("/:id", protect, authorize("patient", "admin"), async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id).populate(populateDoctor);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (req.user.role === "patient" && String(invoice.patient) !== String(req.user._id)) {
      return res.status(403).json({ message: "You can only view your own invoices" });
    }
    res.json(invoice);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/invoices/:id/confirm  admin records a cash payment taken at the front desk
router.put("/:id/confirm", protect, authorize("admin"), async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (invoice.status === "paid") return res.status(400).json({ message: "Invoice is already paid" });
    invoice.status = "paid";
    invoice.paymentMethod = "cash";
    invoice.paidAt = new Date();
    await invoice.save();
    res.json(invoice);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// PUT /api/invoices/:id/unpay  admin corrects a cash entry made by mistake
router.put("/:id/unpay", protect, authorize("admin"), async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (invoice.paymentMethod === "stripe") {
      return res.status(400).json({ message: "Card payments must be refunded from the Stripe dashboard" });
    }
    if (invoice.paymentMethod === "insurance") {
      return res.status(400).json({ message: "Insurance-settled invoices cannot be reverted here" });
    }
    invoice.status = "unpaid";
    invoice.paymentMethod = "";
    invoice.paidAt = undefined;
    await invoice.save();
    res.json(invoice);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

export default router;
