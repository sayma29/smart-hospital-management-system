import mongoose from "mongoose";

const insuranceClaimSchema = new mongoose.Schema(
  {
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    policy: { type: mongoose.Schema.Types.ObjectId, ref: "InsurancePolicy", required: true },
    claimedAmount: { type: Number, required: true, min: 0 },
    approvedAmount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["approved", "partially_approved", "rejected"], required: true },
    providerReference: { type: String, default: "" },
    rejectionReason: { type: String, default: "" },
    decidedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("InsuranceClaim", insuranceClaimSchema);
