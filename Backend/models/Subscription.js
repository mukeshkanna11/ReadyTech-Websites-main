
import mongoose from "mongoose";
import { PLAN_KEYS, PRODUCT_KEYS } from "../config/billingProducts.js";
import { isValidGstin, normalizeGstin } from "../utils/gstin.js";

// Products and paid plan keys come from config/billingProducts.js, so new
// products can be enabled without changing this model.
// Enterprise subscriptions must use Contact Sales.
export const PRODUCTS = PRODUCT_KEYS;

export const PAID_TIERS = PLAN_KEYS;

export const SUBSCRIPTION_STATUSES = [
  "created",
  "authenticated",
  "active",
  "pending",
  "halted",
  "paused",
  "cancelled",
  "completed",
  "expired",
];

export const PAYMENT_STATUSES = [
  "none",
  "created",
  "authorized",
  "captured",
  "failed",
  "refunded",
];

export const SUBSCRIPTION_ENVIRONMENTS = [
  "test",
  "live",
];

const subscriptionSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },

    product: {
      type: String,
      enum: PRODUCTS,
      required: true,
      lowercase: true,
      trim: true,
    },

    tier: {
      type: String,
      enum: PAID_TIERS,
      required: true,
      lowercase: true,
      trim: true,
    },

    // Billing details captured on the Request Access form (GST invoice).
    gstin: {
      type: String,
      required: true,
      set: normalizeGstin,
      validate: { validator: isValidGstin, message: "Invalid GSTIN" },
    },

    billingCompany: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    billingPhone: {
      type: String,
      trim: true,
      maxlength: 20,
    },

    // Separates Razorpay test subscriptions from live subscriptions.
    environment: {
      type: String,
      enum: SUBSCRIPTION_ENVIRONMENTS,
      required: true,
      index: true,
    },

    // Razorpay references
    razorpayPlanId: {
      type: String,
      required: true,
      trim: true,
    },

    // One Razorpay subscription maps to only one local record.
    razorpaySubscriptionId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },

    razorpayCustomerId: {
      type: String,
      trim: true,
    },

    // Subscription lifecycle
    status: {
      type: String,
      enum: SUBSCRIPTION_STATUSES,
      default: "created",
      index: true,
    },

    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "none",
    },

    lastPaymentId: {
      type: String,
      trim: true,
    },

    lastPaymentAt: {
      type: Date,
    },

    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "amountPaise must be an integer",
      },
    },

    currency: {
      type: String,
      default: "INR",
      uppercase: true,
      trim: true,
    },

    // Product access is disabled until trusted server-side
    // payment verification or authoritative Razorpay confirmation.
    accessActive: {
      type: Boolean,
      default: false,
      index: true,
    },

    localTest: {
      type: Boolean,
      default: false,
      index: true,
    },

    currentStart: Date,
    currentEnd: Date,
    chargeAt: Date,
    cancelledAt: Date,
    endedAt: Date,

    // Webhook ordering and replay tracking.
    lastEventAt: Date,

    lastEventId: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: "billing_subscriptions",
  }
);

// Customer-scoped subscription queries.
subscriptionSchema.index({
  customer: 1,
  product: 1,
  status: 1,
});

subscriptionSchema.index({
  customer: 1,
  environment: 1,
});

// Payment lookup.
subscriptionSchema.index(
  { lastPaymentId: 1 },
  { sparse: true }
);

// Always restrict subscription queries to authenticated customer.
subscriptionSchema.statics.forCustomer = function (
  customerId,
  filter = {}
) {
  if (!customerId) {
    throw new Error("customerId is required");
  }

  return this.find({
    ...filter,
    customer: customerId,
  });
};

export default mongoose.model(
  "Subscription",
  subscriptionSchema
);

