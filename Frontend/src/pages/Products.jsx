import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { Helmet } from "react-helmet-async";
import SubscriptionCheckout from "../components/SubscriptionCheckout";

import {
  FaArrowRight,
  FaCheckCircle,
  FaChartLine,
  FaUsers,
  FaFileInvoiceDollar,
  FaBoxes,
  FaShoppingCart,
  FaHandshake,
  FaShieldAlt,
  FaCloud,
  FaRocket,
  FaLayerGroup,
  FaCogs,
  FaGlobe,
  FaHeadset,
  FaChartPie,
  FaUserTie,
  FaCalendarCheck,
  FaMoneyBillWave,
  FaBullseye,
  FaTimes,
  FaRobot,
  FaStar,
  FaArrowLeft,
  FaChevronDown,
  FaTag,
} from "react-icons/fa";
                 
/* =========================================================
   PRODUCT LINKS
   Replace these with your actual deployed product URLs
========================================================= */

/* =========================================================
   PRODUCT LINKS
========================================================= */

const SUBSCRIPTION_ACCESS_PATH = "/my-subscriptions";

const CRM_PRODUCT_URL = "https://readytech-crm.vercel.app/";
const ERP_PRODUCT_URL = "https://readytech-erp.vercel.app/";
const GROWTH_PRODUCT_URL = "https://readytech-growth-suit.vercel.app/";
const COMBO_PRODUCT_URL = "https://crmreadytechsolutions.in/";

// Paid product access URLs
const PRODUCT_URLS = {
  crm: CRM_PRODUCT_URL,
  erp: ERP_PRODUCT_URL,
  combo: COMBO_PRODUCT_URL,
  growth: GROWTH_PRODUCT_URL,
};

/* =========================================================
   PRICING PLANS
   Each product with a `pricing` config gets a Plan Details modal.
   Comparison values: true = ✓, null = —, string = shown as-is.
========================================================= */

const API_BASE_URL =
  import.meta.env.MODE === "development"
    ? "http://localhost:5000/api"
    : "https://readytech-websites.onrender.com/api";


/* ---------- ERP + CRM Combo ---------- */

const COMBO_LIMITS = [
  { key: "users", label: "Users", icon: <FaUsers /> },
  { key: "companies", label: "Companies / Branches", icon: <FaGlobe /> },
  { key: "warehouses", label: "ERP Warehouses", icon: <FaBoxes /> },
  { key: "pipelines", label: "CRM Sales Pipelines", icon: <FaChartLine /> },
  { key: "ai", label: "AI Points / month", icon: <FaRobot /> },
];

// Customer-facing plan configuration only.
const COMBO_PLANS = [
  {
    id: "starter",
    billingPlan: "starter",
    name: "Starter",
    price: "₹6,999",
    period: "/month",
    savings: {
      normal: "₹7,998",
      amount: "₹999",
      percent: "12.5%",
    },
    limits: {
      users: "5",
      companies: "1",
      warehouses: "1",
      pipelines: "1",
      ai: "150",
    },
    ai: "150 AI Points / month",
    aiNote:
      "ERP/CRM assistant, document summaries, email drafting and basic lead assistance.",
    perks: [
      "Core ERP + CRM modules",
      "Email support",
      "Mobile Application access",
    ],
  },
  {
    id: "professional",
    billingPlan: "professional",
    name: "Professional",
    price: "₹13,999",
    period: "/month",
    popular: true,
    badge: "Recommended",
    savings: {
      normal: "₹15,998",
      amount: "₹1,999",
      percent: "12.5%",
    },
    limits: {
      users: "15",
      companies: "3",
      warehouses: "3",
      pipelines: "3",
      ai: "500",
    },
    ai: "500 AI Points / month",
    aiNote:
      "Lead qualification, reports, customer insights and workflow assistance.",
    perks: [
      "Core ERP + CRM modules",
      "Email + Chat support",
      "Standard SLA",
      "Mobile Application access",
    ],
  },
  {
    id: "business",
    billingPlan: "business",
    name: "Business",
    price: "₹27,999",
    period: "/month",
    savings: {
      normal: "₹31,998",
      amount: "₹3,999",
      percent: "12.5%",
    },
    limits: {
      users: "50",
      companies: "10",
      warehouses: "10",
      pipelines: "10",
      ai: "1,200",
    },
    ai: "1,200 AI Points / month",
    aiNote:
      "Predictive insights, forecasting, advanced automation and business analysis.",
    perks: [
      "Core ERP + CRM modules",
      "Priority support",
      "Priority SLA",
      "Mobile Application access",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "Custom",
    period: "",
    limits: {
      users: "Custom",
      companies: "Unlimited",
      warehouses: "Unlimited",
      pipelines: "Unlimited",
      ai: "Custom",
    },
    ai: "Custom AI Points",
    aiNote:
      "Full ERP + CRM AI suite with customized allowances and enterprise capabilities.",
    perks: [
      "Core ERP + CRM modules",
      "Dedicated support",
      "Custom SLA",
    ],
  },
];

/* ---------- ERP + CRM Pricing Comparison ---------- */

const COMBO_PRICE_COMPARISON = {
  columns: [
    "ERP",
    "CRM",
    "Normal Total",
    "Combo Price",
    "You Save",
    "Discount",
  ],
  rows: [
    {
      plan: "Starter",
      values: [
        "₹4,999",
        "₹2,999",
        "₹7,998",
        "₹6,999",
        "₹999",
        "12.5%",
      ],
    },
    {
      plan: "Professional",
      values: [
        "₹9,999",
        "₹5,999",
        "₹15,998",
        "₹13,999",
        "₹1,999",
        "12.5%",
      ],
    },
    {
      plan: "Business",
      values: [
        "₹19,999",
        "₹11,999",
        "₹31,998",
        "₹27,999",
        "₹3,999",
        "12.5%",
      ],
    },
    {
      plan: "Enterprise",
      values: [
        "Custom",
        "Custom",
        "Custom",
        "Custom",
        "Custom",
        "Custom",
      ],
    },
  ],
};

/* ---------- AI Allocation Plans ---------- */

const COMBO_AI_PLANS = {
  columns: [
    "Monthly Price",
    "AI Points",
    "Primary AI Use",
    "How AI Is Used",
    "When You Need More",
  ],
  rows: [
    {
      plan: "Starter",
      values: [
        "₹6,999",
        "150",
        "ERP/CRM assistant, summaries, email drafting, basic lead help",
        "Fast AI for routine tasks; Advanced AI for complex requests",
        "Paid top-up",
      ],
    },
    {
      plan: "Professional",
      values: [
        "₹13,999",
        "500",
        "Lead qualification, reports, customer insights, workflow assistance",
        "Fast AI by default; Advanced AI for complex analysis",
        "Paid top-up",
      ],
    },
    {
      plan: "Business",
      values: [
        "₹27,999",
        "1,200",
        "Predictive insights, forecasting, advanced automation, business analysis",
        "Fast AI for routine work; Advanced AI for advanced analysis",
        "Usage-based top-up",
      ],
    },
    {
      plan: "Enterprise",
      values: [
        "Custom",
        "Custom",
        "Full ERP + CRM AI suite",
        "Dynamic AI capabilities based on enterprise requirements",
        "Custom contract",
      ],
    },
  ],
};

/* ---------- AI Policies ---------- */

const AI_POLICIES = [
  {
    title: "What are AI Points?",
    text:
      "AI Points are your monthly AI allowance. Each AI action, such as a summary, draft, lead qualification or insight, uses points.",
  },
  {
    title: "How many points does an action use?",
    text:
      "Simple tasks use fewer points; complex analysis and advanced AI operations use more.",
  },
  {
    title: "Tracked separately",
    text:
      "AI usage is tracked separately for each customer, product, plan and user, so you can see exactly where your points are used.",
  },
  {
    title: "80% usage warning",
    text:
      "We alert you when you have used 80% of your monthly AI Points allocation.",
  },
  {
    title: "At 100% of your points",
    text:
      "Non-essential AI actions pause until you add a paid AI top-up or your next monthly allowance begins.",
  },
  {
    title: "Fast AI & Advanced AI",
    text:
      "Fast AI handles routine tasks. Advanced AI handles complex reasoning, analysis and advanced business operations.",
  },
  {
    title: "Top-ups",
    text:
      "Additional AI Points are available as separately purchased top-ups.",
  },
  {
    title: "Enterprise",
    text:
      "Enterprise plans receive a customized AI allowance, SLA and overage pricing based on their agreement.",
  },
];

/* ---------- Complete ERP + CRM Combo Pricing ---------- */

const COMBO_PRICING = {
  label: "CRM + ERP",
  // Test-mode checkout is enabled only when the backend has test credentials and Combo test plans.
  billing: { product: "combo", enabled: true },

  title: "CRM + ERP Combo Plans",

  heading: "One platform for sales and operations",

  intro:
    "Every Combo plan includes both the core ERP and core CRM modules in a single subscription at approximately 12.5% less than buying them separately, plus a monthly AI Points allowance.",

  summaryNote:
    "Includes ERP + CRM core modules",

  notes: [
    "Prices exclude applicable taxes. Our team will confirm your setup before activation.",
    "AI Points allowances shown here apply to Combo plans only.",
    "Standalone ERP and CRM subscriptions are available separately.",
    "Additional AI Points can be purchased through paid top-ups.",
  ],

  limits: COMBO_LIMITS,

  plans: COMBO_PLANS,

  priceComparison: COMBO_PRICE_COMPARISON,

  aiPlans: COMBO_AI_PLANS,

  aiPolicies: AI_POLICIES,

  comparison: [
    // CORE PLATFORM
    { section: "Core Platform" },

    {
      label: "ERP Core Modules",
      values: [true, true, true, true],
    },
    {
      label: "CRM Core Modules",
      values: [true, true, true, true],
    },
    {
      label: "ERP Dashboard & KPIs",
      values: ["Basic", "Advanced", "Advanced + Custom", "Custom"],
    },
    {
      label: "CRM Dashboard & Sales KPIs",
      values: ["Basic", "Advanced", "Advanced + Custom", "Custom"],
    },

    // PLAN LIMITS
    { section: "Plan Limits" },

    {
      label: "Users",
      values: ["5", "15", "50", "Custom"],
    },
    {
      label: "Company / Branch Management",
      values: ["1", "3", "10", "Unlimited"],
    },
    {
      label: "ERP Warehouses",
      values: ["1", "3", "10", "Unlimited"],
    },
    {
      label: "CRM Sales Pipelines",
      values: ["1", "3", "10", "Unlimited"],
    },

    // ERP INVENTORY AND FINANCE
    { section: "ERP – Inventory, Purchase & Finance" },

    {
      label: "Vendor Management",
      values: [true, true, true, true],
    },
    {
      label: "Product / Item Master",
      values: [true, true, true, true],
    },
    {
      label: "Inventory Management",
      values: ["Basic", "Advanced", "Advanced", "Enterprise"],
    },
    {
      label: "Purchase Management",
      values: [true, true, true, true],
    },
    {
      label: "Sales Management",
      values: [true, true, true, true],
    },
    {
      label: "Quotation & Sales Orders",
      values: [true, true, true, true],
    },
    {
      label: "Invoice Management",
      values: [true, true, true, true],
    },
    {
      label: "Payment Tracking",
      values: [true, true, true, true],
    },
    {
      label: "Expense Management",
      values: ["Basic", true, "Advanced", "Custom"],
    },
    {
      label: "Accounting Integration",
      values: ["Optional", true, true, true],
    },
    {
      label: "GST / Tax Support",
      values: ["Basic", "Advanced", "Advanced", "Custom"],
    },
    {
      label: "Financial Reports",
      values: ["Basic", "Advanced", "Advanced", "Custom"],
    },

    // CRM SALES AND CUSTOMER MANAGEMENT
    { section: "CRM – Sales & Customer Management" },

    {
      label: "Lead Management",
      values: [true, true, true, true],
    },
    {
      label: "Contact / Customer Management",
      values: [true, true, true, true],
    },
    {
      label: "Lead Capture",
      values: ["Basic", "Advanced", "Advanced", "Custom"],
    },
    {
      label: "Deal / Opportunity Management",
      values: [true, true, true, true],
    },
    {
      label: "Sales Forecasting",
      values: [null, "Basic", "Advanced", "Custom"],
    },
    {
      label: "Tasks & Follow-ups",
      values: [true, true, true, true],
    },
    {
      label: "Calendar Integration",
      values: [null, true, true, true],
    },
    {
      label: "Email Integration",
      values: ["Basic", true, true, true],
    },
    {
      label: "Email Templates",
      values: ["5", "25", "Unlimited", "Unlimited"],
    },
    {
      label: "Email Campaigns",
      values: [null, "Basic", "Advanced", "Custom"],
    },
    {
      label: "WhatsApp / SMS Integration",
      values: ["Optional", true, true, "Custom"],
    },
    {
      label: "Call / Communication Logs",
      values: ["Basic", true, true, "Custom"],
    },
    {
      label: "Customer Support / Tickets",
      values: [null, "Basic", "Advanced", "Custom"],
    },
    {
      label: "Customer Interaction History",
      values: [true, true, true, true],
    },

    // AUTOMATION HR AND PROJECTS
    { section: "Automation, HR & Projects" },

    {
      label: "Workflow Automation",
      values: ["Basic", "Advanced", "Advanced", "Custom"],
    },
    {
      label: "Approval Workflows",
      values: [null, "Basic", "Advanced", "Custom"],
    },
    {
      label: "HR / Employee Management",
      values: [null, "Basic", "Advanced", "Custom"],
    },
    {
      label: "Payroll",
      values: [null, "Optional", true, "Custom"],
    },
    {
      label: "Attendance & Leave",
      values: [null, true, true, "Custom"],
    },
    {
      label: "Project Management",
      values: [null, "Basic", "Advanced", "Custom"],
    },

    // REPORTS INTEGRATIONS AND PLATFORM
    { section: "Reports, Integrations & Platform" },

    {
      label: "Reports & Analytics",
      values: ["Basic", "Advanced", "Advanced", "Custom"],
    },
    {
      label: "Custom Reports",
      values: [null, "Limited", true, true],
    },
    {
      label: "API Access",
      values: [null, true, true, true],
    },
    {
      label: "Third-party Integrations",
      values: ["Limited", "Standard", "Advanced", "Custom"],
    },
    {
      label: "Mobile Responsive",
      values: [true, true, true, true],
    },
    {
      label: "Mobile App",
      values: [null, "Optional", "Optional", "Custom"],
    },
    {
      label: "Data Import / Export",
      values: [true, true, true, true],
    },
    {
      label: "Backup",
      values: ["Daily", "Daily", "Daily", "Custom"],
    },

    // SUPPORT
    { section: "Support & SLA" },

    {
      label: "Support",
      values: ["Email", "Email + Chat", "Priority", "Dedicated"],
    },
    {
      label: "SLA",
      values: [null, "Standard", "Priority", "Custom"],
    },

    // AI FEATURES
    { section: "AI – ERP & CRM Intelligence" },

    {
      label: "AI ERP Assistant",
      values: [true, true, true, true],
    },
    {
      label: "AI CRM / Sales Assistant",
      values: [true, true, true, true],
    },
    {
      label: "AI Document / Data Summaries",
      values: [true, true, true, true],
    },
    {
      label: "AI Lead Qualification",
      values: ["Basic", true, true, "Custom"],
    },
    {
      label: "AI Email / Message Drafting",
      values: [true, true, true, true],
    },
    {
      label: "AI Meeting / Call Summary",
      values: [null, true, true, "Custom"],
    },
    {
      label: "AI Customer Insights",
      values: [null, true, true, true],
    },
    {
      label: "AI Business Insights",
      values: [null, true, true, true],
    },
    {
      label: "AI Lead Scoring",
      values: [null, "Basic", "Advanced", "Custom"],
    },
    {
      label: "AI Sales Forecasting",
      values: [null, null, true, "Custom"],
    },
    {
      label: "AI ERP Forecasting",
      values: [null, null, true, "Custom"],
    },
    {
      label: "AI Workflow Assistance",
      values: ["Basic", "Advanced", "Advanced", "Custom"],
    },
    {
      label: "AI Predictive Insights",
      values: [null, null, true, "Custom"],
    },

    // AI ALLOCATION AND CUSTOMER POLICIES
    { section: "AI Points & Usage Policies" },

    {
      label: "AI Points / Month",
      values: ["150", "500", "1,200", "Custom"],
    },
    {
      label: "AI Usage Warning",
      values: ["80%", "80%", "80%", "Custom"],
    },
    {
      label: "AI Top-up",
      values: ["Available", "Available", "Available", "Custom"],
    },
  ],
};



/* ---------- Digital Marketing SaaS (Growth Suite) ---------- */

const SAAS_LIMITS = [
  { key: "users", label: "Users", icon: <FaUsers /> },
  { key: "workspaces", label: "Workspaces", icon: <FaLayerGroup /> },
  { key: "keywords", label: "Keyword Tracking", icon: <FaBullseye /> },
  { key: "social", label: "Social Platforms", icon: <FaGlobe /> },
  { key: "posts", label: "Post Capacity", icon: <FaCalendarCheck /> },
];

const SAAS_PLANS = [
  {
    id: "saas-starter",
    name: "SaaS Starter",
    price: "₹3,999",
    monthlyPrice: 3999,
    period: "/month",
    limits: {
      users: "2",
      workspaces: "1",
      keywords: "10",
      social: "2",
      posts: "30",
    },
    ai: "150 AI Points / month",
    aiNote: "Approx. 1.5M token budget",
    aiAllocation: {
      points: 150,
      tokenBudget: "1.5M",
      targetCost: "≤ ₹350",
      modelRouting: "Mostly low-cost model; stronger model only when needed",
      usageRule: "80% warning; 100% limit / top-up",
    },
    perks: [
      "Basic SEO",
      "Basic Keyword Research",
      "On-page SEO",
      "Basic Local SEO / GBP",
      "Google Search Console / GA4",
      "Social Scheduling",
      "Basic Content Calendar",
      "AI Captions / Hashtags",
      "Basic AI Content Generation",
      "Meta Ads Integration",
      "Ad Copy Generation",
      "Basic Campaign Analytics",
      "AI Marketing Assistant",
      "Basic AI SEO Assistant",
      "Monthly AI Performance Reports",
      "Basic Workflow Automation",
      "Client Report Sharing",
    ],
  },
  {
    id: "saas-growth",
    name: "SaaS Growth",
    price: "₹7,999",
    monthlyPrice: 7999,
    period: "/month",
    limits: {
      users: "Not specified",
      workspaces: "Not specified",
      keywords: "50",
      social: "4",
      posts: "100",
    },
    ai: "400 AI Points / month",
    aiNote: "Approx. 4M token budget",
    aiAllocation: {
      points: 400,
      tokenBudget: "4M",
      targetCost: "≤ ₹800",
      modelRouting: "Low-cost default; stronger model for reasoning",
      usageRule: "80% warning; top-up available",
    },
    perks: [
      "Everything in Starter",
      "Advanced SEO",
      "Advanced Keyword Research",
      "Technical SEO - Basic",
      "Local SEO / GBP",
      "Advanced Content Calendar",
      "Advanced AI Content Generation",
      "AI Brand Voice",
      "Reels / Shorts Scripts",
      "Google Ads Integration",
      "Advanced Campaign Analytics",
      "A/B Testing Recommendations",
      "Conversion Tracking",
      "Competitor Monitoring - 3",
      "AI Competitor Insights",
      "AI SEO Assistant",
      "AI Campaign Analysis",
      "Weekly + Monthly AI Reports",
      "Email / WhatsApp Integration",
      "CRM Integration",
      "Lead Funnel Tools",
      "Landing / CTA Tools - Basic",
      "API Access",
      "Advanced Team Roles / Approval",
    ],
  },
  {
    id: "saas-professional",
    name: "SaaS Professional",
    price: "₹14,999",
    monthlyPrice: 14999,
    period: "/month",
    limits: {
      users: "Not specified",
      workspaces: "Not specified",
      keywords: "200",
      social: "5+",
      posts: "300",
    },
    ai: "1,000 AI Points / month",
    aiNote: "Approx. 10M token budget",
    aiAllocation: {
      points: 1000,
      tokenBudget: "10M",
      targetCost: "≤ ₹1,800",
      modelRouting: "Low-cost routine; stronger model for advanced analysis",
      usageRule: "80% warning; top-up available",
    },
    perks: [
      "Everything in Growth",
      "Advanced Technical SEO",
      "Advanced Local SEO / GBP",
      "AI-powered Content Calendar",
      "Advanced AI Content Generation",
      "Advanced Campaign Analytics",
      "Competitor Monitoring - 10",
      "AI Trend / Predictive Insights",
      "Advanced AI Marketing Features",
      "Advanced AI Performance Reports",
      "Advanced Workflow Automation",
      "White-label Reports",
      "Advanced Landing / CTA Tools",
      "Advanced Team Roles / Approval",
    ],
  },
  {
    id: "saas-enterprise",
    name: "SaaS Enterprise",
    price: "Custom",
    monthlyPrice: null,
    period: "",
    limits: {
      users: "Custom",
      workspaces: "Custom",
      keywords: "Custom",
      social: "Unlimited / Custom",
      posts: "Custom",
    },
    ai: "Custom AI Allocation",
    aiNote: "Custom token budget and usage",
    aiAllocation: {
      points: "Custom",
      tokenBudget: "Custom",
      targetCost: "Usage based",
      modelRouting: "Dynamic routing",
      usageRule: "Custom",
    },
    perks: [
      "Everything in Professional",
      "Custom SEO and marketing limits",
      "Custom integrations, API and workflows",
      "Custom reporting",
      "White-label / Agency options",
      "Custom support",
      "Custom AI allocation",
    ],
  },
];

/* ---------- SaaS Feature Comparison ---------- */

const SAAS_COMPARISON = [
  { section: "Plan Limits" },
  ...SAAS_LIMITS.map(({ key, label }) => ({
    label,
    values: SAAS_PLANS.map((plan) => plan.limits[key]),
  })),

  { section: "SEO & Keyword Research" },
  { label: "SEO", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "Keyword Research", values: ["Basic", true, "Advanced", "Custom"] },
  { label: "On-page SEO", values: [true, true, true, true] },
  { label: "Technical SEO", values: [null, "Basic", "Advanced", "Custom"] },
  { label: "Local SEO / GBP", values: ["Basic", true, "Advanced", "Custom"] },
  { label: "Google Search Console / GA4", values: [true, true, true, true] },

  { section: "Social Media & Content" },
  { label: "Social Scheduling", values: [true, true, true, true] },
  { label: "Content Calendar", values: ["Basic", "Advanced", "AI-powered", "Custom"] },
  { label: "AI Captions / Hashtags", values: [true, true, true, true] },
  { label: "AI Content Generation", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "AI Brand Voice", values: [null, true, true, "Custom"] },
  { label: "Reels / Shorts Scripts", values: [null, true, true, "Custom"] },

  { section: "Advertising & Campaigns" },
  { label: "Meta Ads Integration", values: [true, true, true, true] },
  { label: "Google Ads Integration", values: [null, true, true, "Custom"] },
  { label: "Ad Copy Generation", values: [true, true, true, true] },
  { label: "Campaign Analytics", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "A/B Testing Recommendations", values: [null, true, true, "Custom"] },
  { label: "Conversion Tracking", values: [null, true, true, "Custom"] },

  { section: "Competitor Monitoring" },
  { label: "Competitor Monitoring", values: [null, "3 competitors", "10 competitors", "Custom"] },
  { label: "AI Competitor Insights", values: [null, true, true, "Custom"] },

  { section: "AI Marketing" },
  { label: "AI Marketing Assistant", values: [true, true, true, true] },
  { label: "AI SEO Assistant", values: ["Basic", true, true, "Custom"] },
  { label: "AI Campaign Analysis", values: [null, true, true, "Custom"] },
  { label: "AI Performance Reports", values: ["Monthly", "Weekly + Monthly", "Advanced", "Custom"] },
  { label: "AI Trend / Predictive Insights", values: [null, null, true, "Custom"] },

  { section: "Automation & Integrations" },
  { label: "Workflow Automation", values: ["Basic", true, "Advanced", "Custom"] },
  { label: "Email / WhatsApp Integration", values: [null, true, true, "Custom"] },
  { label: "CRM Integration", values: [null, true, true, "Custom"] },
  { label: "Lead Funnel Tools", values: [null, true, true, "Custom"] },
  { label: "Landing / CTA Tools", values: [null, "Basic", "Advanced", "Custom"] },
  { label: "API Access", values: [null, true, true, "Custom"] },
  { label: "Team Roles / Approval", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "Client Report Sharing", values: [true, true, true, true] },
  { label: "White-label Reports", values: [null, null, true, "Custom"] },

  { section: "AI Allocation" },
  { label: "AI Points / Month", values: ["150", "400", "1,000", "Custom"] },
  { label: "Approx. Token Budget", values: ["1.5M", "4M", "10M", "Custom"] },
  { label: "AI Usage Warning", values: ["80%", "80%", "80%", "Custom"] },
  { label: "AI Top-up", values: ["Available", "Available", "Available", "Custom"] },
  { label: "AI Model Routing", values: ["Low-cost default", "Low-cost + reasoning", "Low-cost + advanced", "Dynamic"] },

  { section: "Commercial Terms" },
  { label: "Ad Spend", values: ["Not included", "Not included", "Not included", "Custom"] },
  { label: "Managed Service", values: ["Separate", "Separate", "Separate", "Custom"] },
];

/* ---------- Managed Marketing Services ---------- */

const SAAS_MANAGED_SERVICES = [
  {
    id: "moderate-managed",
    name: "Moderate Managed Service",
    standalonePrice: 35000,
    standalonePriceLabel: "₹35,000",
    addonPrice: 29999,
    addonPriceLabel: "₹29,999",
    adSpend: "Separate",
    bestFor: "Clients buying agency services without SaaS",
    scope: [
      "SEO for 5–10 pages",
      "Basic keyword research",
      "Meta tags and sitemap",
      "2–3 social platforms",
      "Marketing strategy",
      "Content calendar",
      "Social engagement",
      "15–20 static posts",
      "Branded graphics and captions",
      "Festive creatives",
      "1–2 reels optional / additional",
      "1–2 banners / flyers",
      "Basic paid ad management optional",
      "Monthly reporting",
      "GBP weekly updates",
      "Review monitoring and photo uploads",
    ],
  },
  {
    id: "rapid-managed",
    name: "Rapid Premium Managed Service",
    standalonePrice: 80000,
    standalonePriceLabel: "₹80,000",
    addonPrice: 59999,
    addonPriceLabel: "₹59,999",
    adSpend: "Separate",
    bestFor: "Clients needing full-service execution",
    scope: [
      "Advanced SEO",
      "10–30 keywords",
      "On-page optimization",
      "Technical SEO",
      "Off-page SEO / backlinks",
      "Local SEO + GBP",
      "3–5 social platforms",
      "20–40 posts",
      "4–6 reels / shorts",
      "Meta + Google Ads management",
      "Ad creatives",
      "A/B testing",
      "Campaign optimization",
      "Pixel / GA4 conversion tracking",
      "20–40 designs",
      "Animated / high-end visuals",
      "Limited video / photography",
      "Landing page",
      "CTA / pop-ups",
      "Lead funnel",
      "Email / WhatsApp integration",
      "Sales dashboard",
      "Proposal / pitch design",
      "Competitor insights",
    ],
  },
  {
    id: "custom-managed",
    name: "Custom Managed Service",
    standalonePrice: null,
    standalonePriceLabel: "Custom",
    addonPrice: null,
    addonPriceLabel: "Custom",
    adSpend: "Separate",
    bestFor: "Custom requirements",
    scope: [
      "Choose services",
      "Flexible budget",
      "Personalized strategy",
      "Dedicated account manager",
      "On-demand design / posting",
      "Custom reports",
    ],
  },
];

/* ---------- SaaS + Managed Service Bundles ---------- */

const SAAS_BUNDLES = [
  {
    id: "starter-moderate",
    name: "Starter + Moderate",
    planId: "saas-starter",
    managedId: "moderate-managed",
    saasPrice: 3999,
    managedAddonPrice: 29999,
    totalPrice: 33998,
    savings: 5001,
    recommendedUse: "Small business wanting platform + RTS execution",
  },
  {
    id: "growth-moderate",
    name: "Growth + Moderate",
    planId: "saas-growth",
    managedId: "moderate-managed",
    saasPrice: 7999,
    managedAddonPrice: 29999,
    totalPrice: 37998,
    savings: 5001,
    recommendedUse: "Growing business needing software + managed marketing",
  },
  {
    id: "professional-moderate",
    name: "Professional + Moderate",
    planId: "saas-professional",
    managedId: "moderate-managed",
    saasPrice: 14999,
    managedAddonPrice: 29999,
    totalPrice: 44998,
    savings: 5001,
    recommendedUse: "Teams wanting advanced platform + managed execution",
  },
  {
    id: "starter-rapid",
    name: "Starter + Rapid",
    planId: "saas-starter",
    managedId: "rapid-managed",
    saasPrice: 3999,
    managedAddonPrice: 59999,
    totalPrice: 63998,
    savings: 20001,
    recommendedUse: "Full-service marketing at entry SaaS level",
  },
  {
    id: "growth-rapid",
    name: "Growth + Rapid",
    planId: "saas-growth",
    managedId: "rapid-managed",
    saasPrice: 7999,
    managedAddonPrice: 59999,
    totalPrice: 67998,
    savings: 20001,
    recommendedUse: "Recommended full-service + platform package",
  },
  {
    id: "professional-rapid",
    name: "Professional + Rapid",
    planId: "saas-professional",
    managedId: "rapid-managed",
    saasPrice: 14999,
    managedAddonPrice: 59999,
    totalPrice: 74998,
    savings: 20001,
    recommendedUse: "Premium full-service + advanced SaaS",
  },
  {
    id: "enterprise-custom",
    name: "Enterprise + Custom",
    planId: "saas-enterprise",
    managedId: "custom-managed",
    saasPrice: null,
    managedAddonPrice: null,
    totalPrice: null,
    savings: null,
    recommendedUse: "Large organizations / agencies",
  },
];

/* ---------- Bundle Commercial Logic ---------- */

const SAAS_BUNDLE_RULES = {
  moderate: {
    standalonePrice: 35000,
    saasAddonPrice: 29999,
    savings: 5001,
  },
  rapid: {
    standalonePrice: 80000,
    saasAddonPrice: 59999,
    savings: 20001,
  },
  adSpend: "Always billed separately to the client",
  aiUsage: "Included SaaS allowance; additional usage through paid top-ups",
  videoPhotography: "Included only within the agreed managed service scope",
  additionalProduction: "Quoted separately when beyond agreed scope",
};

/* ---------- AI Commercial Allocation ---------- */

const SAAS_AI_COMMERCIAL_RULES = {
  pointDefinition: "1 AI Point = 10,000 token-equivalent budget",
  usageWarning: 80,
  hardLimit: 100,
  limitAction: "Pause non-essential AI features or require a paid top-up",
  topUpEnabled: true,
  modelRouting: "Use low-cost models for routine tasks and stronger models for complex reasoning",
  separateLedger: true,
  ledgerScope: "Growth Suite subscription and AI usage must be tracked separately",
  enterprise: "Custom allocation and usage-based commercial terms",
  costNote: "Actual AI cost depends on model, input/output mix, caching and usage",
};

/* ---------- Additional Add-ons ---------- */

const SAAS_ADDONS = [
  {
    id: "extra-ai-points",
    name: "Extra AI Points",
    price: "Paid top-up packs",
    pricingType: "Variable",
    notes: "Price separately; do not offer unlimited AI by default",
  },
  {
    id: "extra-social-platform",
    name: "Additional Social Platform",
    price: "₹2,000–₹5,000/month",
    pricingType: "Monthly",
    notes: "Depends on platform and workload",
  },
  {
    id: "extra-content",
    name: "Extra Content / Creative Production",
    price: "Custom",
    pricingType: "Custom",
    notes: "Human design/content production beyond SaaS capabilities",
  },
  {
    id: "video-editing",
    name: "Video Editing / Reels Production",
    price: "Custom",
    pricingType: "Custom",
    notes: "For work beyond platform AI scripts/templates",
  },
  {
    id: "photography",
    name: "Photography / Product Shoot",
    price: "Custom",
    pricingType: "Custom",
    notes: "Travel/shooting time and production billed separately",
  },
  {
    id: "advanced-seo",
    name: "Advanced SEO Execution",
    price: "Custom",
    pricingType: "Custom",
    notes: "Backlink building, technical fixes and human SEO execution",
  },
  {
    id: "paid-ads",
    name: "Paid Ads Management",
    price: "Custom / Managed Plan",
    pricingType: "Custom",
    notes: "Ad spend remains separate",
  },
  {
    id: "landing-page",
    name: "Landing Page Development",
    price: "Custom",
    pricingType: "Custom",
    notes: "Design/development beyond SaaS landing-page tools",
  },
  {
    id: "account-manager",
    name: "Dedicated Account Manager",
    price: "Custom",
    pricingType: "Custom",
    notes: "For high-touch clients",
  },
  {
    id: "white-label",
    name: "White-label / Agency",
    price: "Custom",
    pricingType: "Custom",
    notes: "Multiple workspaces, branding, reports and support",
  },
];

/* ---------- Digital Marketing SaaS Pricing Config ---------- */

const SAAS_PRICING = {
  label: "Digital Marketing SaaS",
  // Online checkout remains disabled; use enquiry flow.
  billing: {
    product: "growth",
    enabled: false,
  },
  title: "Digital Marketing SaaS Plans",
  heading: "AI-powered marketing software for your team",
  intro:
    "Software-only SaaS subscription. AI points are credits used by built-in AI features, backed by the token budget shown on each plan.",
  summaryNote:
    "Software-only SaaS subscription. Managed marketing services are available separately or as discounted add-ons.",
  notes: [
    "Software-only SaaS subscription. Human-managed marketing services are separate.",
    "Ad spend is NOT included in SaaS or managed service pricing.",
    "AI usage warning at 80% of monthly AI points.",
    "At 100% usage, non-essential AI features may be paused until a top-up is purchased.",
    "AI top-ups are separately billed.",
    "Managed service add-on pricing is available only with an eligible SaaS subscription.",
    "Video / photography and additional production are subject to agreed scope.",
  ],
  limits: SAAS_LIMITS,
  plans: SAAS_PLANS,
  comparison: SAAS_COMPARISON,
  managedServices: SAAS_MANAGED_SERVICES,
  bundles: SAAS_BUNDLES,
  bundleRules: SAAS_BUNDLE_RULES,
  aiCommercialRules: SAAS_AI_COMMERCIAL_RULES,
  addons: SAAS_ADDONS,
};



/* ---------- ERP SaaS ---------- */

const ERP_LIMITS = [
  { key: "users", label: "Users", icon: <FaUsers /> },
  { key: "companies", label: "Companies / Branches", icon: <FaGlobe /> },
  { key: "warehouses", label: "Warehouses", icon: <FaBoxes /> },
];

const ERP_PLANS = [
  {
    id: "erp-starter",
    billingPlan: "starter",
    name: "ERP Starter",
    price: "₹4,999",
    monthlyPrice: 4999,
    annualPrice: 59988,
    period: "/month",
    limits: {
      users: "5",
      companies: "1",
      warehouses: "1",
    },
    ai: {
      points: 100,
      tokenBudget: "1M",
      warning: "80%",
      topUp: "Available",
      targetCost: "≤ ₹300/month",
      primaryUse: "Summaries, extraction, basic assistant",
      modelRouting: "Mostly Haiku; Sonnet for complex requests",
    },
    perks: [
      "Basic dashboard & inventory",
      "Basic Tax / GST",
      "Basic workflow automation",
      "Daily backup",
      "Email support",
      "AI Assistant",
      "AI Document / Data Summaries",
      "Basic AI Workflow Assistance",
      "100 AI Points / month",
    ],
  },
  {
    id: "erp-professional",
    billingPlan: "professional",
    name: "ERP Professional",
    price: "₹9,999",
    monthlyPrice: 9999,
    period: "/month",
    popular: true,
    limits: {
      users: "15",
      companies: "3",
      warehouses: "3",
    },
    ai: {
      points: 300,
      tokenBudget: "3M",
      warning: "80%",
      topUp: "Available",
      targetCost: "≤ ₹700/month",
      primaryUse: "Assistant, reports, analysis, workflow help",
      modelRouting: "Haiku default; Sonnet for reasoning",
    },
    perks: [
      "Advanced dashboard & inventory",
      "HR, attendance & leave",
      "API access",
      "AI Business Insights",
      "Advanced AI Workflow Assistance",
      "AI Assistant",
      "AI Document / Data Summaries",
      "Email + chat support",
      "Standard SLA",
      "300 AI Points / month",
    ],
  },
  {
    id: "erp-business",
    billingPlan: "business",
    name: "ERP Business",
    price: "₹19,999",
    monthlyPrice: 19999,
    period: "/month",
    limits: {
      users: "50",
      companies: "10",
      warehouses: "10",
    },
    ai: {
      points: 800,
      tokenBudget: "8M",
      warning: "80%",
      topUp: "Available",
      targetCost: "≤ ₹1,800/month",
      primaryUse: "Advanced insights, forecasting, automation",
      modelRouting: "Haiku routine; Sonnet advanced analysis",
    },
    perks: [
      "Advanced + custom dashboard",
      "Advanced inventory management",
      "Payroll & advanced HR",
      "Custom reports",
      "Advanced project management",
      "API access",
      "Advanced integrations",
      "AI Assistant",
      "AI Document / Data Summaries",
      "AI Business Insights",
      "AI Forecasting / Predictive Insights",
      "Advanced AI Workflow Assistance",
      "Priority support & SLA",
      "800 AI Points / month",
    ],
  },
  {
    id: "erp-enterprise",
    name: "ERP Enterprise",
    price: "Custom",
    period: "",
    limits: {
      users: "Custom",
      companies: "Unlimited",
      warehouses: "Unlimited",
    },
    ai: {
      points: "Custom",
      tokenBudget: "Custom",
      warning: "Custom",
      topUp: "Custom",
      targetCost: "Usage based",
      primaryUse: "Full AI suite",
      modelRouting: "Usage-based routing and custom limits",
    },
    perks: [
      "Custom ERP limits",
      "Unlimited / custom infrastructure",
      "Enterprise inventory",
      "Custom modules and integrations",
      "Custom workflows and automation",
      "Full AI suite",
      "Custom AI allowance",
      "Dedicated support",
      "Custom SLA",
      "Usage-based AI pricing",
    ],
  },
];

const ALL = [true, true, true, true];

/* ---------- ERP PRICING CONFIGURATION ---------- */

const ERP_PRICING = {
  label: "ERP SaaS",

  billing: {
    product: "erp",
    enabled: true,
  },

  title: "ERP SaaS Plans",
  heading: "Run your business operations from one ERP",
  intro:
    "Cloud ERP subscription for inventory, purchasing, sales, finance, HR and projects, with built-in AI assistance.",

  summaryNote: "ERP SaaS subscription",

  notes: [
    "Monthly pricing shown.",
    "AI Points are allocated separately within the ERP subscription.",
    "Additional AI Points can be purchased through separate top-up packs.",
    "AI usage is metered independently from the ERP subscription.",
  ],

  limits: ERP_LIMITS,
  plans: ERP_PLANS,

  comparison: [
    { section: "Core & Setup" },
    { label: "Core ERP", values: ALL },
    { label: "Dashboard & KPIs", values: ["Basic", "Advanced", "Advanced + Custom", "Custom"] },
    { label: "Company / Branch Management", values: ["1", "3", "10", "Unlimited"] },
    { label: "Users", values: ["5", "15", "50", "Custom"] },
    { label: "Role & Permission Management", values: ["Basic", "Advanced", "Advanced", "Custom"] },

    { section: "Masters & Inventory" },
    { label: "Customer Management", values: ALL },
    { label: "Vendor Management", values: ALL },
    { label: "Product / Item Master", values: ALL },
    { label: "Inventory Management", values: ["Basic", "Advanced", "Advanced", "Enterprise"] },
    { label: "Multi-Warehouse", values: ["1", "3", "10", "Unlimited"] },
    { label: "Warehouses", values: ["1", "3", "10", "Unlimited"] },

    { section: "Purchase & Sales" },
    { label: "Purchase Management", values: ALL },
    { label: "Sales Management", values: ALL },
    { label: "Quotation & Sales Order", values: ALL },
    { label: "Invoice Management", values: ALL },
    { label: "Payment Tracking", values: ALL },

    { section: "Finance" },
    { label: "Expense Management", values: ["Basic", true, "Advanced", "Custom"] },
    { label: "Accounting Integration", values: ["Optional", true, true, true] },
    { label: "Tax / GST Support", values: ["Basic", "Advanced", "Advanced", "Custom"] },
    { label: "Financial Reports", values: ["Basic", "Advanced", "Advanced", "Custom"] },

    { section: "HR & Projects" },
    { label: "HR / Employee Management", values: ["—", "Basic", "Advanced", "Custom"] },
    { label: "Payroll", values: ["—", "Optional", true, "Custom"] },
    { label: "Attendance", values: ["—", true, true, "Custom"] },
    { label: "Leave Management", values: ["—", true, true, "Custom"] },
    { label: "Project Management", values: ["—", "Basic", "Advanced", "Custom"] },

    { section: "Automation, Reports & Integrations" },
    { label: "Task / Workflow Automation", values: ["Basic", "Advanced", "Advanced", "Custom"] },
    { label: "Reports & Analytics", values: ["Basic", "Advanced", "Advanced", "Custom"] },
    { label: "Custom Reports", values: ["—", "Limited", true, true] },
    { label: "API Access", values: [false, true, true, true] },
    { label: "Third-party Integrations", values: ["Limited", "Standard", "Advanced", "Custom"] },

    { section: "Platform & Support" },
    { label: "Mobile Responsive", values: ALL },
    { label: "Mobile App", values: ["—", "Optional", "Optional", "Custom"] },
    { label: "Data Export", values: ALL },
    { label: "Backup", values: ["Daily", "Daily", "Daily", "Custom"] },
    { label: "Support", values: ["Email", "Email + Chat", "Priority", "Dedicated"] },
    { label: "SLA", values: ["—", "Standard", "Priority", "Custom"] },

    { section: "AI Features" },
    { label: "AI Assistant", values: ALL },
    { label: "AI Document / Data Summaries", values: ALL },
    { label: "AI Business Insights", values: ["—", true, true, true] },
    { label: "AI Forecasting / Predictive Insights", values: ["—", "—", true, "Custom"] },
    { label: "AI Workflow Assistance", values: ["Basic", "Advanced", "Advanced", "Custom"] },

    { section: "AI Allocation & Usage" },
    { label: "AI Points / Month", values: ["100", "300", "800", "Custom"] },
    { label: "Approx. Token Budget", values: ["1M", "3M", "8M", "Custom"] },
    { label: "AI Usage Warning", values: ["80%", "80%", "80%", "Custom"] },
    { label: "AI Top-up", values: ["Available", "Available", "Available", "Custom"] },

    {
      label: "Primary AI Use",
      values: [
        "Summaries, extraction, basic assistant",
        "Assistant, reports, analysis, workflow help",
        "Advanced insights, forecasting, automation",
        "Full AI suite",
      ],
    },
    {
      label: "Recommended Model Routing",
      values: [
        "Mostly Haiku; Sonnet for complex requests",
        "Haiku default; Sonnet for reasoning",
        "Haiku routine; Sonnet advanced analysis",
        "Usage-based routing",
      ],
    },
    {
      label: "Target Internal AI Cost",
      values: [
        "≤ ₹300/month",
        "≤ ₹700/month",
        "≤ ₹1,800/month",
        "Usage based",
      ],
    },
  ],
};

/* ---------- ERP AI COMMERCIAL RULES ---------- */

const ERP_AI_COMMERCIAL_RULES = [
  {
    key: "metering",
    label: "AI Metering",
    value:
      "Use internal AI Points instead of exposing raw Claude tokens to customers.",
  },
  {
    key: "point-definition",
    label: "Point Definition",
    value:
      "1 AI Point = 10,000 token-equivalent budget for internal commercial metering.",
  },
  {
    key: "warning",
    label: "Usage Warning",
    value:
      "Show warning at 80% of monthly AI allocation.",
  },
  {
    key: "hard-limit",
    label: "Hard Limit",
    value:
      "At 100%, pause non-essential AI actions or require an AI top-up.",
  },
  {
    key: "topup",
    label: "AI Top-up",
    value:
      "Offer paid AI Point packs separately from the ERP subscription.",
  },
  {
    key: "routing",
    label: "Model Routing",
    value:
      "Use lower-cost models for routine tasks and stronger models only when required.",
  },
  {
    key: "billing",
    label: "Client Billing",
    value:
      "Keep ERP subscription and AI usage as separate internal ledger items.",
  },
  {
    key: "enterprise",
    label: "Enterprise",
    value:
      "Use custom AI allowance and overage pricing based on actual usage.",
  },
];

/* ---------- ERP ANNUAL PRICING ---------- */

const ERP_ANNUAL_PRICING = [
  { plan: "ERP Starter", monthly: 4999, annual: 59988 },
  { plan: "ERP Professional", monthly: 9999, annual: null },
  { plan: "ERP Business", monthly: 19999, annual: null },
  { plan: "ERP Enterprise", monthly: null, annual: "Custom" },
];


/* ---------- CRM SaaS ---------- */

const CRM_LIMITS = [
  { key: "users", label: "Users", icon: <FaUsers /> },
  { key: "pipelines", label: "Sales Pipelines", icon: <FaChartLine /> },
  { key: "leadSources", label: "Lead Sources", icon: <FaBullseye /> },
  { key: "emailTemplates", label: "Email Templates", icon: <FaFileInvoiceDollar /> },
];

const CRM_PLANS = [
  {
    id: "crm-starter",
    billingPlan: "starter",
    name: "CRM Starter",
    price: "₹2,999",
    monthlyPrice: 2999,
    annualPrice: 35988,
    period: "/month",
    limits: {
      users: "5",
      pipelines: "1",
      leadSources: "5",
      emailTemplates: "5",
    },
    ai: {
      points: 50,
      tokenBudget: "500K",
      warning: "80%",
      topUp: "Available",
      targetCost: "≤ ₹150/month",
      primaryUse: "Email drafting, summaries, basic assistant",
      modelRouting: "Mostly Haiku; Sonnet only for complex requests",
    },
    perks: [
      "Basic CRM dashboard",
      "5 custom fields",
      "Limited integrations",
      "Daily backup",
      "Email support",
      "AI Sales Assistant",
      "Basic AI Lead Qualification",
      "AI Email / Message Drafting",
      "Basic AI Follow-up Suggestions",
      "Basic AI Workflow Assistance",
      "50 AI Points / month",
    ],
  },
  {
    id: "crm-professional",
    billingPlan: "professional",
    name: "CRM Professional",
    price: "₹5,999",
    monthlyPrice: 5999,
    period: "/month",
    popular: true,
    limits: {
      users: "15",
      pipelines: "3",
      leadSources: "Unlimited",
      emailTemplates: "25",
    },
    ai: {
      points: 150,
      tokenBudget: "1.5M",
      warning: "80%",
      topUp: "Available",
      targetCost: "≤ ₹400/month",
      primaryUse: "Lead qualification, summaries, analysis, follow-ups",
      modelRouting: "Haiku default; Sonnet for reasoning",
    },
    perks: [
      "Advanced CRM dashboard",
      "20 custom fields",
      "API access",
      "Standard integrations",
      "Email + chat support",
      "Standard SLA",
      "AI Sales Assistant",
      "AI Lead Qualification",
      "AI Email / Message Drafting",
      "AI Meeting / Call Summary",
      "AI Customer Insights",
      "Basic AI Lead Scoring",
      "Advanced AI Follow-up Suggestions",
      "Advanced AI Workflow Assistance",
      "150 AI Points / month",
    ],
  },
  {
    id: "crm-business",
    billingPlan: "business",
    name: "CRM Business",
    price: "₹11,999",
    monthlyPrice: 11999,
    period: "/month",
    limits: {
      users: "50",
      pipelines: "10",
      leadSources: "Unlimited",
      emailTemplates: "Unlimited",
    },
    ai: {
      points: 400,
      tokenBudget: "4M",
      warning: "80%",
      topUp: "Available",
      targetCost: "≤ ₹900/month",
      primaryUse: "Lead scoring, customer insights, forecasting, automation",
      modelRouting: "Haiku routine; Sonnet advanced analysis",
    },
    perks: [
      "Advanced + custom dashboard",
      "Unlimited custom fields",
      "API access",
      "Advanced integrations",
      "Priority support",
      "Priority SLA",
      "AI Sales Assistant",
      "AI Lead Qualification",
      "AI Email / Message Drafting",
      "AI Meeting / Call Summary",
      "AI Customer Insights",
      "Advanced AI Lead Scoring",
      "AI Sales Forecasting",
      "Advanced AI Follow-up Suggestions",
      "Advanced AI Workflow Assistance",
      "400 AI Points / month",
    ],
  },
  {
    id: "crm-enterprise",
    name: "CRM Enterprise",
    price: "Custom",
    period: "",
    limits: {
      users: "Custom",
      pipelines: "Unlimited",
      leadSources: "Unlimited",
      emailTemplates: "Unlimited",
    },
    ai: {
      points: "Custom",
      tokenBudget: "Custom",
      warning: "Custom",
      topUp: "Custom",
      targetCost: "Usage based",
      primaryUse: "Full AI CRM suite",
      modelRouting: "Usage-based routing and custom limits",
    },
    perks: [
      "Custom CRM dashboard",
      "Custom limits",
      "Unlimited custom fields",
      "Custom modules and integrations",
      "Custom workflows and automation",
      "Custom roles and permissions",
      "Dedicated support",
      "Custom SLA",
      "Full AI CRM suite",
      "Custom AI allocation",
      "Usage-based AI pricing",
    ],
  },
];

/* ---------- CRM FEATURE COMPARISON ---------- */

const CRM_ROWS = [
  { section: "Dashboard & Leads" },
  { label: "CRM Dashboard", values: ["Basic", "Advanced", "Advanced + Custom", "Custom"] },
  { label: "Lead Management", values: [true, true, true, true] },
  { label: "Lead Capture Forms", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "Lead Sources", values: ["5", "Unlimited", "Unlimited", "Unlimited"] },

  { section: "Contacts & Deals" },
  { label: "Contact Management", values: [true, true, true, true] },
  { label: "Company / Account Management", values: [true, true, true, true] },
  { label: "Deal / Opportunity Management", values: [true, true, true, true] },
  { label: "Sales Pipeline", values: ["1", "3", "10", "Unlimited"] },
  { label: "Pipeline Stages", values: ["Basic", "Custom", "Custom", "Custom"] },
  { label: "Sales Forecasting", values: ["—", "Basic", "Advanced", "Custom"] },

  { section: "Activities & Communication" },
  { label: "Activity Management", values: [true, true, true, true] },
  { label: "Tasks & Follow-ups", values: [true, true, true, true] },
  { label: "Calendar Integration", values: ["—", true, true, true] },
  { label: "Email Integration", values: ["Basic", true, true, true] },
  { label: "Email Templates", values: ["5", "25", "Unlimited", "Unlimited"] },
  { label: "Email Campaigns", values: ["—", "Basic", "Advanced", "Custom"] },
  { label: "SMS / WhatsApp Integration", values: ["Optional", true, true, "Custom"] },
  { label: "Call / Communication Logs", values: ["Basic", true, true, "Custom"] },
  { label: "Customer Support / Tickets", values: ["—", "Basic", "Advanced", "Custom"] },
  { label: "Customer Interaction History", values: [true, true, true, true] },
  { label: "Notes & Attachments", values: [true, true, true, true] },

  { section: "Customization & Automation" },
  { label: "Custom Fields", values: ["5", "20", "Unlimited", "Unlimited"] },
  { label: "Custom Modules", values: ["—", "Limited", true, "Custom"] },
  { label: "Workflow Automation", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "Lead Assignment Rules", values: ["Basic", true, "Advanced", "Custom"] },
  { label: "Approval Workflows", values: ["—", "Basic", "Advanced", "Custom"] },

  { section: "Reports & Analytics" },
  { label: "Reports & Analytics", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "Custom Reports", values: ["—", "Limited", true, true] },
  { label: "Sales Performance Reports", values: [true, true, true, true] },
  { label: "Conversion Analytics", values: ["Basic", "Advanced", "Advanced", "Custom"] },

  { section: "Users & Integrations" },
  { label: "User Roles & Permissions", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "Users", values: ["5", "15", "50", "Custom"] },
  { label: "Territory / Team Management", values: ["—", "Basic", "Advanced", "Custom"] },
  { label: "API Access", values: [false, true, true, true] },
  { label: "Third-party Integrations", values: ["Limited", "Standard", "Advanced", "Custom"] },

  { section: "Platform & Support" },
  { label: "Mobile Responsive", values: [true, true, true, true] },
  { label: "Mobile App", values: ["—", "Optional", "Optional", "Custom"] },
  { label: "Data Import / Export", values: [true, true, true, true] },
  { label: "Backup", values: ["Daily", "Daily", "Daily", "Custom"] },
  { label: "Support", values: ["Email", "Email + Chat", "Priority", "Dedicated"] },
  { label: "SLA", values: ["—", "Standard", "Priority", "Custom"] },

  { section: "AI Features" },
  { label: "AI Sales Assistant", values: [true, true, true, true] },
  { label: "AI Lead Qualification", values: ["Basic", true, true, "Custom"] },
  { label: "AI Email / Message Drafting", values: [true, true, true, true] },
  { label: "AI Meeting / Call Summary", values: ["—", true, true, "Custom"] },
  { label: "AI Customer Insights", values: ["—", true, true, true] },
  { label: "AI Lead Scoring", values: ["—", "Basic", "Advanced", "Custom"] },
  { label: "AI Sales Forecasting", values: ["—", "—", true, "Custom"] },
  { label: "AI Follow-up Suggestions", values: ["Basic", "Advanced", "Advanced", "Custom"] },
  { label: "AI Workflow Assistance", values: ["Basic", "Advanced", "Advanced", "Custom"] },

  { section: "AI Allocation & Usage" },
  { label: "AI Points / Month", values: ["50", "150", "400", "Custom"] },
  { label: "Approx. Token Budget", values: ["500K", "1.5M", "4M", "Custom"] },
  { label: "AI Usage Warning", values: ["80%", "80%", "80%", "Custom"] },
  { label: "AI Top-up", values: ["Available", "Available", "Available", "Custom"] },
  { label: "Recommended Model Routing", values: [
    "Haiku default; Sonnet for complex requests",
    "Haiku default; Sonnet for reasoning",
    "Haiku routine; Sonnet advanced analysis",
    "Usage-based routing",
  ] },
  { label: "Target Internal AI Cost", values: [
    "≤ ₹150/month",
    "≤ ₹400/month",
    "≤ ₹900/month",
    "Usage based",
  ] },
];

/* ---------- CRM COMMERCIAL RULES ---------- */

const CRM_AI_COMMERCIAL_RULES = [
  {
    key: "metering",
    label: "AI Metering",
    value: "Use internal AI Points instead of exposing raw Claude tokens to customers.",
  },
  {
    key: "point-definition",
    label: "Point Definition",
    value: "1 AI Point = 10,000 token-equivalent budget for internal commercial metering.",
  },
  {
    key: "warning",
    label: "Usage Warning",
    value: "Show warning at 80% of monthly AI allocation.",
  },
  {
    key: "hard-limit",
    label: "Hard Limit",
    value: "At 100%, pause non-essential AI actions or require an AI top-up.",
  },
  {
    key: "topup",
    label: "AI Top-up",
    value: "Offer paid AI Point packs separately from the CRM subscription.",
  },
  {
    key: "routing",
    label: "Model Routing",
    value: "Use lower-cost models for routine tasks and stronger models only when required.",
  },
  {
    key: "billing",
    label: "Client Billing",
    value: "Keep CRM subscription and AI usage as separate internal ledger items.",
  },
  {
    key: "enterprise",
    label: "Enterprise",
    value: "Use custom AI allowance and overage pricing based on actual usage.",
  },
];

/* ---------- CRM ANNUAL PRICING ---------- */

const CRM_ANNUAL_PRICING = [
  { plan: "CRM Starter", monthly: 2999, annual: 35988 },
  { plan: "CRM Professional", monthly: 5999, annual: null },
  { plan: "CRM Business", monthly: 11999, annual: null },
  { plan: "CRM Enterprise", monthly: null, annual: "Custom" },
];

const CRM_PRICING = {
  label: "CRM SaaS",
  // Online checkout enabled: plans with `billingPlan` use Request Access → Razorpay.
  billing: { product: "crm", enabled: true },
  title: "CRM SaaS Plans",
  heading: "Manage leads, deals and customers in one CRM",
  intro: "Cloud CRM subscription to manage leads, pipelines, customers and your sales team.",
  summaryNote: "CRM SaaS subscription",
  notes: [
    "Monthly pricing shown. Looking for a monthly AI Points allowance? See the CRM + ERP Combo plans.",
  ],
  limits: CRM_LIMITS,
  plans: CRM_PLANS,
  // hide empty sections and rows still awaiting values
  comparison: CRM_ROWS.filter((row, i, rows) =>
    row.section ? rows.slice(i + 1).find((r) => r.section || r.values)?.values : row.values
  ),
};

/* ---------- Enquiry form ---------- */

const ENQUIRY_FIELDS = [
  { name: "name", label: "Full Name", autoComplete: "name", required: true },
  { name: "company", label: "Company Name", autoComplete: "organization", required: true },
  { name: "email", label: "Work Email", type: "email", autoComplete: "email", required: true },
  { name: "phone", label: "Phone Number", type: "tel", autoComplete: "tel", required: true },
  { name: "city", label: "City / Location", autoComplete: "address-level2" },
  { name: "users", label: "Number of Users", type: "number", min: 1 },
];

const EMPTY_ENQUIRY = { name: "", company: "", email: "", phone: "", city: "", users: "", message: "" };

const INPUT_CLASS =
  "w-full px-4 py-3 text-sm text-white placeholder-gray-500 transition border rounded-xl border-white/10 bg-white/[0.04] focus:outline-none focus:border-cyan-400/50 focus:bg-white/[0.06]";

const limitValue = (plan, key) => plan.limits[key] ?? "—";

/* =========================================================
   PRODUCT DATA
========================================================= */

export const products = [
  {
    id: "crm-saas",
    badge: "Customer Relationship Platform",
    title: "ReadyTech CRM",
    shortTitle: "CRM SaaS",
    description:
      "A cloud CRM to manage leads, contacts, deals and sales pipelines in one place — with built-in AI assistance for your sales team.",
    image:
      "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1600&q=80",
    url: SUBSCRIPTION_ACCESS_PATH,
    pricing: CRM_PRICING,
    icon: <FaHandshake />,
    gradient: "from-blue-400 via-indigo-500 to-violet-500",

    features: [
      "Lead Management",
      "Contact & Account Management",
      "Deal & Pipeline Management",
      "Email Templates & Integration",
      "Activities, Tasks & Follow-ups",
      "Workflow Automation",
      "Reports & Analytics",
      "AI Sales Assistant",
    ],

    modules: [
      {
        title: "Leads",
        description: "Capture leads from multiple sources and track them in one place.",
        icon: <FaBullseye />,
      },
      {
        title: "Contacts & Accounts",
        description: "Keep every contact, company and interaction organized.",
        icon: <FaUsers />,
      },
      {
        title: "Deals & Pipelines",
        description: "Move opportunities through your sales pipelines stage by stage.",
        icon: <FaChartLine />,
      },
      {
        title: "Activities",
        description: "Manage tasks, follow-ups and calendar activity for your team.",
        icon: <FaCalendarCheck />,
      },
      {
        title: "Automation",
        description: "Automate routine sales workflows and lead handling.",
        icon: <FaCogs />,
      },
      {
        title: "AI Assistance",
        description: "Use AI to support your sales team's everyday work.",
        icon: <FaRobot />,
      },
    ],
  },

  {
    id: "erp-saas",
    badge: "Business Operations Platform",
    title: "ReadyTech ERP",
    shortTitle: "ERP SaaS",
    description:
      "A cloud ERP to run inventory, purchasing, sales, finance, HR and projects across your companies, branches and warehouses — with built-in AI assistance.",
    image:
      "https://images.unsplash.com/photo-1553413077-190dd305871c?auto=format&fit=crop&w=1600&q=80",
    url: SUBSCRIPTION_ACCESS_PATH,
    pricing: ERP_PRICING,
    icon: <FaBoxes />,
    gradient: "from-emerald-400 via-teal-500 to-cyan-500",

    features: [
      "Company & Branch Management",
      "Multi-Warehouse Inventory",
      "Purchase & Sales Management",
      "Invoicing & Payment Tracking",
      "Tax/GST & Financial Reports",
      "HR, Payroll & Attendance",
      "Workflow Automation",
      "AI Business Insights",
    ],

    modules: [
      {
        title: "Inventory",
        description:
          "Manage items and stock across one or more warehouses.",
        icon: <FaBoxes />,
      },
      {
        title: "Purchase & Sales",
        description:
          "Handle vendors, purchases, quotations, sales orders and invoices.",
        icon: <FaShoppingCart />,
      },
      {
        title: "Finance & GST",
        description:
          "Track payments and expenses, manage Tax/GST and view financial reports.",
        icon: <FaFileInvoiceDollar />,
      },
      {
        title: "HR & Payroll",
        description:
          "Manage employees, attendance, leave and payroll.",
        icon: <FaUserTie />,
      },
      {
        title: "Projects & Workflows",
        description:
          "Organize projects and automate routine business workflows.",
        icon: <FaCogs />,
      },
      {
        title: "AI Insights",
        description:
          "Use AI for business insights, data summaries and workflow assistance.",
        icon: <FaRobot />,
      },
    ],
  },

  {
    id: "crm-erp",
    badge: "Business Management Platform",
    title: "ReadyTech CRM & ERP",
    shortTitle: "CRM & ERP",
    description:
      "A powerful all-in-one business management platform designed to manage customers, sales, inventory, finance, operations and business workflows from one intelligent system.",
    image:
      "https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1600&q=80",
    url: COMBO_PRODUCT_URL,
    pricing: COMBO_PRICING,
    icon: <FaLayerGroup />,
    gradient: "from-cyan-400 via-blue-500 to-purple-500",

    features: [
      "Customer & Client Management",
      "Lead & Opportunity Management",
      "Sales & Quotation Management",
      "Invoice & Payment Management",
      "Product & Inventory Management",
      "Purchase & Vendor Management",
      "Reports & Business Analytics",
      "Role-Based User Access",
    ],

    modules: [
      {
        title: "CRM",
        description:
          "Manage leads, clients, contacts, opportunities and complete customer relationships.",
        icon: <FaUsers />,
      },
      {
        title: "Sales",
        description:
          "Manage quotations, sales workflows, invoices and customer transactions.",
        icon: <FaShoppingCart />,
      },
      {
        title: "Inventory",
        description:
          "Track products, stock levels, reserved stock, movements and inventory value.",
        icon: <FaBoxes />,
      },
      {
        title: "Finance",
        description:
          "Manage invoices, payments, financial information and business reports.",
        icon: <FaFileInvoiceDollar />,
      },
      {
        title: "Purchases",
        description:
          "Manage vendors, purchase orders and procurement workflows efficiently.",
        icon: <FaHandshake />,
      },
      {
        title: "Analytics",
        description:
          "Turn operational data into meaningful reports and business insights.",
        icon: <FaChartPie />,
      },
    ],
  },

  {
    id: "growth-suite",
    badge: "Business Growth Platform",
    title: "ReadyTech Growth Suite",
    shortTitle: "Growth Suite",
    description:
      "A modern growth-focused platform designed to help businesses organize their growth activities, improve productivity and build stronger customer engagement.",
    image:
      "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1600&q=80",
    url: GROWTH_PRODUCT_URL,
    pricing: SAAS_PRICING,
    icon: <FaRocket />,
    gradient: "from-purple-400 via-fuchsia-500 to-pink-500",

    features: [
      "Business Growth Management",
      "Customer Engagement",
      "Performance Tracking",
      "Business Insights",
      "Team Productivity",
      "Growth Planning",
      "Activity Management",
      "Scalable Business Workflows",
    ],

    modules: [
      {
        title: "Growth",
        description:
          "Organize growth initiatives and monitor business progress in one place.",
        icon: <FaChartLine />,
      },
      {
        title: "Customers",
        description:
          "Build stronger customer relationships with organized engagement workflows.",
        icon: <FaUsers />,
      },
      {
        title: "Performance",
        description:
          "Monitor important business activities and performance indicators.",
        icon: <FaBullseye />,
      },
      {
        title: "Productivity",
        description:
          "Help teams stay organized and focused on business priorities.",
        icon: <FaCalendarCheck />,
      },
      {
        title: "Insights",
        description:
          "Understand business activity through useful reports and insights.",
        icon: <FaChartPie />,
      },
      {
        title: "Automation",
        description:
          "Streamline repetitive workflows and improve operational efficiency.",
        icon: <FaCogs />,
      },
    ],
  },
];

/* =========================================================
   REUSABLE COMPONENTS
========================================================= */

const ProductButton = ({ url, children = "Open Product" }) => {
  const handleOpen = () => {
    if (!url) {
      alert("Product website URL is not configured yet.");
      return;
    }
    // Paid products: in-app route to My Subscriptions (access checked by the backend).
    if (url.startsWith("/")) {
      window.location.assign(url);
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <button
      onClick={handleOpen}
      className="inline-flex items-center justify-center gap-2 px-6 py-3 font-semibold text-black transition-all duration-300 bg-white rounded-xl hover:scale-[1.03] hover:shadow-xl"
    >
      {children}
      <FaArrowRight className="text-sm" />
    </button>
  );
};

const FeatureItem = ({ children }) => (
  <div className="flex items-start gap-3">
    <FaCheckCircle className="flex-shrink-0 mt-1 text-cyan-400" />
    <span className="text-sm leading-6 text-gray-300">{children}</span>
  </div>
);

const ModuleCard = ({ item }) => (
  <motion.div
    whileHover={{ y: -6 }}
    transition={{ duration: 0.25 }}
    className="p-5 transition-all duration-300 border rounded-2xl border-white/10 bg-white/[0.04] backdrop-blur-xl hover:bg-white/[0.07] hover:border-cyan-400/20"
  >
    <div className="flex items-center justify-center mb-4 text-lg w-11 h-11 rounded-xl bg-cyan-400/10 text-cyan-300">
      {item.icon}
    </div>

    <h4 className="text-base font-semibold text-white">{item.title}</h4>

    <p className="mt-2 text-sm leading-6 text-gray-400">
      {item.description}
    </p>
  </motion.div>
);

// Plan-wise values from the comparison rows, grouped by section (sections with no rows are dropped)
const planDetailGroups = (pricing, index) =>
  pricing.comparison.reduce((groups, row) => {
    if (row.section) groups.push({ section: row.section, items: [] });
    else groups[groups.length - 1]?.items.push({ label: row.label, value: row.values[index] });
    return groups;
  }, []).filter((g) => g.items.length);

const PlanDetails = ({ pricing, index }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-5 border-t border-white/10">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center justify-between w-full pt-4 text-sm font-semibold transition text-cyan-300 hover:text-cyan-200"
      >
        {open ? "Hide Full Plan Details" : "View Full Plan Details"}
        <FaChevronDown className={`text-xs transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="mt-4 space-y-4">
          {planDetailGroups(pricing, index).map((group) => (
            <div key={group.section}>
              <p className="mb-1.5 text-[11px] font-semibold tracking-widest uppercase text-cyan-400">
                {group.section}
              </p>
              <dl className="space-y-1.5">
                {group.items.map(({ label, value }) => (
                  <div key={label} className="flex items-start justify-between gap-3 text-xs">
                    <dt className="text-gray-400">{label}</dt>
                    <dd className={`text-right ${value == null ? "text-gray-600" : "text-white font-medium"}`}>
                      {value === true ? "Included" : value ?? "Not included"}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};


const PlanCard = ({ plan, index, pricing, onChoose }) => (
  <div
    className={`relative flex flex-col p-6 border rounded-2xl backdrop-blur-xl ${
      plan.popular
        ? "border-cyan-400/40 bg-cyan-400/[0.06] shadow-[0_0_40px_-12px_rgba(34,211,238,0.45)]"
        : "border-white/10 bg-white/[0.04]"
    }`}
  >
    {plan.popular && (
      <span className="absolute inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-black -translate-x-1/2 rounded-full -top-3 left-1/2 bg-gradient-to-r from-cyan-400 to-blue-500">
        <FaStar className="text-[10px]" />
        {plan.badge || "Most Popular"}
      </span>
    )}

    <span className="self-start px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase border rounded-full text-cyan-300 border-cyan-400/20 bg-cyan-400/10">
      {pricing.label}
    </span>

    <h4 className="mt-3 text-lg font-bold text-white">{plan.name}</h4>

    {plan.idealFor && (
      <p className="mt-1 text-sm leading-6 text-gray-400">
        {plan.idealFor}
      </p>
    )}

    <div className="mt-5">
      <span className="text-3xl font-extrabold text-white">
        {plan.price}
      </span>

      {plan.period && (
        <span className="text-sm text-gray-500">{plan.period}</span>
      )}

      {plan.priceNote && (
        <p className="mt-1 text-xs text-gray-500">{plan.priceNote}</p>
      )}

      {plan.savings && (
        <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
          <span className="text-gray-500 line-through">
            {plan.savings.normal}/month
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 font-semibold rounded-full text-emerald-300 bg-emerald-400/10 border border-emerald-400/20">
            <FaTag className="text-[10px]" />
            Save {plan.savings.amount} ({plan.savings.percent})
          </span>
        </div>
      )}
    </div>

    <div className="mt-6 space-y-2.5">
      {pricing.limits.map((limit) => (
        <div
          key={limit.key}
          className="flex items-center justify-between gap-3 text-sm"
        >
          <span className="flex items-center gap-2 text-gray-400">
            <span className="text-cyan-400">{limit.icon}</span>
            {limit.label}
          </span>

          <span className="font-semibold text-right text-white">
            {limitValue(plan, limit.key)}
          </span>
        </div>
      ))}
    </div>

    {/* AI Allocation - Supports CRM, ERP objects and Growth Suite strings */}
    {plan.ai && (
      <div className="flex items-start gap-3 p-3 mt-6 border rounded-xl border-purple-400/20 bg-purple-400/[0.06]">
        <FaRobot className="flex-shrink-0 mt-1 text-purple-300" />

        <div className="min-w-0">
          {typeof plan.ai === "string" ? (
            <>
              <p className="text-sm font-semibold text-white">
                {plan.ai}
              </p>

              {plan.aiNote && (
                <p className="mt-0.5 text-xs text-gray-400">
                  {plan.aiNote}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-white">
                {plan.ai.points} AI Points / month
              </p>

              <p className="mt-0.5 text-xs text-gray-400">
                {plan.ai.tokenBudget} tokens · Warning at {plan.ai.warning}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                {plan.ai.primaryUse}
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Model: {plan.ai.modelRouting}
              </p>
            </>
          )}
        </div>
      </div>
    )}

    <div className="mt-4 space-y-2">
      {plan.perks.map((perk) => (
        <FeatureItem key={perk}>{perk}</FeatureItem>
      ))}
    </div>

    <PlanDetails pricing={pricing} index={index} />

    <div className="pt-6 mt-auto">
      <button
        onClick={() => onChoose(plan)}
        className={`inline-flex items-center justify-center w-full gap-2 px-5 py-3 font-semibold transition rounded-xl hover:scale-[1.02] ${
          plan.popular
            ? "text-black bg-gradient-to-r from-cyan-400 to-blue-500"
            : "text-white border border-white/10 bg-white/5 hover:bg-white/10"
        }`}
      >
        Choose Plan
        <FaArrowRight className="text-sm" />
      </button>
    </div>
  </div>
);


const ComparisonCell = ({ value }) => {
  if (value === true) return <FaCheckCircle className="mx-auto text-cyan-400" />;
  if (value == null) return <span className="text-gray-600">—</span>;
  return value;
};

const SimpleTable = ({ title, subtitle, table, highlight = [] }) => (
  <div className="mt-12">
    <h4 className="text-xl font-bold text-white">{title}</h4>
    {subtitle && <p className="mt-2 text-sm text-gray-500">{subtitle}</p>}

    <div className="mt-6 overflow-x-auto border rounded-2xl border-white/10">
      <table className="w-full min-w-[720px] text-sm text-left">
        <thead>
          <tr className="border-b border-white/10 bg-white/[0.04]">
            <th className="p-4 font-semibold text-gray-300">Plan</th>
            {table.columns.map((col, i) => (
              <th
                key={col}
                className={`p-4 font-semibold text-center ${highlight.includes(i) ? "text-emerald-300" : "text-white"}`}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => (
            <tr key={row.plan} className="border-t border-white/5">
              <td className="p-4 font-semibold text-white">{row.plan}</td>
              {row.values.map((value, i) => (
                <td
                  key={table.columns[i]}
                  className={`p-4 text-center ${highlight.includes(i) ? "text-emerald-200 font-semibold bg-emerald-400/[0.04]" : "text-gray-300"}`}
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const AiPointsGuide = ({ policies }) => (
  <div className="p-6 mt-12 border rounded-2xl border-purple-400/20 bg-purple-400/[0.05]">
    <div className="flex items-center gap-3">
      <div className="flex items-center justify-center w-10 h-10 text-purple-300 rounded-xl bg-purple-400/10">
        <FaRobot />
      </div>
      <div>
        <h4 className="text-xl font-bold text-white">How AI Points Work</h4>
        <p className="text-sm text-gray-400">A simple guide to your AI allowance, usage alerts and top-ups.</p>
      </div>
    </div>

    <div className="grid gap-4 mt-6 sm:grid-cols-2 lg:grid-cols-4">
      {policies.map(({ title, text }) => (
        <div key={title} className="p-4 border rounded-xl border-white/10 bg-white/[0.03]">
          <p className="text-sm font-semibold text-white">{title}</p>
          <p className="mt-1.5 text-xs leading-5 text-gray-400">{text}</p>
        </div>
      ))}
    </div>
  </div>
);

const ComparisonTable = ({ pricing }) => {
  const [collapsed, setCollapsed] = useState([]);
  const toggle = (section) =>
    setCollapsed((prev) => (prev.includes(section) ? prev.filter((s) => s !== section) : [...prev, section]));

  let currentSection = null;

  return (
    <div className="mt-12">
      <h4 className="text-xl font-bold text-white">Detailed Feature Comparison</h4>
      <p className="mt-2 text-sm text-gray-500">
        Compare every plan side by side. Click a section heading to collapse or expand it.
      </p>

      <div className="mt-6 overflow-x-auto border rounded-2xl border-white/10">
        <table className="w-full min-w-[720px] text-sm text-left">
          <thead>
            <tr className="border-b border-white/10 bg-white/[0.04]">
              <th className="p-4 font-semibold text-gray-300">Feature</th>
              {pricing.plans.map((p) => (
                <th
                  key={p.id}
                  className={`p-4 font-semibold text-center ${p.popular ? "text-cyan-300 bg-cyan-400/[0.06]" : "text-white"}`}
                >
                  {p.name}
                  <span className="block mt-0.5 text-xs font-normal text-gray-400">
                    {p.price}{p.period}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pricing.comparison.map((row, index) => {
              if (row.section) currentSection = row.section;
              else if (collapsed.includes(currentSection)) return null;

              return row.section ? (
                <tr key={row.section} className="bg-white/[0.02]">
                  <td colSpan={pricing.plans.length + 1} className="p-0">
                    <button
                      type="button"
                      onClick={() => toggle(row.section)}
                      aria-expanded={!collapsed.includes(row.section)}
                      className="flex items-center justify-between w-full px-4 py-2 text-xs font-semibold tracking-widest uppercase transition text-cyan-400 hover:text-cyan-300"
                    >
                      {row.section}
                      <FaChevronDown
                        className={`transition-transform ${collapsed.includes(row.section) ? "-rotate-90" : ""}`}
                      />
                    </button>
                  </td>
                </tr>
              ) : (
                <tr key={`${row.label}-${index}`} className="border-t border-white/5">
                  <td className="p-4 text-gray-400">{row.label}</td>
                  {pricing.plans.map((p, i) => (
                    <td key={p.id} className={`p-4 text-center text-gray-200 ${p.popular ? "bg-cyan-400/[0.04]" : ""}`}>
                      <ComparisonCell value={row.values[i]} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const PlanSummary = ({ plan, pricing }) => (
  <div className="p-6 border h-fit rounded-2xl border-cyan-400/30 bg-cyan-400/[0.05]">
    <span className="text-xs font-semibold tracking-widest uppercase text-cyan-400">Selected Plan</span>
    <h4 className="mt-2 text-xl font-bold text-white">{pricing.label} — {plan.name}</h4>
    <div className="mt-3">
      <span className="text-2xl font-extrabold text-white">{plan.price}</span>
      {plan.period && <span className="text-sm text-gray-500">{plan.period}</span>}
      {plan.priceNote && <p className="mt-1 text-xs text-gray-500">{plan.priceNote}</p>}
    </div>
    <div className="pt-4 mt-4 space-y-2.5 border-t border-white/10">
      {pricing.limits.map((limit) => (
        <div key={limit.key} className="flex items-center justify-between gap-3 text-sm">
          <span className="text-gray-400">{limit.label}</span>
          <span className="font-semibold text-right text-white">{limitValue(plan, limit.key)}</span>
        </div>
      ))}
      {plan.ai && (
        <div className="flex items-start justify-between gap-3 text-sm">
          <span className="text-gray-400">AI</span>
          <span className="font-semibold text-right text-white">
            {typeof plan.ai === "string" ? (
              <>
                {plan.ai}
                {plan.aiNote && (
                  <span className="block text-xs font-normal text-gray-400">
                    {plan.aiNote}
                  </span>
                )}
              </>
            ) : (
              <>
                {plan.ai.points} AI Points / month
                <span className="block text-xs font-normal text-gray-400">
                  {plan.ai.tokenBudget} tokens
                </span>
                <span className="block text-xs font-normal text-gray-400">
                  Warning at {plan.ai.warning} · Top-up: {plan.ai.topUp}
                </span>
                <span className="block text-xs font-normal text-gray-400">
                  {plan.ai.primaryUse}
                </span>
                <span className="block text-xs font-normal text-gray-400">
                  Model: {plan.ai.modelRouting}
                </span>
              </>
            )}
            {plan.aiNote && <span className="block text-xs font-normal text-gray-400">{plan.aiNote}</span>}
          </span>
        </div>
      )}
    </div>
    <p className="flex items-center gap-2 mt-5 text-xs text-gray-400">
      <FaLayerGroup className="text-cyan-400" />
      {pricing.summaryNote}
    </p>
  </div>
);

const EnquiryForm = ({ plan, pricing, onBack, onClose }) => {
  const [form, setForm] = useState(EMPTY_ENQUIRY);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus("sending");
    setError("");

    const limits = pricing.limits
      .map((l) => `${l.label}: ${limitValue(plan, l.key)}`)
      .concat(plan.ai ? `AI: ${plan.ai}${plan.aiNote ? ` (${plan.aiNote})` : ""}` : [])
      .join(", ");

    try {
      await axios.post(`${API_BASE_URL}/contact`, {
        name: form.name,
        email: form.email,
        phone: form.phone,
        subject: `${pricing.label} — ${plan.name} Plan Enquiry`,
        message: [
          `Plan: ${pricing.label} — ${plan.name} (${plan.price}${plan.period}${plan.priceNote ? `, ${plan.priceNote}` : ""})`,
          `Included: ${limits}`,
          `Company: ${form.company}`,
          `City/Location: ${form.city || "Not specified"}`,
          `Number of Users: ${form.users || "Not specified"}`,
          `Requirements: ${form.message || "—"}`,
        ].join("\n"),
      });
      setStatus("success");
    } catch (err) {
      setError(err.response?.data?.msg || "Unable to submit your request. Please try again.");
      setStatus("idle");
    }
  };

  if (status === "success") {
    return (
      <div className="max-w-xl py-10 mx-auto text-center">
        <div className="flex items-center justify-center w-16 h-16 mx-auto mb-6 text-2xl rounded-2xl bg-cyan-400/10 text-cyan-300">
          <FaCheckCircle />
        </div>
        <h3 className="text-2xl font-bold text-white md:text-3xl">Request Submitted Successfully!</h3>
        <p className="mt-4 text-sm leading-7 text-gray-400 md:text-base">
          Thank you for your interest in Ready Tech Solutions. Our team will
          review your requirements and contact you shortly.
        </p>
        <div className="flex flex-wrap justify-center gap-3 mt-8">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-2 px-6 py-3 font-semibold text-white transition border rounded-xl border-white/10 bg-white/5 hover:bg-white/10"
          >
            <FaArrowLeft className="text-sm" />
            Back to Plans
          </button>
          <button
            onClick={onClose}
            className="px-6 py-3 font-semibold text-black transition rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:scale-[1.02]"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white"
      >
        <FaArrowLeft className="text-xs" />
        Back to plans
      </button>

      <div className="grid gap-8 mt-6 lg:grid-cols-[320px_1fr]">
        <PlanSummary plan={plan} pricing={pricing} />

        {/* Enquiry form */}
        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          {ENQUIRY_FIELDS.map(({ name, label, ...rest }) => (
            <label key={name} className="text-sm text-gray-300">
              {label}
              {rest.required && <span className="text-cyan-400"> *</span>}
              <input
                name={name}
                value={form[name]}
                onChange={handleChange}
                placeholder={label}
                type={rest.type || "text"}
                className={`${INPUT_CLASS} mt-1.5`}
                {...rest}
              />
            </label>
          ))}

          <label className="text-sm text-gray-300 sm:col-span-2">
            Requirements / Message
            <textarea
              name="message"
              rows={4}
              value={form.message}
              onChange={handleChange}
              placeholder="Tell us about your business and what you need"
              className={`${INPUT_CLASS} mt-1.5 resize-none`}
            />
          </label>

          {error && <p className="text-sm text-red-400 sm:col-span-2">{error}</p>}

          <button
            type="submit"
            disabled={status === "sending"}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 font-semibold text-black transition rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:scale-[1.01] disabled:opacity-60 disabled:hover:scale-100 sm:col-span-2"
          >
            {status === "sending" ? "Submitting..." : "Request Access"}
            {status !== "sending" && <FaArrowRight className="text-sm" />}
          </button>
        </form>
      </div>
    </div>
  );
};

const PlanModal = ({ pricing, onClose }) => {
  const [selectedPlan, setSelectedPlan] = useState(null);
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const selectPlan = (plan) => {
    setSelectedPlan(plan);
    panelRef.current?.scrollTo({ top: 0 });
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm"
    >
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={pricing.title}
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97 }}
        transition={{ duration: 0.3 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-7xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 md:p-10 border rounded-3xl md:rounded-[2rem] border-white/10 bg-[#070b1d]"
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute flex items-center justify-center w-10 h-10 text-gray-300 transition border rounded-xl top-4 right-4 md:top-5 md:right-5 border-white/10 bg-white/5 hover:bg-white/10"
        >
          <FaTimes />
        </button>

        <div className="max-w-2xl pr-12">
          <span className="text-sm font-semibold tracking-widest uppercase text-cyan-400">
            {pricing.title}
          </span>
          <h3 className="mt-2 text-2xl font-bold text-white md:text-3xl">
            {selectedPlan ? "Request access to your plan" : pricing.heading}
          </h3>
          {!selectedPlan && (
            <p className="mt-3 text-sm leading-6 text-gray-400">{pricing.intro}</p>
          )}
        </div>

        <div className="mt-8">
          {selectedPlan && pricing.billing?.enabled && selectedPlan.billingPlan ? (
            <SubscriptionCheckout
              plan={selectedPlan}
              pricing={pricing}
              onBack={() => setSelectedPlan(null)}
              summary={<PlanSummary plan={selectedPlan} pricing={pricing} />}
            />
          ) : selectedPlan ? (
            <EnquiryForm
              plan={selectedPlan}
              pricing={pricing}
              onBack={() => setSelectedPlan(null)}
              onClose={onClose}
            />
          ) : (
            <>
              <div className="grid gap-5 pt-4 sm:grid-cols-2 xl:grid-cols-4">
                {pricing.plans.map((plan, index) => (
                  <PlanCard key={plan.id} plan={plan} index={index} pricing={pricing} onChoose={selectPlan} />
                ))}
              </div>

              <div className="p-4 mt-8 space-y-2 border rounded-2xl border-white/10 bg-white/[0.03]">
                {pricing.notes.map((note) => (
                  <p key={note} className="flex items-start gap-2 text-xs leading-5 text-gray-400">
                    <FaShieldAlt className="flex-shrink-0 mt-0.5 text-cyan-400" />
                    {note}
                  </p>
                ))}
              </div>

              {pricing.priceComparison && (
                <SimpleTable
                  title="Combo Savings: ERP vs CRM vs Combo"
                  subtitle="Buy CRM and ERP together and save 12.5% every month compared with buying them separately."
                  table={pricing.priceComparison}
                  highlight={[3, 4, 5]}
                />
              )}

              {pricing.aiPolicies && <AiPointsGuide policies={pricing.aiPolicies} />}

              {pricing.aiPlans && (
                <SimpleTable
                  title="AI Points by Plan"
                  subtitle="Your monthly AI allowance and what it is mainly used for on each Combo plan."
                  table={pricing.aiPlans}
                  highlight={[1]}
                />
              )}

              <ComparisonTable pricing={pricing} />
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};


function mergePublishedProduct(base, remote) {
  if (Array.isArray(remote)) {
    return remote.map((item, index) =>
      mergePublishedProduct(Array.isArray(base) ? base[index] : undefined, item)
    );
  }
  if (remote && typeof remote === "object") {
    const result = { ...(base && typeof base === "object" ? base : {}) };
    Object.entries(remote).forEach(([key, value]) => {
      result[key] = mergePublishedProduct(result[key], value);
    });
    return result;
  }
  return remote === undefined ? base : remote;
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function Products() {
  const [planProduct, setPlanProduct] = useState(null);
  const [displayProducts, setDisplayProducts] = useState(products);

  useEffect(() => {
    let active = true;
    const api = import.meta.env.MODE === "development"
      ? "http://localhost:5000/api"
      : "https://readytech-websites.onrender.com/api";

    fetch(`${api}/products/public`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Published catalogue unavailable");
        return response.json();
      })
      .then((data) => {
        const published = data?.products;
        if (!active || !Array.isArray(published) || !published.length) return;

        setDisplayProducts(products.map((base) => {
          const remote = published.find((item) => item.id === base.id);
          if (!remote) return base;

          const merged = mergePublishedProduct(base, remote);

          // Checkout identifiers are code-owned, not public catalogue fields.
          if (base.id === "crm-erp" && base.pricing?.billing) {
            merged.pricing = {
              ...merged.pricing,
              billing: base.pricing.billing,
              plans: (merged.pricing?.plans || []).map((plan) => {
                const localPlan = base.pricing.plans?.find(
                  (item) => item.id === plan.id
                );
                if (!localPlan) return plan;

                const nextPlan = { ...plan };
                delete nextPlan.billingPlan;

                if (Object.prototype.hasOwnProperty.call(localPlan, "billingPlan")) {
                  nextPlan.billingPlan = localPlan.billingPlan;
                }

                return nextPlan;
              }),
            };
          }

          return merged;
        }));
      })
      .catch((error) => {
        console.warn("Using built-in product catalogue:", error.message);
      });

    return () => { active = false; };
  }, []);

  return (
    <>
      <Helmet>
        <title>Products | Ready Tech Solutions</title>

        <meta
          name="description"
          content="Explore Ready Tech Solutions products including CRM, ERP and business growth platforms designed to simplify operations and accelerate business growth."
        />

        <meta
          name="keywords"
          content="Ready Tech Solutions Products, CRM, ERP, Growth Suite, Business Management Software, CRM ERP Software, Business Automation"
        />
      </Helmet>

      {/* =====================================================
          BACKGROUND
      ===================================================== */}

      <div className="fixed inset-0 overflow-hidden -z-10">
        <div className="absolute w-[550px] h-[550px] bg-cyan-500/10 blur-3xl rounded-full top-[-180px] left-[-150px]" />

        <div className="absolute w-[500px] h-[500px] bg-purple-500/10 blur-3xl rounded-full top-[35%] right-[-180px]" />

        <div className="absolute w-[450px] h-[450px] bg-blue-500/10 blur-3xl rounded-full bottom-[-150px] left-[20%]" />
      </div>

      <main className="relative min-h-screen text-white">
        <div className="px-5 mx-auto max-w-7xl sm:px-6 lg:px-8">

          {/* =================================================
              HERO
          ================================================= */}

          <section className="relative py-24 text-center md:py-32">

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="inline-flex items-center gap-2 px-4 py-2 mb-6 text-sm font-medium border rounded-full border-cyan-400/20 bg-cyan-400/10 text-cyan-300"
            >
              <FaRocket />

              Built for Modern Businesses
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 25 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.1 }}
              className="text-4xl font-extrabold leading-tight md:text-6xl"
            >
              Powerful Products for
              <span className="block text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-500">
                Smarter Business Growth
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.2 }}
              className="max-w-3xl mx-auto mt-6 text-base leading-8 text-gray-400 md:text-lg"
            >
              Welcome to Ready Tech Solutions Products — a growing ecosystem
              of modern business platforms built to simplify operations,
              improve productivity and help organizations scale with confidence.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="flex flex-wrap justify-center gap-4 mt-8"
            >
              <a
                href="#products"
                className="inline-flex items-center gap-2 px-6 py-3 font-semibold text-black transition rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:scale-[1.03]"
              >
                Explore Products
                <FaArrowRight />
              </a>

              <a
                href="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 font-semibold text-white transition border rounded-xl border-white/10 bg-white/5 hover:bg-white/10"
              >
                Talk to Our Team
              </a>
            </motion.div>
          </section>

          {/* =================================================
              WELCOME / INTRO
          ================================================= */}

          <section className="pb-24">

            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="p-8 text-center border md:p-12 rounded-3xl border-white/10 bg-white/[0.035] backdrop-blur-xl"
            >
              <div className="flex items-center justify-center w-16 h-16 mx-auto mb-6 text-2xl rounded-2xl bg-gradient-to-br from-cyan-400/20 to-purple-500/20 text-cyan-300">
                <FaLayerGroup />
              </div>

              <h2 className="text-2xl font-bold md:text-3xl">
                Welcome to the Ready Tech Solutions Product Ecosystem
              </h2>

              <p className="max-w-3xl mx-auto mt-5 text-sm leading-7 text-gray-400 md:text-base">
                We don't just build software — we build digital products that
                solve real business problems. From customer relationships and
                sales to inventory, finance and growth, our platforms are
                designed with modern technology, intuitive experiences and
                scalable architecture.
              </p>
            </motion.div>

          </section>

          {/* =================================================
              PRODUCTS
          ================================================= */}

          <section id="products" className="pb-28">

            <div className="mb-12 text-center">

              <span className="text-sm font-semibold tracking-widest uppercase text-cyan-400">
                Our Products
              </span>

              <h2 className="mt-3 text-3xl font-bold md:text-4xl">
                Built to Solve Real Business Challenges
              </h2>

              <p className="max-w-2xl mx-auto mt-4 text-gray-400">
                Explore our business platforms and discover solutions built
                around the way modern organizations actually work.
              </p>

            </div>

            <div className="space-y-10">

              {displayProducts.map((product, index) => (

                <motion.article
                  key={product.id}
                  initial={{ opacity: 0, y: 40 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.6 }}
                  className="relative overflow-hidden border rounded-[2rem] border-white/10 bg-white/[0.035] backdrop-blur-xl"
                >

                  {/* Product glow */}

                  <div
                    className={`absolute w-96 h-96 bg-gradient-to-r ${product.gradient} opacity-[0.07] blur-3xl rounded-full ${
                      index % 2 === 0
                        ? "top-[-180px] right-[-100px]"
                        : "bottom-[-180px] left-[-100px]"
                    }`}
                  />

                  <div className="relative grid lg:grid-cols-2">

                    {/* PRODUCT IMAGE */}

                    <div
                      className={`relative min-h-[320px] lg:min-h-[520px] overflow-hidden ${
                        index % 2 !== 0 ? "lg:order-2" : ""
                      }`}
                    >

                      <img
                        src={product.image}
                        alt={product.title}
                        className="absolute inset-0 object-cover w-full h-full transition duration-700 hover:scale-105"
                      />

                      <div className="absolute inset-0 bg-gradient-to-t from-[#050816] via-[#050816]/50 to-transparent" />

                      <div className="absolute inset-x-0 bottom-0 p-7 md:p-10">

                        <div
                          className={`flex items-center justify-center w-14 h-14 mb-5 text-xl rounded-2xl bg-gradient-to-br ${product.gradient}`}
                        >
                          {product.icon}
                        </div>

                        <span className="text-xs font-semibold tracking-widest uppercase text-cyan-300">
                          {product.badge}
                        </span>

                        <h3 className="mt-2 text-3xl font-bold md:text-4xl">
                          {product.shortTitle}
                        </h3>

                      </div>

                    </div>

                    {/* PRODUCT CONTENT */}

                    <div
                      className={`p-7 md:p-10 lg:p-12 ${
                        index % 2 !== 0 ? "lg:order-1" : ""
                      }`}
                    >

                      <div className="flex flex-wrap items-center gap-3">

                        <span
                          className={`px-3 py-1 text-xs font-semibold rounded-full bg-gradient-to-r ${product.gradient} text-black`}
                        >
                          Ready to Scale
                        </span>

                        <span className="px-3 py-1 text-xs text-gray-300 border rounded-full border-white/10 bg-white/5">
                          Enterprise Ready
                        </span>

                      </div>

                      <h3 className="mt-5 text-3xl font-bold md:text-4xl">
                        {product.title}
                      </h3>

                      <p className="mt-5 text-sm leading-7 text-gray-400 md:text-base">
                        {product.description}
                      </p>

                      <div className="grid gap-3 mt-7 sm:grid-cols-2">

                        {product.features.map((feature) => (
                          <FeatureItem key={feature}>
                            {feature}
                          </FeatureItem>
                        ))}

                      </div>

                      <div className="flex flex-wrap gap-3 mt-8">

                        {product.pricing ? (
                          <button
                            onClick={() => setPlanProduct(product)}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 font-semibold text-black transition-all duration-300 bg-white rounded-xl hover:scale-[1.03] hover:shadow-xl"
                          >
                            Access Product
                            <FaArrowRight className="text-sm" />
                          </button>
                        ) : (
                          <ProductButton url={product.url}>
                            Access Product
                          </ProductButton>
                        )}

                        <a
                          href="/contact"
                          className="inline-flex items-center justify-center gap-2 px-6 py-3 font-semibold text-white transition border rounded-xl border-white/10 bg-white/5 hover:bg-white/10"
                        >
                          Request Access
                          <FaArrowRight className="text-sm" />
                        </a>

                        {product.pricing && (
                          <button
                            onClick={() => setPlanProduct(product)}
                            className="inline-flex items-center justify-center gap-2 px-6 py-3 font-semibold transition border rounded-xl border-cyan-400/30 bg-cyan-400/10 text-cyan-300 hover:bg-cyan-400/20"
                          >
                            Plan Details
                            <FaLayerGroup className="text-sm" />
                          </button>
                        )}

                      </div>

                      <p className="flex items-center gap-2 mt-5 text-xs text-gray-500">
                        <FaShieldAlt className="text-cyan-400" />
                        Secure access • Cloud-ready • Scalable architecture
                      </p>

                    </div>

                  </div>

                  {/* MODULES */}

                  <div className="relative border-t p-7 md:p-10 border-white/10">

                    <div className="mb-7">

                      <h4 className="text-xl font-bold">
                        Platform Capabilities
                      </h4>

                      <p className="mt-2 text-sm text-gray-500">
                        Designed to bring your essential business workflows
                        together in one connected platform.
                      </p>

                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

                      {product.modules.map((module) => (
                        <ModuleCard
                          key={module.title}
                          item={module}
                        />
                      ))}

                    </div>

                  </div>

                </motion.article>

              ))}

            </div>

          </section>

          {/* =================================================
              WHY READY TECH
          ================================================= */}

          <section className="pb-28">

            <div className="mb-12 text-center">

              <span className="text-sm font-semibold tracking-widest text-purple-400 uppercase">
                Why Ready Tech Solutions
              </span>

              <h2 className="mt-3 text-3xl font-bold md:text-4xl">
                Technology Built Around Your Business
              </h2>

            </div>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">

              {[
                {
                  icon: <FaRocket />,
                  title: "Built for Growth",
                  desc: "Our products are designed to scale as your business grows.",
                },
                {
                  icon: <FaCogs />,
                  title: "Smart Workflows",
                  desc: "Reduce manual processes and bring business operations together.",
                },
                {
                  icon: <FaShieldAlt />,
                  title: "Secure Architecture",
                  desc: "Built with modern development practices and access control.",
                },
                {
                  icon: <FaHeadset />,
                  title: "Product Support",
                  desc: "Our team continues to support and improve the product ecosystem.",
                },
              ].map((item, index) => (

                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 25 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.08 }}
                  whileHover={{ y: -6 }}
                  className="p-6 border rounded-2xl border-white/10 bg-white/[0.035] backdrop-blur-xl"
                >

                  <div className="flex items-center justify-center w-12 h-12 mb-5 text-lg text-purple-300 rounded-xl bg-purple-400/10">
                    {item.icon}
                  </div>

                  <h3 className="font-semibold text-white">
                    {item.title}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-gray-400">
                    {item.desc}
                  </p>

                </motion.div>

              ))}

            </div>

          </section>

          {/* =================================================
              PRODUCT ECOSYSTEM
          ================================================= */}

          <section className="pb-28">

            <div className="relative p-8 overflow-hidden border md:p-12 rounded-[2rem] border-white/10 bg-gradient-to-br from-cyan-500/[0.08] via-white/[0.03] to-purple-500/[0.08]">

              <div className="absolute w-72 h-72 bg-cyan-500/10 blur-3xl rounded-full top-[-120px] right-[-80px]" />

              <div className="relative grid gap-10 lg:grid-cols-2 lg:items-center">

                <div>

                  <div className="flex items-center gap-3">

                    <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-cyan-400/10 text-cyan-300">
                      <FaGlobe />
                    </div>

                    <span className="text-sm font-semibold tracking-wider uppercase text-cyan-400">
                      Growing Ecosystem
                    </span>

                  </div>

                  <h2 className="mt-5 text-3xl font-bold md:text-4xl">
                    More Products.
                    <span className="block text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-400">
                      More Possibilities.
                    </span>
                  </h2>

                  <p className="mt-5 text-sm leading-7 text-gray-400 md:text-base">
                    Ready Tech Solutions is continuously building innovative
                    digital products for businesses across different industries.
                    Our product ecosystem is designed to evolve with emerging
                    technologies and changing business needs.
                  </p>

                  <div className="flex flex-wrap gap-3 mt-7">

                    <span className="px-4 py-2 text-sm text-gray-300 border rounded-full border-white/10 bg-white/5">
                      CRM
                    </span>

                    <span className="px-4 py-2 text-sm text-gray-300 border rounded-full border-white/10 bg-white/5">
                      ERP
                    </span>

                    <span className="px-4 py-2 text-sm text-gray-300 border rounded-full border-white/10 bg-white/5">
                      Business Automation
                    </span>

                    <span className="px-4 py-2 text-sm text-gray-300 border rounded-full border-white/10 bg-white/5">
                      Growth Solutions
                    </span>

                    <span className="px-4 py-2 text-sm text-gray-300 border rounded-full border-white/10 bg-white/5">
                      Custom Platforms
                    </span>

                  </div>

                </div>

                <div className="grid grid-cols-2 gap-4">

                  {[
                    {
                      number: "CRM",
                      label: "Customer Management",
                      icon: <FaUsers />,
                    },
                    {
                      number: "ERP",
                      label: "Business Operations",
                      icon: <FaLayerGroup />,
                    },
                    {
                      number: "AI",
                      label: "Intelligent Solutions",
                      icon: <FaChartLine />,
                    },
                    {
                      number: "∞",
                      label: "Built to Scale",
                      icon: <FaRocket />,
                    },
                  ].map((item) => (

                    <motion.div
                      key={item.number}
                      whileHover={{ scale: 1.03 }}
                      className="p-6 border rounded-2xl border-white/10 bg-black/20"
                    >

                      <div className="text-xl text-cyan-300">
                        {item.icon}
                      </div>

                      <div className="mt-4 text-2xl font-extrabold">
                        {item.number}
                      </div>

                      <div className="mt-1 text-xs text-gray-500">
                        {item.label}
                      </div>

                    </motion.div>

                  ))}

                </div>

              </div>

            </div>

          </section>

          {/* =================================================
              FINAL CTA
          ================================================= */}

          <section className="pb-24">

            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              className="relative p-10 overflow-hidden text-center border rounded-[2rem] md:p-16 border-white/10 bg-gradient-to-r from-cyan-500/10 via-purple-500/10 to-blue-500/10"
            >

              <div className="absolute w-80 h-80 bg-cyan-400/10 blur-3xl rounded-full top-[-180px] left-1/2 -translate-x-1/2" />

              <div className="relative">

                <div className="flex items-center justify-center w-16 h-16 mx-auto mb-6 text-2xl rounded-2xl bg-white/10 text-cyan-300">
                  <FaRocket />
                </div>

                <h2 className="text-3xl font-bold md:text-4xl">
                  Ready to Transform Your Business?
                </h2>

                <p className="max-w-2xl mx-auto mt-5 text-sm leading-7 text-gray-400 md:text-base">
                  Explore our products, request access or talk to the Ready
                  Tech Solutions team about a platform designed specifically
                  for your business needs.
                </p>

                <div className="flex flex-wrap justify-center gap-4 mt-8">

                  <a
                    href="/contact"
                    className="inline-flex items-center gap-2 px-7 py-3.5 font-semibold text-black transition rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:scale-[1.03]"
                  >
                    Talk to Our Team
                    <FaArrowRight />
                  </a>

                  <a
                    href="#products"
                    className="inline-flex items-center gap-2 px-7 py-3.5 font-semibold text-white transition border rounded-xl border-white/10 bg-white/5 hover:bg-white/10"
                  >
                    Explore Products
                  </a>

                </div>

              </div>

            </motion.div>

          </section>

        </div>
      </main>

      <AnimatePresence>
        {planProduct && (
          <PlanModal
            pricing={planProduct.pricing}
            onClose={() => setPlanProduct(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}