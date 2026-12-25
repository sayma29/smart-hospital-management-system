
import request from "supertest";
import express from "express";
import doctorsRoutes from "../routes/doctors.js";
import Doctor from "../models/Doctor.js";

jest.mock("../models/Doctor.js", () => ({
  find: jest.fn(),
  findById: jest.fn(),
  findOne: jest.fn(),
}));

jest.mock("../middleware/auth.js", () => ({
  protect: (req, res, next) => {
    req.user = { _id: "user123", role: "doctor" };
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
app.use("/api/doctors", doctorsRoutes);

describe("Doctors API Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("Should return all doctors", async () => {
    const doctors = [{ _id: "doc1", specialization: "Cardiology" }];
    const populate = jest.fn().mockResolvedValue(doctors);
    Doctor.find.mockReturnValue({ populate });

    const res = await request(app).get("/api/doctors");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(doctors);
    expect(Doctor.find).toHaveBeenCalledWith({});
  });

  test("Should filter doctors by department", async () => {
    const doctors = [{ _id: "doc2", department: "Cardiology" }];
    const populate = jest.fn().mockResolvedValue(doctors);
    Doctor.find.mockReturnValue({ populate });

    const res = await request(app)
      .get("/api/doctors")
      .query({ department: "Cardiology" });

    expect(res.status).toBe(200);
    expect(Doctor.find).toHaveBeenCalledWith({
      department: "Cardiology",
    });
  });

  test("Should return a doctor by ID", async () => {
    const doctor = { _id: "doc1", specialization: "Cardiology" };
    const populate = jest.fn().mockResolvedValue(doctor);
    Doctor.findById.mockReturnValue({ populate });

    const res = await request(app).get("/api/doctors/doc1");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(doctor);
  });

  test("Should return 404 when doctor is not found", async () => {
    const populate = jest.fn().mockResolvedValue(null);
    Doctor.findById.mockReturnValue({ populate });

    const res = await request(app).get("/api/doctors/unknown");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Doctor not found");
  });

  test("Should return logged-in doctor's profile", async () => {
    const doctor = { _id: "doc1", user: "user123" };
    const populate = jest.fn().mockResolvedValue(doctor);
    Doctor.findOne.mockReturnValue({ populate });

    const res = await request(app).get("/api/doctors/me/profile");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(doctor);
    expect(Doctor.findOne).toHaveBeenCalledWith({ user: "user123" });
  });

  test("Should return 404 when doctor profile is missing", async () => {
    const populate = jest.fn().mockResolvedValue(null);
    Doctor.findOne.mockReturnValue({ populate });

    const res = await request(app).get("/api/doctors/me/profile");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Doctor profile not found");
  });

  test("Should update doctor's availability", async () => {
    const doctor = {
      availability: [],
      consultationFee: 500,
      specialization: "Cardiology",
      qualifications: [],
      save: jest.fn().mockResolvedValue(true),
    };

    Doctor.findOne.mockResolvedValue(doctor);

    const res = await request(app)
      .put("/api/doctors/me/availability")
      .send({
        availability: ["Monday"],
        consultationFee: 700,
        specialization: "Neurology",
        qualifications: ["MBBS"],
      });

    expect(res.status).toBe(200);
    expect(doctor.availability).toEqual(["Monday"]);
    expect(doctor.consultationFee).toBe(700);
    expect(doctor.specialization).toBe("Neurology");
    expect(doctor.qualifications).toEqual(["MBBS"]);
    expect(doctor.save).toHaveBeenCalled();
  });

  test("Should return 404 when updating a missing doctor profile", async () => {
    Doctor.findOne.mockResolvedValue(null);

    const res = await request(app)
      .put("/api/doctors/me/availability")
      .send({ consultationFee: 700 });

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Doctor profile not found");
  });
});
