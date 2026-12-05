export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const name = String(body.customer_name || "").trim();
    const phone = String(body.phone || "").trim();
    const amount = Number(body.amount);
    const purpose = String(body.purpose || "").trim();
    if (name.length < 2 || name.length > 80) return Response.json({ error: "Please enter a valid name." }, { status: 400 });
    if (!/^[6-9][0-9]{9}$/.test(phone)) return Response.json({ error: "Enter a valid 10-digit mobile number." }, { status: 400 });
    if (!Number.isInteger(amount) || amount < 1 || amount > 100000) return Response.json({ error: "Amount must be between ₹1 and ₹1,00,000." }, { status: 400 });
    if (!["Tuition / Consultancy Fee","Tutor Registration","Online Classes","Other"].includes(purpose)) return Response.json({ error: "Select a valid payment purpose." }, { status: 400 });
    const id = crypto.randomUUID();
    const code = "SHK-" + crypto.randomUUID().replace(/-/g,"").slice(0,8).toUpperCase();
    await env.DB.prepare("INSERT INTO payment_orders (id, order_code, customer_name, phone, amount_paise, purpose) VALUES (?, ?, ?, ?, ?, ?)").bind(id, code, name, phone, amount * 100, purpose).run();
    return Response.json({ order: { id, order_code: code, amount_paise: amount * 100, status: "pending" } }, { status: 201 });
  } catch { return Response.json({ error: "Unable to create payment request. Please try again." }, { status: 500 }); }
}