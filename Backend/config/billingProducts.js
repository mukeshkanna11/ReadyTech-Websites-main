// config/billingProducts.js — single source of truth for self-serve billing.
//
// Every product uses the same flow (plan → request access with GSTIN → Razorpay →
// server verification → access). To enable a product later:
//   1. add its paid plans below (independent names/prices per product),
//   2. set `enabled: true` and its product URL,
//   3. set RAZORPAY_PLAN_<PRODUCT>_<PLAN>_<TEST|LIVE> for each plan.
// No checkout, verification, webhook or dashboard code needs to change.
// Enterprise is always Contact Sales and is never listed here.
//
// Prices are monthly, in paise, and must match the pricing shown in
// Frontend/src/pages/Products.jsx and the configured Razorpay plans.

const url = (envName, fallback = "") => (process.env[envName] || fallback).trim() || null;

export const BILLING_PRODUCTS = Object.freeze({
  crm: {
    label: "ReadyTech CRM",
    enabled: true,
    productUrl: () => url("PRODUCT_URL_CRM", "https://readytech-crm.vercel.app/"),
    plans: {
      starter: { name: "CRM Starter", amountPaise: 299900 },
      professional: { name: "CRM Professional", amountPaise: 599900 },
      business: { name: "CRM Business", amountPaise: 1199900 },
    },
  },
  erp: {
    label: "ReadyTech ERP",
    enabled: true,
    productUrl: () => url("PRODUCT_URL_ERP", "https://readytech-erp.vercel.app/"),
    plans: {
      starter: { name: "ERP Starter", amountPaise: 499900 },
      professional: { name: "ERP Professional", amountPaise: 999900 },
      business: { name: "ERP Business", amountPaise: 1999900 },
    },
  },
  // Test-mode Combo launch. A separate COMBO_PRODUCTION_ENABLED flag in the
  // payment route prevents a live-key checkout until production is explicitly approved.
  combo: {
    label: "CRM + ERP Combo",
    enabled: process.env.COMBO_CHECKOUT_ENABLED === "true",
    productUrl: () => url("PRODUCT_URL_COMBO", "https://crmreadytechsolutions.in/"),
    plans: {
      starter: { name: "CRM + ERP Starter", amountPaise: 699900 },
      professional: { name: "CRM + ERP Professional", amountPaise: 1399900 },
      business: { name: "CRM + ERP Business", amountPaise: 2799900 },
    },
  },
  growth: {
    label: "ReadyTech Growth Suite",
    enabled: false,
    productUrl: () => url("PRODUCT_URL_GROWTH", "https://readytech-growth-suit.vercel.app/"),
    plans: {},
  },
});

export const PRODUCT_KEYS = Object.keys(BILLING_PRODUCTS);

/** Every paid plan key used by any product (for model validation). */
export const PLAN_KEYS = [...new Set(PRODUCT_KEYS.flatMap((p) => Object.keys(BILLING_PRODUCTS[p].plans)))];

/** Returns { product, plan } config for a purchasable product/plan, or null. */
export function getPurchasablePlan(productKey, planKey) {
  if (!Object.hasOwn(BILLING_PRODUCTS, productKey)) return null;
  const product = BILLING_PRODUCTS[productKey];
  if (!product.enabled || !Object.hasOwn(product.plans, planKey)) return null;
  return { product, plan: product.plans[planKey] };
}

/**
 * Where a customer with verified active access is sent (product login page).
 * PRODUCT_LOGIN_URL_<PRODUCT> overrides the product URL when a dedicated login
 * page exists. Only https URLs are ever returned, since the frontend redirects to it.
 */
export function getProductUrl(productKey) {
  if (!Object.hasOwn(BILLING_PRODUCTS, productKey)) return null;
  const candidate = url(`PRODUCT_LOGIN_URL_${productKey.toUpperCase()}`) || BILLING_PRODUCTS[productKey].productUrl();
  try {
    return candidate && new URL(candidate).protocol === "https:" ? candidate : null;
  } catch {
    return null;
  }
}
