# Independent maintenance release audit

**28 November 2026 · CONDITIONAL GO for restricted Railway staging with synthetic data.** The ordinary, QR and scheduled request workflows ran against isolated MariaDB databases. A technician needed a specific assignment for operational access. Local production startup, six downloadable report types and database parity were verified. Public release requires the hosting checks in the deployment runbook.

## Provenance and architecture

The checkout was on phase-3.5-3.6. The local HEAD and tracking reference were cbad256. The v3.4.0 tag and backup/phase-3.4 pointed to ad1d967. Between those commits, Phase 3.4 added its fixes report, environment loader, development asset seed and QR fixture runner. It modified README, package.json, environment example, connection, QR controller, entry point and two acceptance tests. The comparison showed no deleted files.

The next phases were present as a 34-file staged diff, with additional unstaged edits. The staged diff contained 948 insertions and 5 deletions. There is no separate Gemini commit in this history. The assessment applies to the working tree. Individual author attribution would require additional provenance. No repository-root AGENTS.md was present. Existing project reports, repository guides, source, design references and package manifests informed the checks.

New implementation domains include preventive plans, occurrences, per-assignment inspection results, anchored recurrence and report queries. Each has Express routes, controllers and Joi validation. The code reuses the Knex/mysql2 connection. The worker performs its own bounded transaction queries in server/module. The six-report endpoint has a shared query/summary path for preview and both downloads. PDFKit was the added direct runtime dependency. No second ORM, frontend framework or browser-based PDF runtime was introduced.

Vue uses the existing shell, router, authenticated API client, filters, components and semantic colors. Impeccable and Frontend App Builder guided review of rendered layouts, labels, keyboard operation, compact spacing and mobile navigation. The report picker needed an accessible name. Saving one checklist item previously replaced unsaved edits in adjacent rows. Both were corrected. Asset search now explicitly applies the filter on Enter.

## Data and migration verification

Development was cms_maintenance on MariaDB 10.4.32. Initially it held 20 tables and one view, zero assets, one QR record and eleven maintenance requests, none QR-linked. These counts differ from the intended demo fixtures. All three acceptance scenarios used synthetic data in uniquely named, separately created databases.

A private backup was restored to a disposable database before 006 was tested twice and applied to development. SHA-256 of the pre-006 backup was `A8E869EB4C6CF72B5DF82860A66255D2B1161F20A4D818639606C71F3097910E`. Post-migration checks found all eleven existing requests retained their unknown historical maintenance type. The resulting database had 23 base tables, one view and 14 triggers. Against a fresh canonical install, the audit compared 221 column rows, 121 index entries, 106 key-column entries, 23 checks, 54 foreign-key definitions and the bodies of all 14 triggers and the view. These are metadata entry counts. No schema reset or full-schema import was performed on development.

## Findings and corrections

| Severity | Finding and disposition |
|---|---|
| P1 | The production process needed a single-service frontend/API entry point, Vue history fallback, correct bind address and database-aware readiness. Added these, required the build, checked essential tables at boot, and verified deep links and JSON API 404s in a real child process. |
| P1 | Cookie security depended on deployment configuration. Production now enforces Secure even with COOKIE_SECURE=false. The production test checked Secure, HttpOnly and SameSite=Strict on a successful login. Private session storage is checked at boot. |
| P1 | One preventive transaction failure could stop independent due plans from being serviced during a poll. Failures now remain isolated by plan, and the worker reports failure after processing remaining candidates and reminders. An injected isolated DB error rolled back the request and occurrence; subsequent runs produced exactly one request. |
| P2 | Concurrent password hashing could consume excessive memory. Capped in-flight scrypt work at two, retaining the existing cost. A local three-operation probe accepted two, returned one 429 and consumed approximately 65 MiB additional peak RSS over 1.1 seconds. |
| P2 | Wide PDFs needed a stable request identifier even when no assignment existed. Repeated request and assignment identifiers across column groups and inspected the generated pages. |
| P2 | QR analytics needed a scheduled-source label. Preventive reports now include active and future-dated plan inventory. Corrected checklist draft preservation, report picker labeling and keyboard search. |
| P2 | Local MariaDB was listening on all interfaces. Host firewall reachability was outside the application test. Configure a private listener/network in staging and restrict development database exposure before LAN testing. |
| P2 | PDFs were verified with Latin-script synthetic data. Verify campus language glyphs and bidirectional text with representative names before distributing official documents. Attachment routes list authorized metadata. Binary evidence upload/download requires additional implementation if required for launch. |

Source review covered parameterized queries, validated filters and writes, role/account binding, disabled accounts, session expiry and revocation, same-origin API writes, cookie attributes, error responses, QR redirect destinations and attachment metadata access. Role removal, disabled-user login, password changes, private records and negative authorization checks ran against the local API. Existing credentials, private student data and QR tokens are excluded from the evidence. The dependency advisory check returned zero known vulnerabilities at audit time. This is a scoped application review.

## Workflows and data accuracy

- **Ordinary maintenance** — a member submitted a request. Two technicians had no operational access while submitted or approved. Assignment gave access to one technician. Completion, verification, final reporter notification, reopening, reassignment, cancellation and historical access were exercised in the API and browser.
- **QR maintenance** — the admin generated a projector label. The downloaded image decoded to the configured test origin. Signed-out scanning returned to the resource after login. Submission persisted the QR association and request location. The assigned repair was closed and appeared in asset history. Transfer changed subsequent scans, preserved historical request location, and stale submission, revoked and replaced labels were rejected. Room/building reporting and permission checks also ran.
- **Preventive maintenance** — a coordinator created a month-end AC plan with required and optional items. Controlled dates and concurrent polls generated one request. The worker retried after rollback and recovered in a new Node process. Plan edits preserved the occurrence checklist. A failed item required an observation, remained failed at completion, and supported one corrective follow-up. Closure updated asset history. Tests exercised a one-time plan, skipped overlapping work, transfer, retirement, notifications, historical location, and archive restrictions.
- **Reports** — all six previews and both downloads were requested through authenticated endpoints with authorization denials and empty preview filters. A known preventive fixture produced two generated occurrences, one skipped, one verified, one failed finding and 25 recorded labor minutes on the completed inspection. Every CSV detail row and column was compared to its matching JSON preview, allowing the protective spreadsheet prefix. PyMuPDF opened each file and verified report titles, per-page numbering and word bounds. PDF lengths were 3, 2, 2, 2, 2 and 2 pages for maintenance, technicians, assets, causes, preventive and deadlines respectively. A separate 35-row pagination fixture generated seven pages. First and last pages were inspected visually. [First page](design/phase-3.7/pdf-first.png) · [Last page](design/phase-3.7/pdf-last.png)

## Commands and observed results

Run from the repository root with Node 24 and an installed Chrome. Set TEST_DB_PORT, TEST_DB_USER and optionally TEST_DB_PASSWORD for a **local** test instance capable of creating disposable schemas. CHROMIUM_PATH points to the installed browser. For file inspection, set PROGRAM_ARTIFACTS and UI_SCREENSHOTS to a private temporary directory. On this Windows workstation the isolated scripts were invoked through Node's env-file launcher, mapping the local DB_USER/DB_PORT/DB_PASSWORD variables to TEST_DB_* in memory before importing each listed script. No credential value is required in a command transcript.

| Command or test entry point | Exit | Observed result |
|---|---:|---|
| npm.cmd test | 0 | 14 passed, zero failed, skipped or cancelled. Covers sessions, validation, lifecycle, calendar and CSV edge cases. |
| node server/tests/api-full-test.mjs | 0 | Auth, administration, catalogues, workflow, role changes, invalid input, notifications, logging and analytics assertions. |
| node server/tests/migration-test.mjs | 0 | Existing assignment-completion migration suite passed. |
| node server/tests/schema-parity.mjs | 0 | Eight metadata comparisons matched the live database. |
| node server/tests/technician-visibility.mjs | 0 | Two-technician API and browser isolation including reassign/reopen, notifications, dashboards and history. |
| node server/tests/ui-integration.mjs | 0 | Four-role browser workflow passed on serial rerun. |
| node server/tests/asset-management.mjs | 0 | 138 API response checks and 195 viewport/theme checks plus persistence assertions. |
| node server/tests/qr-reporting.mjs | 0 | 179 API response checks and 255 viewport/theme checks plus image decode and persisted relationships. |
| node server/tests/maintenance-program.mjs | 0 | Preventive and six-report suite, 239 API response checks and 75 viewport/theme checks before adding the extended historical-attempt regression. |
| npm.cmd run build | 0 | Vite transformed 1,825 modules and wrote dist. |
| node server/tests/production-start.mjs | 0 | Production child process, readiness, history URLs, API 404, response headers and secure session. |
| npm audit | 0 | Zero known advisories returned. |
| k6 inspect benchmarks/workload.js; k6 run benchmarks/workload.js | 0 | Local smoke profile only. One VU, two successful health requests, zero unexpected HTTP errors. |
| PyMuPDF plus Python csv comparison | 0 | Six real export pairs and a seven-page pagination fixture checked as described above. |

Earlier checks exposed an ambiguous fixture title, a missing report control label, browser timing failures during overlapping suites, an intermittent Enter-key search timeout and a startup smoke timeout during a simultaneous build. Fixture titles, selector accessibility and explicit Enter behavior were corrected. Suites ran separately for final verification. Earlier failing runs are excluded from the passing counts.

Automated browser coverage used widths 375, 768, 823, 1024 and 1440 in light, dark and system modes. Tests exercised responsive menus, dialog focus, keyboard activation, overflow and page errors. Synthetic rendered evidence includes the [desktop plan form](design/phase-3.7/pm-form-1440-light.png), [mobile inspection](design/phase-3.7/pm-inspection-375-dark.png) and [mobile Reports Center](design/phase-3.7/report-center-375-dark.png). A physical phone, printed label, screen reader and separate faculty-device walkthrough were outside the executed checks.

## Performance and operation

The due-plan query used idx_pm_due under EXPLAIN. The worker processes up to 20 plans per poll, with persisted dates and key-based notification deduplication. It resumes on waking. Report detail is bounded at 500 rows/1.5 MB, PDF slots at two per process and database pool size is configurable. A local 35-row synthetic PDF probe returned 15,757 bytes in 92 ms with a 12.6 MiB peak RSS increase. Separate local health requests cannot estimate production capacity. [Benchmark procedure](benchmarks/README.md)

## Assessment

| Area | Result | Supporting evidence |
|---|---|---|
| Backend architecture | PASS | Existing Knex connection, routed middleware, Joi, domain modules and scoped transactions. |
| Frontend architecture | FIXED | Shared Vue shell/API and report selection, checklist draft and asset search changes. |
| Database integrity | PASS | Restored backup, migration execution, live schema parity and isolated integrity checks. |
| Authentication | FIXED | Mandatory Secure production cookie, bounded scrypt, session and login regressions. |
| Role permissions | PASS | Direct API ownership/role tests and separate technicians. |
| Ordinary maintenance workflow | PASS | Submitted through closure, reopening, historical access and reporter notification. |
| Asset management | PASS | Registration, valid locations, status, transfer, retirement, audit and analytic assertions. |
| QR reporting | PASS | PNG decode, login return, persisted submission, lifecycle, replacement and revocation. |
| Preventive maintenance | FIXED | Atomic generation, rollback/restart, snapshot checklist, completion and history. |
| PDF reporting | FIXED | Six real PDFs plus repeated identifiers and multipage rendered inspection. |
| CSV reporting | PASS | Six exports matched preview detail, quoting and formula protection tested. |
| Notifications | PASS | Intended workflow recipients, read state and preventive deduplication tested. |
| Administrative audit logs | PASS | Authenticated actors, immutability and secret exclusion checked. |
| Deadline policies | PASS | Existing policy/snapshot tests and deadline export exercised. |
| Analytics | FIXED | Known fixture counts, scheduled QR source label and preventive plan inventory. |
| Security | FIXED | Scoped authorization, session hardening and concurrency checks. Hosted perimeter remains open for staging verification. |
| Responsive UI | FIXED | Five viewport widths, three themes, keyboard control and rendered screenshots. |
| Production build | PASS | Successful build and local production process served frontend and API. |
| Railway readiness | BLOCKED | Local entry point verified. Actual private networking, TLS, persistence, resource limits and recovery require the staging environment. |
| Benchmark preparation | PASS | Nine selectable workloads, target/write confirmation, thresholds and local smoke execution. |

## File inventory and handoff

The incoming staged work included package.json/package-lock.json; server/index.js and schema.sql; migration 006; preventive and report-center controllers, routes and validators; asset, assignment, audit, maintenance, calendar, worker, preventive, report-center and export modules; assignment controller; shared maintenance/report definitions; asset/program/calendar tests; Vue shell, API, routes, assignment details, Preventive, InspectionChecklist and ReportCenter. No baseline file deletion was identified.

Audit corrections and supporting files include server/.env.example, server/README.md, server/connection.js, server/index.js, server/config/public-origin.js, server/controller/qr.controller.js, server/security/password.js, server/security/session.js, the assignment/preventive/report modules and tests, src/components/InspectionChecklist.vue, src/views/{Assets,QrAnalytics,ReportCenter}.vue, server/tests/{production-start,schema-parity}.mjs, package.json, railway.toml, benchmarks/, design/phase-3.7/, and the phase and deployment documents. Use git diff HEAD for tracked changes and git status --short for the new files.

The next release step is **restricted staging**. Use the [deployment runbook](DEPLOYMENT-READINESS.md) for database initialization, bootstrap, HTTPS, origin, persistent sessions, shutdown and recovery. Keep staging synthetic while validating platform behavior and the local MariaDB production version choice. Follow with authorized, staged k6 benchmarks and optimization from measurements. No hosted resources were created, and no changes were committed or pushed.

For a checkpoint, review `git status --short --branch`, `git diff HEAD --stat`, `git diff --cached` and `git diff`. Review and stage the intended files explicitly, including approved new files. Check `git diff --cached --check` and the staged file list for secrets, private exports and credentials. Then the owner can run `git commit -m "Audit maintenance release for restricted staging"`.
