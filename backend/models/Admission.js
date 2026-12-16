import mongoose from "mongoose";

const admissionSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor" },
    ward: { type: mongoose.Schema.Types.ObjectId, ref: "Ward", required: true },
    bed: { type: mongoose.Schema.Types.ObjectId, ref: "Bed", required: true },
    reason: { type: String, default: "" },
    status: { type: String, enum: ["admitted", "discharged"], default: "admitted" },
    admittedAt: { type: Date, default: Date.now },
    dischargedAt: { type: Date },
    dischargeNotes: { type: String, default: "" },
    admittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice" },
  },
  { timestamps: true }
);

export default mongoose.model("Admission", admissionSchema);
