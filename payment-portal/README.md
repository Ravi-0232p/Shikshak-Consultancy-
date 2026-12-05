# SHIKSHAK CONSULTANCY Payments

Standalone Cloudflare Pages payment portal. Uses D1 for payment requests. UPI reference submissions remain pending until manually matched against the merchant/bank record. Do not treat screenshots or client-supplied UTRs as proof of payment.

Required Pages configuration:
- D1 binding: `DB` -> `shikshak-payments`
- Secret: `ADMIN_PASSWORD` (set a unique long password)
- Project root directory: `payment-portal`
- No custom domain/DNS required for preview on pages.dev.

Initial UPI recipient is the user's Paytm personal UPI ID; beneficiary display name may show as Prashant Mishra. Replace only after obtaining the approved Paytm Business merchant QR/UPI details.
