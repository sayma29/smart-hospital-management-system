import Stripe from "stripe";

let client = null;

export function getStripe() {
  if (client) return client;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  client = new Stripe(key);
  return client;
}

export function setStripeClient(custom) {
  client = custom;
}

export function paymentCurrency() {
  return (process.env.STRIPE_CURRENCY || "bdt").toLowerCase();
}

export function clientUrl() {
  return (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/+$/, "");
}
