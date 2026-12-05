# Deployment readiness

This standalone portal is isolated in the `payment-portal` branch and Cloudflare Pages project `shikshak-payments`.

- D1 binding name: `DB`
- Database: `shikshak-payments`
- UPI: `paytm.s4vfe03@pty`
- Manual verification only; UTR submission never marks an order paid.
- Set the Cloudflare Pages secret `ADMIN_PASSWORD` before enabling admin verification.
- Do not connect the custom domain until the owner explicitly approves DNS changes.
