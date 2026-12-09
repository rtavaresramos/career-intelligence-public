export function createDiscoverySchedule(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS job_discovery_attempts (
      board_key TEXT PRIMARY KEY,
      attempted_at INTEGER NOT NULL
    );
  `);
  const claim = db.prepare(`
    INSERT INTO job_discovery_attempts (board_key, attempted_at)
    SELECT ?, ?
    WHERE NOT EXISTS (
      SELECT 1 FROM job_source_preferences WHERE source_id = ? AND enabled = 0
    )
    ON CONFLICT (board_key) DO UPDATE SET attempted_at = excluded.attempted_at
    WHERE job_discovery_attempts.attempted_at <= ?
  `);
  return {
    claim(boardKey, sourceId, now, intervalMs) {
      return claim.run(boardKey, now, sourceId, now - intervalMs).changes > 0;
    },
  };
}
