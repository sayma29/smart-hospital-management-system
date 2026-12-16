import cron from "node-cron";
import Appointment from "../models/Appointment.js";
import { sendEmail, sendSms } from "./notifier.js";

export function appointmentDateTime(appointment) {
  const offset = process.env.APP_UTC_OFFSET || "+06:00";
  return new Date(`${appointment.date}T${appointment.time}:00${offset}`);
}

function loadAppointment(query) {
  return Appointment.find(query)
    .populate("patient", "name email phone")
    .populate({ path: "doctor", populate: { path: "user", select: "name" } });
}

function describe(appointment) {
  const doctorName = appointment.doctor?.user?.name || "your doctor";
  return {
    doctorName,
    when: `${appointment.date} at ${appointment.time}`,
    patientName: appointment.patient?.name || "there",
  };
}

async function deliver(appointment, subject, text, smsBody) {
  const results = await Promise.allSettled([
    sendEmail({ to: appointment.patient?.email, subject, text }),
    sendSms({ to: appointment.patient?.phone, body: smsBody }),
  ]);
  return results.some((r) => r.status === "fulfilled" && r.value?.sent);
}

export async function notifyAppointmentConfirmed(appointmentId) {
  try {
    const [appointment] = await loadAppointment({ _id: appointmentId });
    if (!appointment || !appointment.patient) return { sent: false };
    const { doctorName, when, patientName } = describe(appointment);

    const subject = "Your appointment is confirmed - MediCare+";
    const text =
      `Hello ${patientName},\n\n` +
      `Your appointment with ${doctorName} (${appointment.department}) on ${when} has been confirmed.\n` +
      `Please arrive 10 minutes early. You will receive a reminder before your visit.\n\n` +
      `MediCare+ Smart Hospital Management System`;
    const smsBody = `MediCare+: your appointment with ${doctorName} on ${when} is confirmed.`;

    const sent = await deliver(appointment, subject, text, smsBody);
    if (sent) {
      appointment.confirmationNotified = true;
      await appointment.save();
    }
    return { sent };
  } catch (err) {
    console.error("[notify] confirmation message failed:", err.message);
    return { sent: false, error: err.message };
  }
}

export async function sendDueReminders(now = new Date(), hoursBefore = Number(process.env.REMINDER_HOURS_BEFORE || 24)) {
  const candidates = await loadAppointment({ status: "confirmed", reminderSent: { $ne: true } });
  const limit = new Date(now.getTime() + hoursBefore * 60 * 60 * 1000);
  let sent = 0;

  for (const appointment of candidates) {
    const at = appointmentDateTime(appointment);
    if (Number.isNaN(at.getTime()) || at <= now || at > limit) continue;

    const { doctorName, when, patientName } = describe(appointment);
    const subject = "Appointment reminder - MediCare+";
    const text =
      `Hello ${patientName},\n\n` +
      `This is a reminder of your appointment with ${doctorName} (${appointment.department}) on ${when}.\n` +
      `If you cannot attend, please cancel it from your dashboard.\n\n` +
      `MediCare+ Smart Hospital Management System`;
    const smsBody = `MediCare+ reminder: appointment with ${doctorName} on ${when}.`;

    try {
      const delivered = await deliver(appointment, subject, text, smsBody);
      if (delivered) {
        appointment.reminderSent = true;
        await appointment.save();
        sent += 1;
      }
    } catch (err) {
      console.error("[reminder] failed for appointment", String(appointment._id), err.message);
    }
  }

  return { checked: candidates.length, sent };
}

export function startReminderScheduler() {
  if (process.env.DISABLE_REMINDER_CRON === "true") return null;
  const expression = process.env.REMINDER_CRON || "*/15 * * * *";
  if (!cron.validate(expression)) {
    console.error(`[reminder] invalid REMINDER_CRON "${expression}", scheduler not started`);
    return null;
  }
  const task = cron.schedule(expression, () => {
    sendDueReminders().catch((err) => console.error("[reminder] run failed:", err.message));
  });
  console.log(`[reminder] scheduler started (${expression})`);
  return task;
}
