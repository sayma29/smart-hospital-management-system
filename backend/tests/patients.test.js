
import request from "supertest";
import express from "express";
import patientsRoutes from "../routes/patients.js";
import Patient from "../models/Patient.js";
import User from "../models/User.js";

jest.mock("../models/Patient.js", () => ({
  findOne: jest.fn(),
  create: jest.fn(),
}));

jest.mock("../models/User.js", () => ({
  findOne: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
}));

let mockRole = "receptionist";

jest.mock("../middleware/auth.js", () => ({
  protect: (req, res, next) => {
    req.user = { _id: "user123", role: mockRole };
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
app.use("/api/patients", patientsRoutes);

describe("Patients API Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRole = "receptionist";
  });

  test("Should reject walk-in registration with missing fields", async () => {
    const res = await request(app)
      .post("/api/patients/walkin")
      .send({ name: "Test Patient" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      "Name, email and password are required"
    );
  });

  test("Should reject duplicate patient email", async () => {
    User.findOne.mockResolvedValue({ _id: "existing123" });

    const res = await request(app)
      .post("/api/patients/walkin")
      .send({
        name: "Test Patient",
        email: "test@example.com",
        password: "password123",
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      "An account with this email already exists"
    );
  });

  test("Should register a walk-in patient successfully", async () => {
    const user = {
      _id: "user456",
      toSafeObject: jest.fn().mockReturnValue({
        id: "user456",
        name: "Test Patient",
        email: "test@example.com",
      }),
    };

    const patient = { _id: "patient456", user: "user456" };

    User.findOne.mockResolvedValue(null);
    User.create.mockResolvedValue(user);
    Patient.create.mockResolvedValue(patient);

    const res = await request(app)
      .post("/api/patients/walkin")
      .send({
        name: "Test Patient",
        email: "test@example.com",
        password: "password123",
      });

    expect(res.status).toBe(201);
    expect(res.body.user.name).toBe("Test Patient");
    expect(res.body.patient._id).toBe("patient456");
    expect(Patient.create).toHaveBeenCalledWith({ user: "user456" });
  });

  test("Should return all patients", async () => {
    const patients = [
      { name: "Patient One", email: "one@example.com" },
      { name: "Patient Two", email: "two@example.com" },
    ];

    const sort = jest.fn().mockResolvedValue(patients);
    const select = jest.fn().mockReturnValue({ sort });

    User.find.mockReturnValue({ select });

    const res = await request(app).get("/api/patients");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(patients);
    expect(User.find).toHaveBeenCalledWith({ role: "patient" });
    expect(select).toHaveBeenCalledWith("name email phone");
    expect(sort).toHaveBeenCalledWith({ name: 1 });
  });

  test("Should return logged-in patient's profile", async () => {
    mockRole = "patient";

    const patient = { _id: "patient123", user: "user123" };
    const populate = jest.fn().mockResolvedValue(patient);

    Patient.findOne.mockReturnValue({ populate });

    const res = await request(app).get("/api/patients/me");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(patient);
    expect(Patient.findOne).toHaveBeenCalledWith({ user: "user123" });
  });

  test("Should create profile if logged-in patient has no profile", async () => {
    mockRole = "patient";

    const newPatient = {
      _id: "patient789",
      populate: jest.fn().mockResolvedValue({
        _id: "patient789",
        user: "user123",
      }),
    };

    const populate = jest.fn().mockResolvedValue(null);

    Patient.findOne.mockReturnValue({ populate });
    Patient.create.mockResolvedValue(newPatient);

    const res = await request(app).get("/api/patients/me");

    expect(res.status).toBe(200);
    expect(Patient.create).toHaveBeenCalledWith({ user: "user123" });
  });

  test("Should update patient's profile", async () => {
    mockRole = "patient";

    const patient = {
      dateOfBirth: null,
      gender: "",
      bloodGroup: "",
      address: "",
      emergencyContact: "",
      medicalHistory: "",
      save: jest.fn().mockResolvedValue(true),
    };

    Patient.findOne.mockResolvedValue(patient);

    const res = await request(app)
      .put("/api/patients/me")
      .send({
        gender: "female",
        bloodGroup: "O+",
        address: "Dhaka",
        medicalHistory: "No known history",
      });

    expect(res.status).toBe(200);
    expect(patient.gender).toBe("female");
    expect(patient.bloodGroup).toBe("O+");
    expect(patient.address).toBe("Dhaka");
    expect(patient.medicalHistory).toBe("No known history");
    expect(patient.save).toHaveBeenCalled();
  });

  test("Should return 404 when patient profile is not found", async () => {
    mockRole = "doctor";

    const populate = jest.fn().mockResolvedValue(null);
    Patient.findOne.mockReturnValue({ populate });

    const res = await request(app).get("/api/patients/unknown123");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Patient not found");
  });
});
