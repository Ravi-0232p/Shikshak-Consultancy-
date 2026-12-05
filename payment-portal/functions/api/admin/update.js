export async function onRequestPost({ request, env }) {
  const token = request.headers.get("Authorization") || "";
  if (!env.ADMIN_PASSWORD || token !== "Bearer " + env.ADMIN_PASSWORD) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json();
    const id = String(body.id || "");
    const status = String(body.status || "");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["pending","paid","rejected"].includes(status)) return Response.json({ error: "Invalid update." }, { status: 400 });
    const result = await env.DB.prepare("UPDATE payment_orders SET status = ?, verified_at = CASE WHEN ? = 'paid' THEN CURRENT_TIMESTAMP ELSE NULL END WHERE id = ?").bind(status, status, id).run();
    if (!result.meta.changes) return Response.json({ error: "Order not found." }, { status: 404 });
    return Response.json({ ok: true });
  } catch { return Response.json({ error: "Unable to update payment." }, { status: 500 }); }
}