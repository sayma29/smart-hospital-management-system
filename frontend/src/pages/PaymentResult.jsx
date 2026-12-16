import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/axios.js";
import "../styles/cse300.css";

export default function PaymentResult({ outcome }) {
  const [params] = useSearchParams();
  const invoiceId = params.get("invoice");
  const [invoice, setInvoice] = useState(null);
  const [checks, setChecks] = useState(0);

  useEffect(() => {
    if (outcome !== "success" || !invoiceId) return undefined;
    let stopped = false;
    let timer;

    const poll = async (attempt) => {
      try {
        const res = await api.get(`/invoices/${invoiceId}`);
        if (stopped) return;
        setInvoice(res.data);
        setChecks(attempt);
        if (res.data.status !== "paid" && attempt < 10) {
          timer = setTimeout(() => poll(attempt + 1), 2000);
        }
      } catch {
        if (!stopped) setChecks(attempt);
      }
    };
    poll(1);

    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [outcome, invoiceId]);

  if (outcome === "cancel") {
    return (
      <div className="payment-result card">
        <div className="result-icon">↩️</div>
        <h2>Payment cancelled</h2>
        <p>You were not charged. You can pay this invoice any time from your dashboard.</p>
        <Link className="btn btn-primary" to="/patient">
          Back to my invoices
        </Link>
      </div>
    );
  }

  const paid = invoice?.status === "paid";

  return (
    <div className="payment-result card">
      <div className="result-icon">{paid ? "✅" : "⏳"}</div>
      <h2>{paid ? "Payment confirmed" : "Confirming your payment"}</h2>
      {paid ? (
        <p>
          Thank you. ৳{invoice.amount - (invoice.insuranceCovered || 0)} was received for "{invoice.description}".
        </p>
      ) : (
        <p>
          {checks >= 10
            ? "Your payment is taking longer than usual to confirm. Please check your invoices again in a minute."
            : "We are waiting for the payment provider to confirm. This usually takes a few seconds."}
        </p>
      )}
      <Link className="btn btn-primary" to="/patient">
        Go to my invoices
      </Link>
    </div>
  );
}
