-- Tool usage daily totals (see docs/USAGE-COUNTING.md). The Pages Function also creates this table on first use,
-- so running this file is optional: wrangler d1 execute msd-usage --remote --file migrations/0001_tool_usage.sql
CREATE TABLE IF NOT EXISTS tool_usage (
  day TEXT NOT NULL,
  tool TEXT NOT NULL,
  action TEXT NOT NULL,
  source TEXT NOT NULL,
  test INTEGER NOT NULL DEFAULT 0,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, tool, action, source, test)
);

-- Daily guard (see functions/api/usage.js): stops counting after USAGE_DAILY_CAP beacons per UTC day.
CREATE TABLE IF NOT EXISTS usage_daily (
  day TEXT NOT NULL PRIMARY KEY,
  total INTEGER NOT NULL DEFAULT 0
);
