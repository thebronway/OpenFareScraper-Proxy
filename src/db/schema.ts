/** Tables are created on startup by both processes, so every statement must be idempotent. */
export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS process_heartbeats (
    name TEXT PRIMARY KEY,
    pid INTEGER NOT NULL,
    version TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
  )`,
  // Single row (id = 1). password_hash is NULL until the admin password is set on first start.
  `CREATE TABLE IF NOT EXISTS auth_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    username TEXT NOT NULL,
    password_hash TEXT,
    password_salt TEXT,
    updated_at INTEGER NOT NULL
  )`,
  `INSERT OR IGNORE INTO auth_config (id, username, password_hash, password_salt, updated_at)
   VALUES (1, 'admin', NULL, NULL, 0)`,
  // Only the SHA-256 hash of each session token is stored, never the token itself.
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    user_agent TEXT,
    created_at INTEGER NOT NULL,
    last_active_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS admin_sessions_expires_at ON admin_sessions (expires_at)`,
  // Failed sign-ins per client address, for the lockout.
  `CREATE TABLE IF NOT EXISTS login_attempts (
    ip_address TEXT PRIMARY KEY,
    failed_count INTEGER NOT NULL,
    locked_until INTEGER,
    last_attempt_at INTEGER NOT NULL
  )`,
  // Single row (id = 1): the last public IP lookup. ip and checked_at keep the last success.
  `CREATE TABLE IF NOT EXISTS public_ip_status (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    ip TEXT,
    service_url TEXT,
    checked_at INTEGER,
    last_attempt_at INTEGER NOT NULL,
    error TEXT
  )`,
  // Single row (id = 1): admin page preferences, which sites the relay may reach, the pause switch, the daily limits (NULL for none) and the update check.
  `CREATE TABLE IF NOT EXISTS admin_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    time_format TEXT NOT NULL DEFAULT '12h' CHECK (time_format IN ('12h', '24h')),
    updated_at INTEGER NOT NULL,
    site_access TEXT NOT NULL DEFAULT 'flight_sites' CHECK (site_access IN ('flight_sites', 'any_public')),
    paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1)),
    daily_connection_limit INTEGER CHECK (daily_connection_limit > 0),
    daily_data_limit_mb INTEGER CHECK (daily_data_limit_mb > 0),
    update_checks INTEGER NOT NULL DEFAULT 1 CHECK (update_checks IN (0, 1))
  )`,
  `INSERT OR IGNORE INTO admin_settings (id, time_format, updated_at) VALUES (1, '12h', 0)`,
  // Single row (id = 1): the relay port's TLS key and self-signed certificate, created on first start.
  `CREATE TABLE IF NOT EXISTS relay_certificate (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    key_pem TEXT NOT NULL,
    cert_pem TEXT NOT NULL,
    fingerprint TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  // OpenFareScraper instances trusted on the relay port, by their client certificate. Only the certificate is stored, never a key.
  `CREATE TABLE IF NOT EXISTS paired_instances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    cert_pem TEXT NOT NULL,
    fingerprint TEXT NOT NULL UNIQUE,
    paired_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_connected_at INTEGER
  )`,
  // Single row (id = 1): the active pairing code. Only the SHA-256 hash of its secret is stored.
  `CREATE TABLE IF NOT EXISTS pairing_code (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    secret_hash TEXT NOT NULL,
    instance_name TEXT NOT NULL,
    address TEXT NOT NULL,
    relay_fingerprint TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    used_at INTEGER,
    replaces_instance_id INTEGER
  )`,
  // Single row (id = 1): the address OpenFareScraper uses to reach the relay, as host:port.
  `CREATE TABLE IF NOT EXISTS relay_endpoint (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    address TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  // The relay's open tunnels per client certificate, written by the relay when they change. Cleared when it starts.
  `CREATE TABLE IF NOT EXISTS relay_connections (
    fingerprint TEXT PRIMARY KEY,
    open_tunnels INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  // Hostnames refused because they are not allowed sites, counted per day (YYYY-MM-DD in the container's TZ).
  `CREATE TABLE IF NOT EXISTS blocked_domains (
    day TEXT NOT NULL,
    host TEXT NOT NULL,
    count INTEGER NOT NULL,
    last_blocked_at INTEGER NOT NULL,
    PRIMARY KEY (day, host)
  )`,
  // Connections opened and bytes carried per day (YYYY-MM-DD in the container's TZ), written by the relay.
  `CREATE TABLE IF NOT EXISTS daily_usage (
    day TEXT PRIMARY KEY,
    connections INTEGER NOT NULL,
    bytes INTEGER NOT NULL
  )`,
  // The same per paired instance. The name is kept so an instance's history can still be read after it is revoked.
  `CREATE TABLE IF NOT EXISTS instance_usage (
    day TEXT NOT NULL,
    instance_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    connections INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    PRIMARY KEY (day, instance_id)
  )`,
  // The same per hostname reached, never a full URL.
  `CREATE TABLE IF NOT EXISTS reached_domains (
    day TEXT NOT NULL,
    host TEXT NOT NULL,
    connections INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    PRIMARY KEY (day, host)
  )`,
  // CONNECT requests refused per day, by reason. blocked_domains has the hostnames that are not allowed sites.
  `CREATE TABLE IF NOT EXISTS refused_connections (
    day TEXT NOT NULL,
    reason TEXT NOT NULL,
    count INTEGER NOT NULL,
    PRIMARY KEY (day, reason)
  )`,
  // Single row (id = 1): the last update check on GitHub, and what has been dismissed. dismissed_until is NULL for forever.
  `CREATE TABLE IF NOT EXISTS update_check (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    latest_version TEXT,
    announcements_json TEXT NOT NULL DEFAULT '[]',
    checked_at INTEGER,
    last_attempt_at INTEGER,
    error TEXT,
    dismissed_version TEXT,
    dismissed_until INTEGER,
    dismissed_announcements_json TEXT NOT NULL DEFAULT '[]'
  )`,
];

/**
 * Columns added after their table was first released. openDatabase() adds any that are missing, so databases
 * made by an earlier version gain them. Every column here is also in its CREATE TABLE statement above.
 */
export const ADDED_COLUMNS: readonly { table: string; column: string; definition: string }[] = [
  // v0.1.6: when the instance last opened a connection with its paired certificate
  { table: 'paired_instances', column: 'last_connected_at', definition: 'INTEGER' },
  // v0.1.6: the paired instance a re-pair code gives a new certificate, or NULL for a new instance
  { table: 'pairing_code', column: 'replaces_instance_id', definition: 'INTEGER' },
  // v0.1.10: which sites the relay may reach
  {
    table: 'admin_settings',
    column: 'site_access',
    definition: "TEXT NOT NULL DEFAULT 'flight_sites' CHECK (site_access IN ('flight_sites', 'any_public'))",
  },
  // v0.1.11: the pause switch and the daily limits, NULL for no limit
  { table: 'admin_settings', column: 'paused', definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1))' },
  { table: 'admin_settings', column: 'daily_connection_limit', definition: 'INTEGER CHECK (daily_connection_limit > 0)' },
  { table: 'admin_settings', column: 'daily_data_limit_mb', definition: 'INTEGER CHECK (daily_data_limit_mb > 0)' },
  // v0.1.13: whether the relay checks GitHub for updates and announcements
  { table: 'admin_settings', column: 'update_checks', definition: 'INTEGER NOT NULL DEFAULT 1 CHECK (update_checks IN (0, 1))' },
];
