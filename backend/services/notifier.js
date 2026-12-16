import nodemailer from "nodemailer";

let transporter = null;
let smsClient = null;

export function setTransporter(custom) {
  transporter = custom;
}

export function setSmsClient(custom) {
  smsClient = custom;
}

function getTransporter() {
  if (transporter) return transporter;
  if (process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  if (!to) return { skipped: true, reason: "no email address" };
  const info = await getTransporter().sendMail({
    from: process.env.MAIL_FROM || "MediCare+ <no-reply@medicare.local>",
    to,
    subject,
    text,
    html,
  });
  if (!process.env.SMTP_HOST) {
    console.log(`[email:dev] SMTP is not configured, message logged only -> ${to}: ${subject}`);
  }
  return { sent: true, messageId: info?.messageId };
}

export function normalizePhone(raw) {
  if (!raw) return "";
  const cc = process.env.DEFAULT_COUNTRY_CODE || "+880";
  let phone = String(raw).replace(/[\s\-()]/g, "");
  if (phone.startsWith("+")) return phone;
  if (phone.startsWith("00")) return `+${phone.slice(2)}`;
  if (phone.startsWith("0")) return `${cc}${phone.slice(1)}`;
  return `${cc}${phone}`;
}

async function getSmsClient() {
  if (smsClient) return smsClient;
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return null;
  const { default: twilio } = await import("twilio");
  smsClient = twilio(sid, token);
  return smsClient;
}

export async function sendSms({ to, body }) {
  if (!to) return { skipped: true, reason: "no phone number" };
  const from = process.env.TWILIO_FROM_NUMBER;
  const sms = await getSmsClient();
  if (!sms || !from) {
    console.log(`[sms:dev] Twilio is not configured, message logged only -> ${to}: ${body}`);
    return { skipped: true, reason: "twilio not configured" };
  }
  const message = await sms.messages.create({ to: normalizePhone(to), from, body });
  return { sent: true, sid: message.sid };
}
