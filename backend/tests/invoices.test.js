
import request from "supertest";
import express from "express";
import invoicesRoutes from "../routes/invoices.js";
import Invoice from "../models/Invoice.js";

jest.mock("../models/Invoice.js", () => ({
  find: jest.fn(),
  findById: jest.fn(),
}));

let mockRole = "patient";
let mockUserId = "user123";

jest.mock("../middleware/auth.js", () => ({
  protect: (req, res, next) => {
    req.user = { _id: mockUserId, role: mockRole };
    next();
  },
  authorize: (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Access denied for your role" });
    }
    next();
  },
}));

const app = express();
app.use(express.json());
app.use("/api/invoices", invoicesRoutes);

describe("Invoices API Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRole = "patient";
    mockUserId = "user123";
  });

  test("Should return logged-in patient's invoices", async () => {
    const invoices = [{ _id: "inv1", patient: "user123" }];
    const sort = jest.fn().mockResolvedValue(invoices);
    const populate = jest.fn().mockReturnValue({ sort });

    Invoice.find.mockReturnValue({ populate });

    const res = await request(app).get("/api/invoices/mine");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(invoices);
    expect(Invoice.find).toHaveBeenCalledWith({ patient: "user123" });
  });

  test("Should return all invoices for admin", async () => {
    mockRole = "admin";

    const invoices = [{ _id: "inv1" }];
    const sort = jest.fn().mockResolvedValue(invoices);
    const secondPopulate = jest.fn().mockReturnValue({ sort });
    const firstPopulate = jest.fn().mockReturnValue({
      populate: secondPopulate,
    });

    Invoice.find.mockReturnValue({ populate: firstPopulate });

    const res = await request(app).get("/api/invoices");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(invoices);
  });

  test("Should return invoice by ID", async () => {
    const invoice = {
      _id: "inv123",
      patient: "user123",
      amount: 700,
    };

    const populate = jest.fn().mockResolvedValue(invoice);
    Invoice.findById.mockReturnValue({ populate });

    const res = await request(app).get("/api/invoices/inv123");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(invoice);
  });

  test("Should return 404 if invoice does not exist", async () => {
    const populate = jest.fn().mockResolvedValue(null);
    Invoice.findById.mockReturnValue({ populate });

    const res = await request(app).get("/api/invoices/unknown");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Invoice not found");
  });

  test("Should prevent patient from viewing another patient's invoice", async () => {
    const invoice = {
      _id: "inv123",
      patient: "anotherUser",
    };

    const populate = jest.fn().mockResolvedValue(invoice);
    Invoice.findById.mockReturnValue({ populate });

    const res = await request(app).get("/api/invoices/inv123");

    expect(res.status).toBe(403);
    expect(res.body.message).toContain("own invoices");
  });

  test("Should confirm cash payment successfully", async () => {
    mockRole = "admin";

    const invoice = {
      _id: "inv123",
      status: "unpaid",
      paymentMethod: "",
      paidAt: undefined,
      save: jest.fn().mockResolvedValue(true),
    };

    Invoice.findById.mockResolvedValue(invoice);

    const res = await request(app)
      .put("/api/invoices/inv123/confirm");

    expect(res.status).toBe(200);
    expect(invoice.status).toBe("paid");
    expect(invoice.paymentMethod).toBe("cash");
    expect(invoice.paidAt).toBeInstanceOf(Date);
    expect(invoice.save).toHaveBeenCalled();
  });

  test("Should reject confirming an already paid invoice", async () => {
    mockRole = "admin";

    Invoice.findById.mockResolvedValue({
      _id: "inv123",
      status: "paid",
    });

    const res = await request(app)
      .put("/api/invoices/inv123/confirm");

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Invoice is already paid");
  });

  test("Should return 404 when confirming a missing invoice", async () => {
    mockRole = "admin";
    Invoice.findById.mockResolvedValue(null);

    const res = await request(app)
      .put("/api/invoices/unknown/confirm");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Invoice not found");
  });

  test("Should revert a cash payment successfully", async () => {
    mockRole = "admin";

    const invoice = {
      _id: "inv123",
      status: "paid",
      paymentMethod: "cash",
      paidAt: new Date(),
      save: jest.fn().mockResolvedValue(true),
    };

    Invoice.findById.mockResolvedValue(invoice);

    const res = await request(app)
      .put("/api/invoices/inv123/unpay");

    expect(res.status).toBe(200);
    expect(invoice.status).toBe("unpaid");
    expect(invoice.paymentMethod).toBe("");
    expect(invoice.paidAt).toBeUndefined();
    expect(invoice.save).toHaveBeenCalled();
  });

  test("Should reject reverting a Stripe payment", async () => {
    mockRole = "admin";

    Invoice.findById.mockResolvedValue({
      _id: "inv123",
      status: "paid",
      paymentMethod: "stripe",
    });

    const res = await request(app)
      .put("/api/invoices/inv123/unpay");

    expect(res.status).toBe(400);
    expect(res.body.message).toContain("Stripe dashboard");
  });

  test("Should reject reverting an insurance payment", async () => {
    mockRole = "admin";

    Invoice.findById.mockResolvedValue({
      _id: "inv123",
      status: "paid",
      paymentMethod: "insurance",
    });

    const res = await request(app)
      .put("/api/invoices/inv123/unpay");

    expect(res.status).toBe(400);
    expect(res.body.message).toContain("Insurance-settled");
  });
});
