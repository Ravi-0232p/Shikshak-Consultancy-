export async function onRequestGet({ request, env }) {
  const token = request.headers.get("Authorization") || "";
  if (!env.ADMIN_PASSWORD || token !== "Bearer " + env.ADMIN_PASSWORD) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const { results } = await env.DB.prepare("SELECT id, order_code, customer_name, phone, amount_paise, purpose, utr, status, created_at, submitted_at FROM payment_orders ORDER BY created_at DESC LIMIT 200").all();
  return Response.json({ orders: results || [] });
}