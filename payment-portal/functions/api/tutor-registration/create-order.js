const json = (data, status = 200) => Response.json(data, { status });
const clean = (v, max = 500) => String(v ?? "").trim().slice(0, max);
const basicAuth = env => "Basic " + btoa(env.RAZORPAY_KEY_ID + ":" + env.RAZORPAY_KEY_SECRET);

export async function onRequestPost({ request, env }) {
  try {
    if (!env.DB || !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) return json({ error: "Tutor registration payments are not configured." }, 503);
    const body = await request.json();
    if (body.consent !== true) return json({ error: "Please accept the registration consent." }, 400);
    const fee = await env.DB.prepare("SELECT setting_value FROM portal_settings WHERE setting_key = 'tutor_registration_fee_paise'").first();
    const amount = Number(fee?.setting_value);
    if (!Number.isSafeInteger(amount) || amount !== 29900) return json({ error: "Tutor registration fee is not configured correctly." }, 503);

    const name = clean(body.full_name, 120), age = Number(body.age);
    const phone = clean(body.phone, 24).replace(/[\\s()-]/g, "");
    const email = clean(body.email, 160).toLowerCase();
    const qualification = clean(body.qualification, 200), subjects = clean(body.subjects, 1000), classes = clean(body.classes, 500);
    const address = clean(body.address, 500), locality = clean(body.locality, 120), city = clean(body.city, 120);
    const mode = clean(body.preferred_mode, 20).toLowerCase();
    const experience = Number(body.experience_years ?? 0);
    if (name.length < 2 || !Number.isInteger(age) || age < 18 || age > 100 || !/^[6-9][0-9]{9}$/.test(phone) ||
        !qualification || !subjects || !classes || !address || !locality || !city ||
        !["online", "offline", "both"].includes(mode) || !Number.isFinite(experience) || experience < 0 || experience > 60) {
      return json({ error: "Please complete all required tutor registration fields correctly." }, 400);
    }
    if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);

    const payload = { full_name:name, age, phone, email:email || null, qualification, experience_years:experience,
      subjects, classes, address, locality, city, preferred_mode:mode, teaching_bio:clean(body.teaching_bio,2000), consent:true };
    const applicationRef = "TCH-" + crypto.randomUUID().slice(0,8).toUpperCase();
    const receipt = "tutor_" + crypto.randomUUID().replace(/-/g,"").slice(0,24);
    const response = await fetch("https://api.razorpay.com/v1/orders", { method:"POST",
      headers:{ Authorization:basicAuth(env), "Content-Type":"application/json" },
      body:JSON.stringify({ amount, currency:"INR", receipt, notes:{ application_ref:applicationRef, purpose:"Tutor Registration" } }) });
    const order = await response.json();
    if (!response.ok || !order.id || order.amount !== amount || order.currency !== "INR") return json({ error:"Unable to create Razorpay order. Please retry." },502);
    await env.DB.prepare("INSERT INTO tutor_registration_payments (id, application_ref, full_name, phone, email, registration_payload, amount_paise, currency, razorpay_order_id) VALUES (?, ?, ?, ?, ?, ?, ?, 'INR', ?)")
      .bind(crypto.randomUUID(), applicationRef, name, phone, email || null, JSON.stringify(payload), amount, order.id).run();
    return json({ key_id:env.RAZORPAY_KEY_ID, order_id:order.id, amount, currency:"INR", application_ref:applicationRef,
      name:"SHIKSHAK CONSULTANCY", description:"Tutor Registration" },201);
  } catch { return json({ error:"Unable to start tutor registration payment." },500); }
}