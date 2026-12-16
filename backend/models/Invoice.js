import mongoose from "mongoose";

const invoiceSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    doctor: { type: mongoose.Schema.Types.ObjectId, ref: "Doctor" },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: "Appointment" },
    admission: { type: mongoose.Schema.Types.ObjectId, ref: "Admission" },
    amount: { type: Number, required: true, min: 0 },
    insuranceCovered: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["unpaid", "pending_confirmation", "paid"], default: "unpaid" },
    paymentMethod: { type: String, enum: ["", "stripe", "cash", "insurance"], default: "" },
    paidAt: { type: Date },
    stripeSessionId: { type: String, default: "" },
    stripePaymentIntentId: { type: String, default: "" },
    description: { type: String, default: "Consultation fee" },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

invoiceSchema.virtual("amountDue").get(function () {
  return Math.max(0, (this.amount || 0) - (this.insuranceCovered || 0));
});

export default mongoose.model("Invoice", invoiceSchema);
