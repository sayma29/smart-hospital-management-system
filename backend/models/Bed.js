import mongoose from "mongoose";

const bedSchema = new mongoose.Schema(
  {
    ward: { type: mongoose.Schema.Types.ObjectId, ref: "Ward", required: true },
    label: { type: String, required: true, trim: true },
    status: { type: String, enum: ["available", "occupied", "maintenance"], default: "available" },
    currentAdmission: { type: mongoose.Schema.Types.ObjectId, ref: "Admission", default: null },
  },
  { timestamps: true }
);

bedSchema.index({ ward: 1, label: 1 }, { unique: true });

export default mongoose.model("Bed", bedSchema);
