
import request from "supertest";
import express from "express";
import appointmentsRoutes from "../routes/appointments.js";
import Appointment from "../models/Appointment.js";
import Doctor from "../models/Doctor.js";
import Invoice from "../models/Invoice.js";

jest.mock("../models/Appointment.js", () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
}));

jest.mock("../models/Doctor.js", () => ({
  findById: jest.fn(),
  findOne: jest.fn(),
}));

jest.mock("../models/Invoice.js", () => ({
  findOne: jest.fn(),
  create: jest.fn(),
}));

jest.mock("../services/reminders.js", () => ({
  notifyAppointmentConfirmed: jest.fn().mockResolvedValue(true),
}));

let mockRole = "patient";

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
app.use("/api/appointments", appointmentsRoutes);

describe("Appointments API Tests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRole = "patient";
    delete process.env.NOTIFY_AWAIT;
  });

  test("Should reject booking with missing required fields", async () => {
    const res = await request(app)
      .post("/api/appointments")
      .send({ doctorId: "doc123" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      "doctorId, date and time are required"
    );
  });

  test("Should reject receptionist booking without patientId", async () => {
    mockRole = "receptionist";

    const res = await request(app)
      .post("/api/appointments")
      .send({
        doctorId: "doc123",
        date: "2026-12-30",
        time: "10:00",
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe(
      "patientId is required when booking on behalf of a patient"
    );
  });

  test("Should return 404 if doctor does not exist", async () => {
    Doctor.findById.mockResolvedValue(null);

    const res = await request(app)
      .post("/api/appointments")
      .send({
        doctorId: "doc123",
        date: "2026-12-30",
        time: "10:00",
      });

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Doctor not found");
  });

  test("Should reject booking an already booked slot", async () => {
    Doctor.findById.mockResolvedValue({
      _id: "doc123",
      department: "Cardiology",
    });

    Appointment.findOne.mockResolvedValue({ _id: "appointment123" });

    const res = await request(app)
      .post("/api/appointments")
      .send({
        doctorId: "doc123",
        date: "2026-12-30",
        time: "10:00",
      });

    expect(res.status).toBe(409);
    expect(res.body.message).toContain("already booked");
  });

  test("Should book an appointment successfully", async () => {
    Doctor.findById.mockResolvedValue({
      _id: "doc123",
      department: "Cardiology",
    });

    Appointment.findOne.mockResolvedValue(null);

    const appointment = {
      _id: "appointment456",
      patient: "user123",
      doctor: "doc123",
      department: "Cardiology",
      date: "2026-12-30",
      time: "10:00",
    };

    Appointment.create.mockResolvedValue(appointment);

    const res = await request(app)
      .post("/api/appointments")
      .send({
        doctorId: "doc123",
        date: "2026-12-30",
        time: "10:00",
        reason: "Regular checkup",
      });

    expect(res.status).toBe(201);
    expect(res.body._id).toBe("appointment456");
    expect(Appointment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        patient: "user123",
        doctor: "doc123",
        department: "Cardiology",
      })
    );
  });

  test("Should return patient's appointments", async () => {
    mockRole = "patient";

    const appointments = [{ _id: "appointment123" }];
    const sort = jest.fn().mockResolvedValue(appointments);
    const populate = jest.fn().mockReturnValue({ sort });

    Appointment.find.mockReturnValue({ populate });

    const res = await request(app).get("/api/appointments/mine");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(appointments);
    expect(Appointment.find).toHaveBeenCalledWith({
      patient: "user123",
    });
  });

  test("Should return doctor's schedule", async () => {
    mockRole = "doctor";

    Doctor.findOne.mockResolvedValue({ _id: "doc123" });

    const appointments = [{ _id: "appointment123" }];
    const sort = jest.fn().mockResolvedValue(appointments);
    const populate = jest.fn().mockReturnValue({ sort });

    Appointment.find.mockReturnValue({ populate });

    const res = await request(app).get("/api/appointments/doctor");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(appointments);
    expect(Appointment.find).toHaveBeenCalledWith({
      doctor: "doc123",
    });
  });

  test("Should return 404 if doctor profile does not exist", async () => {
    mockRole = "doctor";

    Doctor.findOne.mockResolvedValue(null);

    const res = await request(app).get("/api/appointments/doctor");

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Doctor profile not found");
  });

  test("Should return all appointments for admin", async () => {
    mockRole = "admin";

    const appointments = [{ _id: "appointment123" }];
    const sort = jest.fn().mockResolvedValue(appointments);

    const secondPopulate = jest.fn().mockReturnValue({ sort });
    const firstPopulate = jest.fn().mockReturnValue({
      populate: secondPopulate,
    });

    Appointment.find.mockReturnValue({ populate: firstPopulate });

    const res = await request(app).get("/api/appointments");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(appointments);
  });

  test("Should return 404 when appointment does not exist", async () => {
    Appointment.findById.mockResolvedValue(null);

    const res = await request(app)
      .put("/api/appointments/unknown")
      .send({ status: "cancelled" });

    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Appointment not found");
  });

  test("Should allow patient to cancel own appointment", async () => {
    mockRole = "patient";

    const appointment = {
      patient: "user123",
      status: "pending",
      save: jest.fn().mockResolvedValue(true),
    };

    Appointment.findById.mockResolvedValue(appointment);

    const res = await request(app)
      .put("/api/appointments/appointment123")
      .send({ status: "cancelled" });

    expect(res.status).toBe(200);
    expect(appointment.status).toBe("cancelled");
    expect(appointment.save).toHaveBeenCalled();
  });

  test("Should prevent patient from modifying another patient's appointment", async () => {
    mockRole = "patient";

    Appointment.findById.mockResolvedValue({
      patient: "anotherUser",
      status: "pending",
      save: jest.fn(),
    });

    const res = await request(app)
      .put("/api/appointments/appointment123")
      .send({ status: "cancelled" });

    expect(res.status).toBe(403);
    expect(res.body.message).toContain("own appointments");
  });

  test("Should generate invoice when doctor completes appointment", async () => {
    mockRole = "doctor";

    const appointment = {
      _id: "appointment123",
      patient: "patient123",
      doctor: "doc123",
      status: "confirmed",
      save: jest.fn().mockResolvedValue(true),
    };

    Doctor.findOne.mockResolvedValue({
      _id: "doc123",
      consultationFee: 700,
    });

    Appointment.findById.mockResolvedValue(appointment);
    Invoice.findOne.mockResolvedValue(null);
    Invoice.create.mockResolvedValue({ _id: "invoice123" });

    const res = await request(app)
      .put("/api/appointments/appointment123")
      .send({ status: "completed" });

    expect(res.status).toBe(200);
    expect(appointment.status).toBe("completed");
    expect(Invoice.create).toHaveBeenCalledWith({
      patient: "patient123",
      doctor: "doc123",
      appointment: "appointment123",
      amount: 700,
    });
  });

  test("Should not create duplicate invoice", async () => {
    mockRole = "doctor";

    const appointment = {
      _id: "appointment123",
      patient: "patient123",
      doctor: "doc123",
      status: "confirmed",
      save: jest.fn().mockResolvedValue(true),
    };

    Doctor.findOne.mockResolvedValue({
      _id: "doc123",
      consultationFee: 700,
    });

    Appointment.findById.mockResolvedValue(appointment);
    Invoice.findOne.mockResolvedValue({ _id: "existingInvoice" });

    const res = await request(app)
      .put("/api/appointments/appointment123")
      .send({ status: "completed" });

    expect(res.status).toBe(200);
    expect(Invoice.create).not.toHaveBeenCalled();
  });
});
