import mongoose from "mongoose";

const schema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  name: { type: String, required: true, maxlength: 100 },
  phone: { type: String, maxlength: 20 },
  company: { type: String, maxlength: 150 },
  codeHash: { type: String, required: true, select: false },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date, default: null },
}, { timestamps: true, collection: "customer_email_otps" });

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ email: 1, createdAt: -1 });

export default mongoose.model("CustomerEmailOtp", schema);
