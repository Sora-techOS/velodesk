CREATE TABLE IF NOT EXISTS bot_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  ciphertext TEXT NOT NULL,
  nonce TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  morning_sent_date TEXT,
  evening_sent_date TEXT,
  last_update_id INTEGER NOT NULL DEFAULT 0
);
