import mongoose from "mongoose";

// SaaS customers (CRM / ERP / Combo subscribers).
// Deliberately separate from the staff `User` model and stored in its own
// collection so it can never collide with staff accounts or product-app data.

export const CUSTOMER_STATUSES = ["active", "disabled"];

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    // bcrypt hash only — never returned by queries unless explicitly selected
    passwordHash: { type: String, required: false, select: false },
    phone: { type: String, trim: true, maxlength: 20 },
    company: { type: String, trim: true, maxlength: 150 },
    status: { type: String, enum: CUSTOMER_STATUSES, default: "active" },
    // increment to invalidate every token already issued to this customer
    tokenVersion: { type: Number, default: 0, min: 0 },
    lastLoginAt: { type: Date },
    // filled in when the Razorpay customer is created (Phase 2)
    razorpayCustomerId: { type: String, trim: true, unique: true, sparse: true },
  },
  { timestamps: true, collection: "website_customers" }
);

customerSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    company: this.company,
    createdAt: this.createdAt,
  };
};

export default mongoose.model("Customer", customerSchema);
