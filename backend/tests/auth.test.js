
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import authRoutes from "../routes/auth.js";

jest.mock("../models/User.js", () => ({
  __esModule: true,
  default: {
    findOne: jest.fn(),
    create: jest.fn(),
    findById: jest.fn()
  }
}));

jest.mock("../models/Patient.js", () => ({
  __esModule: true,
  default: {
    create: jest.fn()
  }
}));

import User from "../models/User.js";
import Patient from "../models/Patient.js";

process.env.JWT_SECRET = "test-secret-key";

const app = express();
app.use(express.json());
app.use("/api/auth", authRoutes);

describe("Authentication API Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("Register should reject missing fields", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ email: "test@example.com" });

    expect(res.statusCode).toBe(400);
  });

  test("Register should reject duplicate email", async () => {
    User.findOne.mockResolvedValue({ email: "test@example.com" });

    const res = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "test@example.com",
        password: "123456"
      });

    expect(res.statusCode).toBe(400);
  });

  test("Register should create a patient successfully", async () => {
    User.findOne.mockResolvedValue(null);

    User.create.mockResolvedValue({
      _id: "user123",
      name: "Test User",
      email: "test@example.com",
      role: "patient",
      phone: "",
      toSafeObject: () => ({
        id: "user123",
        name: "Test User",
        email: "test@example.com",
        role: "patient",
        phone: ""
      })
    });

    Patient.create.mockResolvedValue({});

    const res = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "test@example.com",
        password: "123456"
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.user.email).toBe("test@example.com");
    expect(Patient.create).toHaveBeenCalled();
  });

  test("Login should reject missing fields", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "test@example.com" });

    expect(res.statusCode).toBe(400);
  });

  test("Login should reject incorrect password", async () => {
    User.findOne.mockResolvedValue({
      comparePassword: jest.fn().mockResolvedValue(false)
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({
        email: "test@example.com",
        password: "wrong123"
      });

    expect(res.statusCode).toBe(401);
  });

  test("Login should reject deactivated account", async () => {
    User.findOne.mockResolvedValue({
      comparePassword: jest.fn().mockResolvedValue(true),
      isActive: false
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({
        email: "test@example.com",
        password: "123456"
      });

    expect(res.statusCode).toBe(403);
  });

  test("Profile should reject missing token", async () => {
    const res = await request(app).get("/api/auth/me");

    expect(res.statusCode).toBe(401);
  });

  test("Profile should reject invalid token", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", "Bearer invalid-token");

    expect(res.statusCode).toBe(401);
  });
});