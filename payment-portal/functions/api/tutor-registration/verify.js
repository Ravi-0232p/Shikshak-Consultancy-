const json = (data, status = 200) => Response.json(data, { status });
const hex = (bytes) => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, "0")).join("");
async function hmac(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const auth = env => "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return json({ error: "Payment verification is not configured." }, 503);
    const body = await request.json();
    const orderId = String(body.razorpay_order_id || "");
    const paymentId = String(body.razorpay_payment_id || "");
    const signature = String(body.razorpay_signature || "");
    if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^[a-f0-9]{64}$/i.test(signature)) {
      return json({ error: "Invalid payment verification details." }, 400);
    }

    const record = await env.DB.prepare(
      "SELECT id, amount_paise, payment_status FROM tutor_registration_payments WHERE razorpay_order_id = ?"
    ).bind(orderId).first();
    if (!record) return json({ error: "Payment order not found." }, 404);

    const expected = await hmac(env.RAZORPAY_KEY_SECRET, orderId + "|" + paymentId);
    if (!safeEqual(expected.toLowerCase(), signature.toLowerCase())) return json({ error: "Payment signature verification failed." }, 400);

    const paymentResponse = await fetch("https://api.razorpay.com/v1/payments/" + encodeURIComponent(paymentId), {
      headers: { Authorization: auth(env) }
    });
    const payment = await paymentResponse.json();
    if (!paymentResponse.ok || payment.order_id !== orderId || payment.amount !== record.amount_paise || payment.currency !== "INR" || payment.status !== "captured") {
      return json({ error: "Payment is not yet captured. Registration remains pending." }, 409);
    }

    await env.DB.prepare(
      "UPDATE tutor_registration_payments SET razorpay_payment_id = ?, payment_status = 'captured', registration_status = 'ready_for_submission', paid_at = COALESCE(paid_at, CURRENT_TIMESTAMP), updated_at = CURRENT_TIMESTAMP WHERE id = ? AND payment_status != 'captured'"
    ).bind(paymentId, record.id).run();

    return json({ ok: true, payment_status: "captured", registration_status: "ready_for_submission" });
  } catch {
    return json({ error: "Unable to verify payment. Please contact support before paying again." }, 500);
  }
}
