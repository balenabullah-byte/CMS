# Campus Resource Hub deployment runbook

**Decision: restricted staging only.** The application was built and started locally with a disposable MariaDB database. Before admitting campus users, verify TLS, the trusted ingress path, private database networking, session-volume persistence, recovery and memory limits in the actual hosting environment. Keep real users and campus data out of benchmarking.

## Services and startup

Use one Node web service serving Express under /api and the built Vue application at the same origin, plus one privately reachable MariaDB service. The tested versions were Node 24.19.0 and MariaDB 10.4.32. Test the exact supported MariaDB production image on a restore before adopting it. Do not substitute a MySQL template without testing the generated columns, checks, triggers and views.

Install from the lockfile with `npm ci --include=dev`, run `npm run build`, then `npm start`. The build needs Vite. The running service needs the production dependencies including mysql2, Knex, PDFKit and QRCode. Build assets must be present at runtime. No Chromium is required by the service. railway.toml configures the build, start command and readiness path. Startup verifies the public origin, private session directory, frontend entry point and essential schema columns. /api/health checks the process. /api/ready also queries the database. [Railway health checks](https://docs.railway.com/deployments/healthchecks)

| Variable | Purpose |
|---|---|
| NODE_ENV | Set to production on staging and production. |
| PORT, API_BIND_HOST | Platform HTTP port and optional bind override. Production defaults to all interfaces. |
| CMS_PUBLIC_BASE_URL | Full externally reachable HTTPS origin only. Set the actual deployment hostname. Regenerate printed labels after an origin change. Tokens keep their identity. Development also accepts localhost and private IPv4 HTTP. |
| DB_HOST, DB_PORT, DB_NAME | Private MariaDB service address, port and database. |
| DB_USER, DB_PASSWORD | Secret application account. Use a separate migration/bootstrap account where practical. |
| DB_POOL_MAX | Maximum connections per process, default 10, range 2–32. Budget total connections across replicas. |
| SESSION_DIR | Absolute private, writable persistent mount path outside the web root. Keep a single replica unless all replicas share session storage. |
| COOKIE_SECURE | May enable HTTPS cookies in development. Production always sets Secure. |
| TRUST_PROXY_CIDRS | Optional comma-separated trusted proxy addresses. Determine the actual trusted ingress boundary before configuring. Verify two independent clients rate-limit independently, and direct traffic cannot supply a trusted client address. |
| CAMPUS_TIME_ZONE, TZ | Set campus zone to Asia/Baghdad. Align runtime and database timestamp interpretation and verify midnight boundaries with the target database. |
| PREVENTIVE_INTERVAL_MS, DEADLINE_INTERVAL_MS | Default 60000 each. Workers share the existing connection pool and stop scheduling on shutdown. |
| CAMPUS_BRAND_NAME | Optional university or application name on PDFs. |
| ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD | Temporary bootstrap inputs only. Remove after running the administrator script. |

Use platform variables in hosting. Local development reads ignored server/.env relative to server/environment.js. Restart the Node process after changes. Exclude .env files, development logins, uploads, fixture exports and backups from the build context. The startup command does not execute seeds. Write operational output to stdout/stderr. Attachment metadata is available through authorized request routes. Binary attachment storage and delivery are outside this implementation. If required for launch, provision private storage and implement and test authorization before accepting uploads.

## Database initialization and recovery

1. Choose a fresh empty staging database. Run `SELECT DATABASE(), VERSION(); SHOW FULL TABLES;` through its private connection. Record the selected database and server version.
2. For a **new and empty** database import server/schema.sql with a MariaDB client supporting DELIMITER. Example from a MariaDB client session: `USE campus_staging;` followed by `SOURCE /absolute/path/server/schema.sql`. Select the actual provisioned name. In phpMyAdmin select that database, choose **Import**, select the same file and verify the result. The canonical schema already includes 006.
3. For **existing data**, first quiesce writes and back up data, schema, triggers and views with the MariaDB dump utility. Store a checksum and restore to a separate database. Compare information_schema to the canonical structure. Inspect server/migrations in version order and apply only missing changes on the restore first. Some older ALTER statements are not repeatable. Import each required migration individually into the confirmed target, including 006_preventive_maintenance.sql when 003–005 are present and 006 is missing. Never import schema.sql on this path.
4. Check schema parity, all foreign keys, generated columns, unique active assignments and QR targets, unique plan/date occurrences and immutable audit triggers. Compare request counts and historical locations before and after. On failure, stop new traffic, restore the verified backup into a new database, validate it, and switch the service configuration after approval.
5. Provision the first administrator with `node server/scripts/create-admin.js` against the intended fresh target. Verify login, remove bootstrap secrets, provision authorized staff through the application. Do not copy the development database into production.
6. Confirm readiness and sign in over HTTPS. Verify Vue deep links, role scope, worker notifications, QR origins, export glyphs in the campus languages, restart behavior and session persistence. Run one synthetic maintenance lifecycle before staging sign-off. Use the benchmarks runbook only after separate authorization.

## Hosting evidence still required

Measure resident memory with concurrent exports and login attempts on the selected instance. The audit measured roughly 65 MiB additional RSS during a local password concurrency probe. PDF exports are bounded and may ask for narrower filters. Validate working memory with realistic rows. A sleeping service processes due work after waking. Exact-time reminders require a running worker. Verify graceful SIGTERM on Linux using an in-flight transaction. Windows child shutdown and controlled restart were exercised locally. Test backup restore, mount permissions, health check reachability and network restrictions in staging before public release.
