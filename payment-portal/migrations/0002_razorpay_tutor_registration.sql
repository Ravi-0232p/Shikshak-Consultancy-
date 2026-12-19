-- Razorpay Tutor Registration only.
-- Apply to the existing shikshak-payments D1 database after review.
-- The existing payment_orders/manual-UPI tables are intentionally unchanged.

CREATE TABLE IF NOT EXISTS tutor_registration_payments (
  id TEXT PRIMARY KEY,
  application_ref TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  registration_payload TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  razorpay_order_id TEXT NOT NULL UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  payment_status TEXT NOT NULL DEFAULT 'created'
    CHECK (payment_status IN ('created','authorized','captured','failed')),
  registration_status TEXT NOT NULL DEFAULT 'awaiting_payment'
    CHECK (registration_status IN ('awaiting_payment','ready_for_submission','submitted','blocked')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tutor_reg_payments_phone
  ON tutor_registration_payments(phone);

CREATE INDEX IF NOT EXISTS idx_tutor_reg_payments_status
  ON tutor_registration_payments(payment_status, registration_status);

CREATE TABLE IF NOT EXISTS razorpay_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  order_id TEXT,
  payment_id TEXT,
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at TEXT,
  processing_status TEXT NOT NULL DEFAULT 'received'
    CHECK (processing_status IN ('received','processed','ignored','failed'))
);
