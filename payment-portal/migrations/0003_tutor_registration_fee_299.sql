INSERT INTO portal_settings (setting_key, setting_value, updated_at)
VALUES ('tutor_registration_fee_paise', '29900', CURRENT_TIMESTAMP)
ON CONFLICT(setting_key) DO UPDATE SET
  setting_value = excluded.setting_value,
  updated_at = CURRENT_TIMESTAMP;
