// middleware/customerAuth.js — SaaS customer authentication.
// Separate from staff auth: customer tokens use their own secret, issuer and
// audience, so they are rejected by staff middleware and vice versa.
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Customer from "../models/Customer.js";

export const CUSTOMER_JWT_ISSUER = "readytech-website";
export const CUSTOMER_JWT_AUDIENCE = "readytech-customer";
const MIN_SECRET_LENGTH = 32;

/** Returns the customer JWT secret, or null if missing, too short or reused from staff auth. */
export function getCustomerJwtSecret() {
  const secret = process.env.CUSTOMER_JWT_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) return null;
  if (secret === process.env.JWT_SECRET) return null;
  return secret;
}

export function signCustomerToken(customer) {
  const secret = getCustomerJwtSecret();
  if (!secret) throw new Error("CUSTOMER_JWT_SECRET is not configured");

  return jwt.sign({ typ: "customer", tv: customer.tokenVersion ?? 0 }, secret, {
    subject: String(customer._id),
    issuer: CUSTOMER_JWT_ISSUER,
    audience: CUSTOMER_JWT_AUDIENCE,
    algorithm: "HS256",
    expiresIn: process.env.CUSTOMER_JWT_EXPIRES_IN || "1d",
  });
}

const unauthorized = (res) =>
  res.status(401).json({ success: false, msg: "Please log in to continue." });

/** Requires a valid customer token; attaches the customer document as req.customer. */
export async function requireCustomer(req, res, next) {
  const secret = getCustomerJwtSecret();
  if (!secret) {
    return res.status(503).json({ success: false, msg: "Customer accounts are not available right now." });
  }

  const [scheme, token] = (req.headers.authorization || "").split(" ");
  if (scheme !== "Bearer" || !token) return unauthorized(res);

  let payload;
  try {
    payload = jwt.verify(token, secret, {
      algorithms: ["HS256"],
      issuer: CUSTOMER_JWT_ISSUER,
      audience: CUSTOMER_JWT_AUDIENCE,
    });
  } catch {
    return unauthorized(res);
  }

  if (payload.typ !== "customer" || !mongoose.isValidObjectId(payload.sub)) {
    return unauthorized(res);
  }

  try {
    const customer = await Customer.findById(payload.sub);
    if (!customer || customer.status !== "active" || customer.tokenVersion !== payload.tv) {
      return unauthorized(res);
    }

    req.customer = customer;
    next();
  } catch (err) {
    console.error("CUSTOMER AUTH ERROR:", err.message);
    res.status(500).json({ success: false, msg: "Server error" });
  }
}
