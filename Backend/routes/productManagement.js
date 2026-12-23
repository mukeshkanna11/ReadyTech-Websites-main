import express from "express";
import Product from "../models/Product.js";
import ProductChangeRequest from "../models/ProductChangeRequest.js";
import { requireAuth, requireAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

const ALLOWED_PRODUCTS = new Set([
  "crm-saas",
  "erp-saas",
  "crm-erp",
  "growth-suite",
]);

const requireEmployee = (req, res, next) => {
  if (req.user?.role !== "employee") {
    return res.status(403).json({ success: false, message: "Employee access only" });
  }
  next();
};

const validProductId = (id) => ALLOWED_PRODUCTS.has(id);

function immutableFieldsMatch(current, candidate) {
  if (!current || !candidate || typeof candidate !== "object") return false;

  if (candidate.id !== current.id || candidate.url !== current.url) return false;

  const oldBilling = current.pricing?.billing || {};
  const newBilling = candidate.pricing?.billing || {};

  if (
    oldBilling.product !== newBilling.product ||
    oldBilling.enabled !== newBilling.enabled
  ) return false;

  const oldPlans = current.pricing?.plans || [];
  const newPlans = candidate.pricing?.plans || [];

  if (oldPlans.length !== newPlans.length) return false;

  return oldPlans.every((oldPlan) => {
    const nextPlan = newPlans.find((plan) => plan.id === oldPlan.id);
    return nextPlan &&
      nextPlan.billingPlan === oldPlan.billingPlan;
  });
}

// Public website: published data only
router.get("/public", async (req, res) => {
  try {
    const products = await Product.find({}, {
      productId: 1,
      title: 1,
      published: 1,
      publishedAt: 1,
      _id: 0,
    }).lean();

    res.json({
      success: true,
      products: products.map((item) => item.published),
    });
  } catch (error) {
    console.error("Public products error:", error);
    res.status(500).json({ success: false, message: "Unable to load products" });
  }
});

// Admin: list drafts and published versions
router.get("/admin", requireAuth, requireAdmin, async (req, res) => {
  try {
    const products = await Product.find().sort({ title: 1 }).lean();
    res.json({ success: true, products });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to load product management" });
  }
});

// Admin: initialize once from the existing website catalogue
router.post("/admin/initialize", requireAuth, requireAdmin, async (req, res) => {
  try {
    const items = req.body?.products;

    if (!Array.isArray(items) || items.length !== 4) {
      return res.status(400).json({ success: false, message: "Exactly four products are required" });
    }

    const existingCount = await Product.countDocuments();
    if (existingCount > 0) {
      return res.status(409).json({
        success: false,
        message: "Product catalogue is already initialized",
      });
    }

    const seen = new Set();
    const records = [];

    for (const item of items) {
      if (!item || !validProductId(item.id) || seen.has(item.id) ||
          typeof item.title !== "string" || !item.pricing) {
        return res.status(400).json({ success: false, message: "Invalid product catalogue data" });
      }

      seen.add(item.id);
      records.push({
        productId: item.id,
        title: item.title,
        draft: item,
        published: item,
        updatedBy: String(req.user.id || ""),
        publishedBy: String(req.user.id || ""),
        publishedAt: new Date(),
      });
    }

    if (seen.size !== 4) {
      return res.status(400).json({ success: false, message: "All four products are required" });
    }

    await Product.insertMany(records);
    res.status(201).json({ success: true, message: "Product catalogue initialized" });
  } catch (error) {
    console.error("Product initialization error:", error);
    res.status(500).json({ success: false, message: "Unable to initialize catalogue" });
  }
});

// Admin: save a draft
router.put("/admin/:productId/draft", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { productId } = req.params;
    const draft = req.body?.draft;

    if (!validProductId(productId) || !draft || draft.id !== productId) {
      return res.status(400).json({ success: false, message: "Invalid product draft" });
    }

    const product = await Product.findOne({ productId });
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    if (!immutableFieldsMatch(product.published, draft)) {
      return res.status(400).json({
        success: false,
        message: "Product URL, billing identifiers, plan IDs and billing plan keys cannot be changed here",
      });
    }

    product.draft = draft;
    product.title = draft.title;
    product.updatedBy = String(req.user.id || "");
    await product.save();

    res.json({ success: true, message: "Draft saved", product });
  } catch (error) {
    console.error("Save product draft error:", error);
    res.status(500).json({ success: false, message: "Unable to save product draft" });
  }
});

// Admin: publish the saved draft
router.post("/admin/:productId/publish", requireAuth, requireAdmin, async (req, res) => {
  try {
    const product = await Product.findOne({ productId: req.params.productId });

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    if (!immutableFieldsMatch(product.published, product.draft)) {
      return res.status(400).json({ success: false, message: "Draft contains protected billing or URL changes" });
    }

    product.history.push({
      snapshot: product.published,
      publishedAt: product.publishedAt,
      publishedBy: product.publishedBy,
    });
    product.history = product.history.slice(-10);

    product.published = product.draft;
    product.publishedAt = new Date();
    product.publishedBy = String(req.user.id || "");
    await product.save();

    res.json({ success: true, message: "Product published successfully", product });
  } catch (error) {
    console.error("Publish product error:", error);
    res.status(500).json({ success: false, message: "Unable to publish product" });
  }
});

// Employee: published catalogue
router.get("/employee/catalog", requireAuth, requireEmployee, async (req, res) => {
  try {
    const products = await Product.find({}, {
      published: 1,
      publishedAt: 1,
      _id: 0,
    }).lean();

    res.json({ success: true, products: products.map((item) => item.published) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to load products" });
  }
});

// Employee: submit a change request
router.post("/employee/requests", requireAuth, requireEmployee, async (req, res) => {
  try {
    const { productId, message, proposedChanges = "" } = req.body || {};

    if (!validProductId(productId) || typeof message !== "string" ||
        !message.trim() || message.length > 3000 ||
        typeof proposedChanges !== "string" || proposedChanges.length > 10000) {
      return res.status(400).json({ success: false, message: "Enter a valid product change request" });
    }

    const product = await Product.findOne({ productId }).lean();
    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    const changeRequest = await ProductChangeRequest.create({
      productId,
      productTitle: product.title,
      employeeId: String(req.user.id || ""),
      message: message.trim(),
      proposedChanges: proposedChanges.trim(),
    });

    res.status(201).json({
      success: true,
      message: "Change request submitted",
      request: changeRequest,
    });
  } catch (error) {
    console.error("Product change request error:", error);
    res.status(500).json({ success: false, message: "Unable to submit request" });
  }
});

// Employee: own requests only
router.get("/employee/requests/mine", requireAuth, requireEmployee, async (req, res) => {
  try {
    const requests = await ProductChangeRequest.find({
      employeeId: String(req.user.id || ""),
    }).sort({ createdAt: -1 }).lean();

    res.json({ success: true, requests });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to load your requests" });
  }
});

// Admin: all employee requests
router.get("/admin/requests", requireAuth, requireAdmin, async (req, res) => {
  try {
    const requests = await ProductChangeRequest.find()
      .sort({ createdAt: -1 }).lean();

    res.json({ success: true, requests });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to load change requests" });
  }
});

// Admin: approve or reject a request
router.patch("/admin/requests/:requestId", requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status, reviewNote = "" } = req.body || {};

    if (!["Approved", "Rejected"].includes(status) ||
        typeof reviewNote !== "string" || reviewNote.length > 2000) {
      return res.status(400).json({ success: false, message: "Invalid review details" });
    }

    const changeRequest = await ProductChangeRequest.findByIdAndUpdate(
      req.params.requestId,
      {
        status,
        reviewNote: reviewNote.trim(),
        reviewedBy: String(req.user.id || ""),
        reviewedAt: new Date(),
      },
      { new: true, runValidators: true }
    );

    if (!changeRequest) {
      return res.status(404).json({ success: false, message: "Request not found" });
    }

    res.json({ success: true, request: changeRequest });
  } catch (error) {
    res.status(500).json({ success: false, message: "Unable to review request" });
  }
});

export default router;
