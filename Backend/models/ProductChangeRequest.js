import mongoose from "mongoose";

const ProductChangeRequestSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, index: true },
    productTitle: { type: String, required: true },
    employeeId: { type: String, required: true, index: true },
    message: { type: String, required: true, maxlength: 3000 },
    proposedChanges: { type: String, default: "", maxlength: 10000 },
    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
      index: true,
    },
    reviewNote: { type: String, default: "", maxlength: 2000 },
    reviewedBy: { type: String, default: "" },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.ProductChangeRequest ||
  mongoose.model("ProductChangeRequest", ProductChangeRequestSchema);
