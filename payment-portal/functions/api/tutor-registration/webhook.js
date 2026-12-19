const json = (data, status = 200) => Response.json(data, { status });
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
async function hmac(secret, bytes) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes));
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.RAZORPAY_WEBHOOK_SECRET) return json({ error: "Webhook is not configured." }, 503);
    const raw = await request.arrayBuffer();
    const signature = request.headers.get("X-Razorpay-Signature") || "";
    const expected = await hmac(env.RAZORPAY_WEBHOOK_SECRET, raw);
    if (!safeEqual(expected.toLowerCase(), signature.toLowerCase())) return json({ error: "Invalid webhook signature." }, 400);

    const eventId = request.headers.get("x-razorpay-event-id") || "";
    if (!eventId || eventId.length > 160) return json({ error: "Missing event ID." }, 400);
    const event = JSON.parse(new TextDecoder().decode(raw));
    const eventType = String(event.event || "");
    const payment = event.payload?.payment?.entity || {};
    const order = event.payload?.order?.entity || {};
    const orderId = payment.order_id || order.id || null;
    const paymentId = payment.id || null;

    const inserted = await env.DB.prepare(
      "INSERT OR IGNORE INTO razorpay_webhook_events (event_id, event_type, order_id, payment_id) VALUES (?, ?, ?, ?)"
    ).bind(eventId, eventType, orderId, paymentId).run();
    if (!inserted.meta?.changes) return json({ ok: true, duplicate: true });

    if (eventType === "payment.captured" || eventType === "order.paid") {
      if (orderId && paymentId) {
        await env.DB.prepare(
          "UPDATE tutor_registration_payments SET razorpay_payment_id = COALESCE(razorpay_payment_id, ?), payment_status = 'captured', registration_status = 'ready_for_submission', paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP WHERE razorpay_order_id = ? AND amount_paise = ? AND currency = 'INR'"
        ).bind(paymentId, orderId, Number(payment.amount || order.amount_paid || 0)).run();
      }
    } else if (eventType === "payment.failed" && orderId) {
      await env.DB.prepare(
        "UPDATE tutor_registration_payments SET payment_status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE razorpay_order_id = ? AND payment_status != 'captured'"
      ).bind(orderId).run();
    }

    await env.DB.prepare(
      "UPDATE razorpay_webhook_events SET processed_at = CURRENT_TIMESTAMP, processing_status = 'processed' WHERE event_id = ?"
    ).bind(eventId).run();
    return json({ ok: true });
  } catch {
    return json({ error: "Webhook processing failed." }, 500);
  }
}
