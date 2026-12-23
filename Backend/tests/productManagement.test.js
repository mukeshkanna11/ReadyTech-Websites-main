import { jest } from "@jest/globals";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";

const SECRET = "product-management-test-secret-000000000";
process.env.JWT_SECRET = SECRET;

const { default: Product } = await import("../models/Product.js");
const { default: ProductChangeRequest } = await import("../models/ProductChangeRequest.js");
const { default: routes } = await import("../routes/productManagement.js");

const app = express();
app.use(express.json());
app.use("/api/products", routes);

const adminToken = jwt.sign({ id: "admin-1", role: "admin" }, SECRET);
const employeeToken = jwt.sign({ id: "employee-1", role: "employee" }, SECRET);
const customerToken = jwt.sign({ typ: "customer" }, SECRET);

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const product = (id = "crm-saas") => ({
  id,
  title: "ReadyTech CRM",
  url: "/my-subscriptions",
  pricing: {
    billing: { product: "crm", enabled: true },
    plans: [{ id: "starter", billingPlan: "crm_starter" }],
  },
});

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
});

afterEach(() => jest.restoreAllMocks());
afterAll(async () => mongoose.disconnect());

describe("Product management API", () => {
  test("public catalogue returns published data only", async () => {
    jest.spyOn(Product, "find").mockReturnValue({
      lean: async () => [{ published: product() }],
    });

    const res = await request(app).get("/api/products/public");

    expect(res.status).toBe(200);
    expect(res.body.products).toEqual([product()]);
    expect(res.body.products[0].draft).toBeUndefined();
  });

  test("admin endpoints reject missing and non-admin tokens", async () => {
    const missing = await request(app).get("/api/products/admin");
    const employee = await request(app)
      .get("/api/products/admin")
      .set(auth(employeeToken));
    const customer = await request(app)
      .get("/api/products/admin")
      .set(auth(customerToken));

    expect(missing.status).toBe(401);
    expect(employee.status).toBe(403);
    expect(customer.status).toBe(403);
  });

  test("employee endpoints reject admin users", async () => {
    const res = await request(app)
      .get("/api/products/employee/catalog")
      .set(auth(adminToken));

    expect(res.status).toBe(403);
  });

  test("initialization requires exactly four valid unique products", async () => {
    const count = jest.spyOn(Product, "countDocuments").mockResolvedValue(0);
    const insert = jest.spyOn(Product, "insertMany").mockResolvedValue([]);

    const invalid = await request(app)
      .post("/api/products/admin/initialize")
      .set(auth(adminToken))
      .send({ products: [product()] });

    expect(invalid.status).toBe(400);
    expect(insert).not.toHaveBeenCalled();

    const ids = ["crm-saas", "erp-saas", "crm-erp", "growth-suite"];
    const valid = await request(app)
      .post("/api/products/admin/initialize")
      .set(auth(adminToken))
      .send({ products: ids.map((id) => product(id)) });

    expect(valid.status).toBe(201);
    expect(count).toHaveBeenCalled();
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert.mock.calls[0][0]).toHaveLength(4);
  });

  test("initialization does not overwrite an existing catalogue", async () => {
    jest.spyOn(Product, "countDocuments").mockResolvedValue(4);
    const insert = jest.spyOn(Product, "insertMany");

    const res = await request(app)
      .post("/api/products/admin/initialize")
      .set(auth(adminToken))
      .send({
        products: ["crm-saas", "erp-saas", "crm-erp", "growth-suite"].map(product),
      });

    expect(res.status).toBe(409);
    expect(insert).not.toHaveBeenCalled();
  });

  test("draft save rejects changes to protected billing identifiers", async () => {
    const published = product();
    const candidate = product();
    candidate.pricing.plans[0].billingPlan = "different_plan";

    jest.spyOn(Product, "findOne").mockReturnValue({
      published,
      save: jest.fn(),
    });

    const res = await request(app)
      .put("/api/products/admin/crm-saas/draft")
      .set(auth(adminToken))
      .send({ draft: candidate });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/billing identifiers/i);
  });

  test("employee can submit a request and server assigns employee identity", async () => {
    jest.spyOn(Product, "findOne").mockReturnValue({
      lean: async () => ({ title: "ReadyTech CRM" }),
    });

    const create = jest.spyOn(ProductChangeRequest, "create").mockImplementation(
      async (data) => data
    );

    const res = await request(app)
      .post("/api/products/employee/requests")
      .set(auth(employeeToken))
      .send({
        productId: "crm-saas",
        message: "Please review this feature",
        proposedChanges: "Add a report",
        employeeId: "attacker-controlled-id",
      });

    expect(res.status).toBe(201);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      productId: "crm-saas",
      employeeId: "employee-1",
      message: "Please review this feature",
      proposedChanges: "Add a report",
    }));
    expect(res.body.request.employeeId).toBe("employee-1");
  });

  test("employee request validation rejects invalid product and empty message", async () => {
    const res = await request(app)
      .post("/api/products/employee/requests")
      .set(auth(employeeToken))
      .send({ productId: "unknown", message: " " });

    expect(res.status).toBe(400);
  });

  test("employee can only retrieve their own requests", async () => {
    const find = jest.spyOn(ProductChangeRequest, "find").mockReturnValue({
      sort: () => ({
        lean: async () => [{ employeeId: "employee-1" }],
      }),
    });

    const res = await request(app)
      .get("/api/products/employee/requests/mine")
      .set(auth(employeeToken));

    expect(res.status).toBe(200);
    expect(find).toHaveBeenCalledWith({ employeeId: "employee-1" });
  });

  test("admin can approve or reject requests but invalid statuses are rejected", async () => {
    const update = jest.spyOn(ProductChangeRequest, "findByIdAndUpdate")
      .mockResolvedValue({ status: "Approved" });

    const invalid = await request(app)
      .patch("/api/products/admin/requests/request-1")
      .set(auth(adminToken))
      .send({ status: "Published" });

    expect(invalid.status).toBe(400);
    expect(update).not.toHaveBeenCalled();

    const valid = await request(app)
      .patch("/api/products/admin/requests/request-1")
      .set(auth(adminToken))
      .send({ status: "Approved", reviewNote: "Reviewed" });

    expect(valid.status).toBe(200);
    expect(update).toHaveBeenCalledWith(
      "request-1",
      expect.objectContaining({
        status: "Approved",
        reviewNote: "Reviewed",
        reviewedBy: "admin-1",
      }),
      { new: true, runValidators: true }
    );
  });
});
