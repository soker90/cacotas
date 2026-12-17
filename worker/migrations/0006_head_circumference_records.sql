CREATE TABLE head_circumference_records (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  household_id TEXT NOT NULL REFERENCES households(id),
  baby_id TEXT NOT NULL,
  baby_seq INTEGER NOT NULL,
  head_circumference_cm REAL NOT NULL,
  recorded_at INTEGER NOT NULL,
  device_id TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  is_deleted INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX idx_head_circumference_records_baby_seq ON head_circumference_records(baby_id, baby_seq);
CREATE INDEX idx_head_circumference_records_household ON head_circumference_records(household_id);
