
import request from "supertest";
import express from "express";

import insuranceRoutes from "../routes/insurance.js";
import InsurancePolicy from "../models/InsurancePolicy.js";
import InsuranceClaim from "../models/InsuranceClaim.js";
import Invoice from "../models/Invoice.js";
import User from "../models/User.js";

import {
  listProviders,
  verifyPolicy,
  submitClaim,
} from "../services/insurance/providers.js";

const PATIENT_ID = "333333333333333333333333";
const OTHER_PATIENT_ID = "444444444444444444444444";
const INVOICE_ID = "111111111111111111111111";
const POLICY_ID = "222222222222222222222222";

jest.mock("../models/InsurancePolicy.js", () => ({
  findOne: jest.fn(),
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
}));

jest.mock("../models/InsuranceClaim.js", () => ({
  findOne: jest.fn(),
  create: jest.fn(),
  find: jest.fn(),
}));

jest.mock("../models/Invoice.js", () => ({
  findById: jest.fn(),
}));

jest.mock("../models/User.js", () => ({
  findOne: jest.fn(),
}));

jest.mock("../services/insurance/providers.js", () => ({
  listProviders: jest.fn(),
  verifyPolicy: jest.fn(),
  submitClaim: jest.fn(),
}));

let mockRole = "patient";
let mockUserId = PATIENT_ID;

jest.mock("../middleware/auth.js", () => ({
  protect: (req, res, next) => {
    req.user = {
      _id: mockUserId,
      role: mockRole,
    };
    next();
  },
  authorize: (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "Not authorized" });
    }
    next();
  },
}));

const app = express();
app.use(express.json());
app.use("/api/insurance", insuranceRoutes);

let invoice;
let policy;
let claim;

beforeEach(() => {
  jest.clearAllMocks();

  mockRole = "patient";
  mockUserId = PATIENT_ID;

  invoice = {
    _id: INVOICE_ID,
    patient: PATIENT_ID,
    amount: 1000,
    insuranceCovered: 0,
    amountDue: 1000,
    status: "unpaid",
    save: jest.fn().mockResolvedValue(true),
  };

  policy = {
    _id: POLICY_ID,
    patient: PATIENT_ID,
    providerCode: "CAREPLUS",
    policyNumber: "CPL-500001",
    holderName: "Sayma Rahman",
    usedAmount: 0,
    save: jest.fn().mockResolvedValue(true),
    deleteOne: jest.fn().mockResolvedValue(true),
  };

  claim = {
    _id: "555555555555555555555555",
    status: "approved",
    approvedAmount: 750,
  };
});

describe("Insurance API Tests", () => {
  test("GET providers should return provider list", async () => {
    listProviders.mockReturnValue([
      { code: "CAREPLUS", name: "CarePlus Insurance" },
    ]);

    const res = await request(app).get("/api/insurance/providers");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].code).toBe("CAREPLUS");
  });

  test("Patient should register a valid policy", async () => {
    verifyPolicy.mockResolvedValue({
      valid: true,
      providerName: "CarePlus Insurance",
      coveragePercent: 75,
      annualLimit: 40000,
      validUntil: "2030-12-31",
      status: "active",
    });

    InsurancePolicy.findOne.mockResolvedValue(null);
    InsurancePolicy.create.mockResolvedValue(policy);

    const res = await request(app)
      .post("/api/insurance/policies")
      .send({
        providerCode: "CAREPLUS",
        policyNumber: "CPL-500001",
        holderName: "Sayma Rahman",
      });

    expect(res.status).toBe(201);
    expect(InsurancePolicy.create).toHaveBeenCalled();
  });

  test("Policy registration should reject missing fields", async () => {
    const res = await request(app)
      .post("/api/insurance/policies")
      .send({ providerCode: "CAREPLUS" });

    expect(res.status).toBe(400);
  });

  test("Policy registration should reject invalid policy", async () => {
    verifyPolicy.mockResolvedValue({
      valid: false,
      reason: "Policy not found",
    });

    const res = await request(app)
      .post("/api/insurance/policies")
      .send({
        providerCode: "CAREPLUS",
        policyNumber: "INVALID",
        holderName: "Sayma Rahman",
      });

    expect(res.status).toBe(422);
  });

  test("Policy registration should reject duplicate policy", async () => {
    verifyPolicy.mockResolvedValue({
      valid: true,
      providerName: "CarePlus",
      coveragePercent: 75,
      annualLimit: 40000,
    });

    InsurancePolicy.findOne.mockResolvedValue(policy);

    const res = await request(app)
      .post("/api/insurance/policies")
      .send({
        providerCode: "CAREPLUS",
        policyNumber: "CPL-500001",
        holderName: "Sayma Rahman",
      });

    expect(res.status).toBe(409);
  });

  test("Patient should get own policies", async () => {
    const sort = jest.fn().mockResolvedValue([policy]);
    InsurancePolicy.find.mockReturnValue({ sort });

    const res = await request(app).get(
      "/api/insurance/policies/mine"
    );

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  test("Patient should delete own policy", async () => {
    InsurancePolicy.findById.mockResolvedValue(policy);

    const res = await request(app).delete(
      `/api/insurance/policies/${POLICY_ID}`
    );

    expect(res.status).toBe(200);
    expect(policy.deleteOne).toHaveBeenCalled();
  });

  test("Patient should not delete another patient's policy", async () => {
    const otherPolicy = {
      ...policy,
      patient: OTHER_PATIENT_ID,
      deleteOne: jest.fn(),
    };

    InsurancePolicy.findById.mockResolvedValue(otherPolicy);

    const res = await request(app).delete(
      `/api/insurance/policies/${POLICY_ID}`
    );

    expect(res.status).toBe(403);
    expect(otherPolicy.deleteOne).not.toHaveBeenCalled();
  });

  test("Claim verification should calculate coverage", async () => {
    Invoice.findById.mockResolvedValue(invoice);
    InsurancePolicy.findById.mockResolvedValue(policy);

    verifyPolicy.mockResolvedValue({
      valid: true,
      providerName: "CarePlus",
      coveragePercent: 75,
      annualLimit: 40000,
    });

    const res = await request(app)
      .post("/api/insurance/claims/verify")
      .send({
        invoiceId: INVOICE_ID,
        policyId: POLICY_ID,
      });

    expect(res.status).toBe(200);
    expect(res.body.eligible).toBe(true);
    expect(res.body.estimatedCoverage).toBe(750);
    expect(res.body.estimatedPatientPayable).toBe(250);
  });

  test("Claim verification should reject paid invoice", async () => {
    Invoice.findById.mockResolvedValue({
      ...invoice,
      status: "paid",
    });

    InsurancePolicy.findById.mockResolvedValue(policy);

    const res = await request(app)
      .post("/api/insurance/claims/verify")
      .send({
        invoiceId: INVOICE_ID,
        policyId: POLICY_ID,
      });

    expect(res.status).toBe(400);
  });

  test("Claim submission should create approved claim", async () => {
    Invoice.findById.mockResolvedValue(invoice);
    InsurancePolicy.findById.mockResolvedValue(policy);

    InsuranceClaim.findOne.mockResolvedValue(null);

    submitClaim.mockResolvedValue({
      decision: "approved",
      approvedAmount: 750,
      providerReference: "CAREPLUS-CLM-123",
    });

    InsuranceClaim.create.mockResolvedValue(claim);

    const res = await request(app)
      .post("/api/insurance/claims")
      .send({
        invoiceId: INVOICE_ID,
        policyId: POLICY_ID,
      });

    expect(res.status).toBe(201);
    expect(InsuranceClaim.create).toHaveBeenCalled();
    expect(invoice.insuranceCovered).toBe(750);
    expect(invoice.save).toHaveBeenCalled();
    expect(policy.usedAmount).toBe(750);
    expect(policy.save).toHaveBeenCalled();
  });

  test("Claim submission should reject duplicate claim", async () => {
    Invoice.findById.mockResolvedValue(invoice);
    InsurancePolicy.findById.mockResolvedValue(policy);
    InsuranceClaim.findOne.mockResolvedValue(claim);

    const res = await request(app)
      .post("/api/insurance/claims")
      .send({
        invoiceId: INVOICE_ID,
        policyId: POLICY_ID,
      });

    expect(res.status).toBe(409);
  });

  test("Claim submission should reject invalid invoice or policy IDs", async () => {
    const res = await request(app)
      .post("/api/insurance/claims")
      .send({
        invoiceId: "invalid",
        policyId: "invalid",
      });

    expect(res.status).toBe(400);
  });

  test("Patient should get own claims", async () => {
    const sort = jest.fn().mockResolvedValue([claim]);
    const populateInvoice = jest.fn().mockReturnValue({ sort });
    const populatePolicy = jest.fn().mockReturnValue({
      populate: populateInvoice,
    });

    InsuranceClaim.find.mockReturnValue({
      populate: populatePolicy,
    });

    const res = await request(app).get(
      "/api/insurance/claims/mine"
    );

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  test("Staff should get all claims", async () => {
    mockRole = "admin";

    const sort = jest.fn().mockResolvedValue([claim]);
    const populateInvoice = jest.fn().mockReturnValue({ sort });
    const populatePolicy = jest.fn().mockReturnValue({
      populate: populateInvoice,
    });
    const populatePatient = jest.fn().mockReturnValue({
      populate: populatePolicy,
    });

    InsuranceClaim.find.mockReturnValue({
      populate: populatePatient,
    });

    const res = await request(app).get(
      "/api/insurance/claims"
    );

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});
