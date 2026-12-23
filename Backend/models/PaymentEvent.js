
import mongoose from "mongoose";

export const PAYMENT_EVENT_STATUSES = [
  "received",
  "processed",
  "ignored",
  "failed",
];

const paymentEventSchema = new mongoose.Schema(
  {
    // Razorpay webhook event ID.
    // Unique index prevents duplicate event records.
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    event: {
      type: String,
      required: true,
      trim: true,
    },

    razorpaySubscriptionId: {
      type: String,
      trim: true,
      index: true,
    },

    razorpayPaymentId: {
      type: String,
      trim: true,
      index: true,
    },

    subscription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subscription",
      default: null,
      index: true,
    },

    // Verified webhook payload.
    // Hidden from normal Mongoose queries.
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      select: false,
    },

    status: {
      type: String,
      enum: PAYMENT_EVENT_STATUSES,
      default: "received",
      index: true,
    },

    error: {
      type: String,
      maxlength: 1000,
    },

    receivedAt: {
      type: Date,
      default: Date.now,
    },

    processedAt: Date,

    retryCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: "billing_payment_events",
  }
);

// Webhook event lookup.
paymentEventSchema.index({
  razorpaySubscriptionId: 1,
  receivedAt: -1,
});

// Pending / failed event recovery.
paymentEventSchema.index({
  status: 1,
  receivedAt: 1,
});

export default mongoose.model(
  "PaymentEvent",
  paymentEventSchema
);
        