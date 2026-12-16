import mongoose from "mongoose";

const wardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    type: {
      type: String,
      enum: ["general", "icu", "pediatric", "maternity", "surgical", "emergency", "private"],
      default: "general",
    },
    floor: { type: Number, default: 1 },
    description: { type: String, default: "" },
    dailyRate: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export default mongoose.model("Ward", wardSchema);
