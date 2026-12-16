import express from "express";
import Invoice from "../models/Invoice.js";
import { protect, authorize } from "../middleware/auth.js";
import { getStripe, paymentCurrency, clientUrl } from "../config/stripe.js";

const router = express.Router();

// POST /api/payments/checkout/:invoiceId
// Patient starts a Stripe Checkout session for one of their own unpaid invoices.
router.post("/checkout/:invoiceId", protect, authorize("patient"), async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return res.status(503).json({ message: "Online payments are not configured on this server" });

    const invoice = await Invoice.findById(req.params.invoiceId);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    if (String(invoice.patient) !== String(req.user._id)) {
      return res.status(403).json({ message: "You can only pay your own invoices" });
    }
    if (invoice.status === "paid") return res.status(400).json({ message: "This invoice is already paid" });

    const due = invoice.amountDue;
    if (due <= 0) return res.status(400).json({ message: "Nothing is due on this invoice" });

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: paymentCurrency(),
            unit_amount: Math.round(due * 100),
            product_data: { name: invoice.description || "MediCare+ invoice", description: `Invoice ${invoice._id}` },
          },
        },
      ],
      customer_email: req.user.email,
      client_reference_id: String(invoice._id),
      metadata: { invoiceId: String(invoice._id), patientId: String(req.user._id) },
      success_url: `${clientUrl()}/payment/success?invoice=${invoice._id}`,
      cancel_url: `${clientUrl()}/payment/cancel?invoice=${invoice._id}`,
    });

    invoice.stripeSessionId = session.id;
    await invoice.save();

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error("[payments] checkout failed:", err.message);
    res.status(502).json({ message: "Could not start the payment. Please try again." });
  }
});

async function findInvoiceForSession(session) {
  const invoiceId = session?.metadata?.invoiceId || session?.client_reference_id;
  if (!invoiceId) return null;
  try {
    return await Invoice.findById(invoiceId);
  } catch {
    return null;
  }
}

async function markPaidFromSession(session) {
  const invoice = await findInvoiceForSession(session);
  if (!invoice) {
    console.warn("[payments] webhook for unknown invoice, ignoring", session?.id);
    return;
  }
  if (invoice.status === "paid") return;

  const expectedMinor = Math.round(invoice.amountDue * 100);
  if (typeof session.amount_total === "number" && session.amount_total < expectedMinor) {
    console.warn(`[payments] session ${session.id} paid ${session.amount_total} but ${expectedMinor} is due, not marking paid`);
    return;
  }

  invoice.status = "paid";
  invoice.paymentMethod = "stripe";
  invoice.paidAt = new Date();
  invoice.stripeSessionId = session.id || invoice.stripeSessionId;
  invoice.stripePaymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : "";
  await invoice.save();
}

async function releaseSession(session) {
  const invoice = await findInvoiceForSession(session);
  if (invoice && invoice.status !== "paid" && invoice.stripeSessionId === session.id) {
    invoice.stripeSessionId = "";
    await invoice.save();
  }
}

// POST /api/payments/webhook
// Mounted with express.raw() in app.js so the signature can be verified against the exact bytes Stripe sent.
export async function stripeWebhook(req, res) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return res.status(503).json({ message: "Stripe webhook is not configured" });

  const signature = req.headers["stripe-signature"];
  if (!signature) return res.status(400).json({ message: "Missing Stripe signature header" });

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, secret);
  } catch (err) {
    return res.status(400).json({ message: "Webhook signature verification failed" });
  }

  try {
    const session = event.data.object;
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        if (session.payment_status === "paid") await markPaidFromSession(session);
        break;
      case "checkout.session.expired":
      case "checkout.session.async_payment_failed":
        await releaseSession(session);
        break;
      default:
        break;
    }
    res.json({ received: true });
  } catch (err) {
    console.error("[payments] webhook handling failed:", err.message);
    res.status(500).json({ message: "Webhook handling failed" });
  }
}

export default router;
