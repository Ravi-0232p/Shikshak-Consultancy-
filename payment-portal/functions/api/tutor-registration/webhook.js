const json = (data, status = 200) => Response.json(data, { status });
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2,"0")).join("");
async function hmac(secret, bytes) {
  const key = await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return hex(await crypto.subtle.sign("HMAC",key,bytes));
}
function safeEqual(a,b) { if(typeof a!=="string"||typeof b!=="string"||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0; }

export async function onRequestPost({request,env}) {
  let eventId="";
  try {
    if(!env.DB||!env.RAZORPAY_WEBHOOK_SECRET)return json({error:"Webhook is not configured."},503);
    const raw=await request.arrayBuffer(),signature=request.headers.get("X-Razorpay-Signature")||"";
    const expected=await hmac(env.RAZORPAY_WEBHOOK_SECRET,raw);
    if(!safeEqual(expected.toLowerCase(),signature.toLowerCase()))return json({error:"Invalid webhook signature."},400);
    eventId=request.headers.get("x-razorpay-event-id")||"";
    if(!eventId||eventId.length>160)return json({error:"Missing event ID."},400);
    const event=JSON.parse(new TextDecoder().decode(raw)),type=String(event.event||"");
    const payment=event.payload?.payment?.entity||{},order=event.payload?.order?.entity||{};
    const orderId=payment.order_id||order.id||null,paymentId=payment.id||null;
    const ins=await env.DB.prepare("INSERT OR IGNORE INTO razorpay_webhook_events(event_id,event_type,order_id,payment_id) VALUES(?,?,?,?)")
      .bind(eventId,type,orderId,paymentId).run();
    if(!ins.meta?.changes)return json({ok:true,duplicate:true});
    if(type==="payment.captured") {
      if(!orderId||!paymentId||payment.status!=="captured"||payment.currency!=="INR"||!Number.isSafeInteger(payment.amount)) {
        await env.DB.prepare("UPDATE razorpay_webhook_events SET processing_status='failed' WHERE event_id=?").bind(eventId).run();
        return json({error:"Captured payment payload is incomplete."},400);
      }
      const upd=await env.DB.prepare("UPDATE tutor_registration_payments SET razorpay_payment_id=?,payment_status='captured',registration_status='ready_for_submission',paid_at=COALESCE(paid_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP WHERE razorpay_order_id=? AND amount_paise=? AND currency='INR'")
        .bind(paymentId,orderId,payment.amount).run();
      await env.DB.prepare("UPDATE razorpay_webhook_events SET processed_at=CURRENT_TIMESTAMP,processing_status=? WHERE event_id=?")
        .bind(upd.meta?.changes?"processed":"ignored",eventId).run();
      return json({ok:true,matched:!!upd.meta?.changes});
    }
    if(type==="payment.failed"&&orderId) {
      await env.DB.prepare("UPDATE tutor_registration_payments SET payment_status='failed',updated_at=CURRENT_TIMESTAMP WHERE razorpay_order_id=? AND payment_status!='captured'").bind(orderId).run();
    }
    await env.DB.prepare("UPDATE razorpay_webhook_events SET processed_at=CURRENT_TIMESTAMP,processing_status='ignored' WHERE event_id=?").bind(eventId).run();
    return json({ok:true,ignored:true});
  } catch {
    if(eventId&&env.DB)try{await env.DB.prepare("UPDATE razorpay_webhook_events SET processing_status='failed' WHERE event_id=?").bind(eventId).run()}catch{}
    return json({error:"Webhook processing failed."},500);
  }
}