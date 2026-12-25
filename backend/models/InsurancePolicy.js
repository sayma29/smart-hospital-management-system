import mongoose from "mongoose";

const insurancePolicySchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    providerCode: { type: String, required: true, uppercase: true, trim: true },
    providerName: { type: String, default: "" },
    policyNumber: { type: String, required: true, uppercase: true, trim: true },
    holderName: { type: String, required: true, trim: true },
    coveragePercent: { type: Number, required: true, min: 0, max: 100 },
    annualLimit: { type: Number, required: true, min: 0 },
    usedAmount: { type: Number, default: 0, min: 0 },
    validUntil: { type: Date },
    status: { type: String, enum: ["active", "expired", "suspended"], default: "active" },
    verifiedAt: { type: Date },
  },
  { timestamps: true }
);

insurancePolicySchema.index({ providerCode: 1, policyNumber: 1 }, { unique: true });

export default mongoose.model("InsurancePolicy", insurancePolicySchema);
