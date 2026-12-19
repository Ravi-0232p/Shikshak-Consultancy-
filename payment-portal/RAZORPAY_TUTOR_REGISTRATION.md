# Razorpay Tutor Registration Integration

Status: implementation scaffold only; not enabled in production.

## Scope
- Razorpay Standard Checkout for Tutor Registration only.
- Keep the existing Cloudflare Pages project and D1 database.
- Keep the existing manual UPI portal and all non-tutor payment purposes unchanged.
- Do not accept a client-supplied amount. The server reads the configured tutor registration fee.
- No registration is marked paid based only on a browser callback.

## Planned flow
1. Tutor submits the existing registration fields to the server-side payment flow.
2. Server validates the fields and reads the fixed fee from server-side configuration.
3. Server creates a Razorpay Order and stores the pending payment plus registration payload in D1.
4. Browser opens Razorpay Standard Checkout with the returned public Key ID and server-created order ID.
5. Browser sends the payment callback to the server.
6. Server retrieves the original order ID from D1 and verifies HMAC-SHA256 using the Razorpay Key Secret; it also checks the payment/order state with Razorpay before accepting it.
7. A signed webhook is verified against the raw request body using the separate Webhook Secret. Event IDs are stored to make processing idempotent.
8. Only a verified captured/paid transaction can move the tutor registration to submission-ready.
9. The integration is not production-ready until the existing teacher registration endpoint is changed to reject unpaid direct submissions and accept only the verified server-side handoff.

## Required Cloudflare Pages production secrets
- RAZORPAY_KEY_ID
- RAZORPAY_KEY_SECRET
- RAZORPAY_WEBHOOK_SECRET
- TUTOR_REGISTRATION_FEE_PAISE (fixed integer paise; never supplied by browser)

## Required integration configuration
- Razorpay account activated for live payments.
- Separate Test and Live API keys.
- Webhook endpoint configured for payment.captured, payment.failed, and order.paid.
- Registration fee confirmed by the business owner.
- Secure server-to-server handoff to the existing teacher-registration Worker, with a separate shared secret, before disabling the old direct registration path.

## Deployment gates
- Do not apply the migration to production until code review and a D1 backup are complete.
- Do not enable preview/production deployments until the Pages preview configuration is deliberately enabled and tested.
- Test success, failure, cancellation, replayed webhook, duplicate callback, wrong signature, amount mismatch, and direct unpaid registration.
- Keep existing UPI endpoints and database records untouched.
