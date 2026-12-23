import { jest } from "@jest/globals";
import express from "express";
import request from "supertest";
import { LOCAL_TEST_ENV_FILE } from "../utils/localTestSafety.js";

const emailSendMock = jest.fn();
const ticketModelMock = {
  findOne: jest.fn(),
  create: jest.fn(),
};

jest.unstable_mockModule("resend", () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: emailSendMock },
  })),
}));
jest.unstable_mockModule("../models/HelpdeskTicket.js", () => ({
  default: ticketModelMock,
}));

process.env.BACKEND_ENV_FILE = LOCAL_TEST_ENV_FILE;
process.env.BACKEND_LOCAL_TEST = "true";
process.env.RESEND_API_KEY = "re_test_mock_only";
process.env.MAIL_TO = "local-test-inbox@example.test";

const { default: ticketRoutes } = await import("../routes/ticketRoutes.js");
const { default: contactRoutes } = await import("../routes/contact.js");

const app = express();
app.use(express.json());
app.use("/api/tickets", ticketRoutes);
app.use("/api/contact", contactRoutes);

beforeEach(() => {
  process.env.BACKEND_LOCAL_TEST = "true";
  emailSendMock.mockReset();
  ticketModelMock.findOne.mockReset().mockResolvedValue(null);
  ticketModelMock.create.mockReset().mockResolvedValue({ tokenId: "ticket_local_test" });
});

afterEach(() => jest.restoreAllMocks());

describe("local-test Helpdesk email suppression", () => {
  test("creates tickets without dispatching mail", async () => {
    const res = await request(app).post("/api/tickets/create-ticket").send({
      email: "visitor@example.test",
      text: "Chat Started",
      tokenId: "ticket_local_test",
    });

    expect(res.status).toBe(201);
    expect(ticketModelMock.create).toHaveBeenCalled();
    expect(emailSendMock).not.toHaveBeenCalled();
  });

  test("accepts the chat email notification without dispatching mail", async () => {
    const res = await request(app).post("/api/contact/helpdesk-email").send({
      email: "visitor@example.test",
      message: "Local test message",
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true });
    expect(emailSendMock).not.toHaveBeenCalled();
  });
});
