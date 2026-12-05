export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const code = String(body.order_code || "").trim().toUpperCase();
    const ref = String(body.utr || "").trim();
    if (!/^SHK-[A-F0-9]{8}$/.test(code) || ref.length < 6 || ref.length > 40 || !/^[A-Za-z0-9-]+$/.test(ref)) return Response.json({ error: "Enter a valid order reference and UTR." }, { status: 400 });
    const result = await env.DB.prepare("UPDATE payment_orders SET utr = ?, submitted_at = CURRENT_TIMESTAMP WHERE order_code = ? AND status = 'pending'").bind(ref, code).run();
    if (!result.meta.changes) return Response.json({ error: "Order not found or no longer pending." }, { status: 404 });
    return Response.json({ ok: true, status: "pending" });
  } catch { return Response.json({ error: "Unable to submit reference." }, { status: 500 }); }
}