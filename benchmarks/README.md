# Campus Resource Hub k6 workloads

Run `k6 run benchmarks/workload.js` against a dedicated local benchmark instance. The default performs two health checks with one virtual user and a two-to-four-second think time. Use an isolated database initialized from the canonical schema. Populate synthetic accounts and records before testing. Inspect logs and DB invariants before increasing load.

Select `BENCH_WORKLOAD` from smoke, authentication, reporting, retrieval, coordinator, technician, notifications, analytics or mixed. Coordinator and technician modes read their queues. Reporting writes a marked request and requires `CONFIRM_WRITES=yes`, `BENCH_BUILDING_ID` and `BENCH_CATEGORY_ID`. Mixed rotates among read operations. Authenticated modes require `CONFIRM_SYNTHETIC=yes` and the applicable `BENCH_CAMPUS_MEMBER_EMAIL/PASSWORD`, `BENCH_COORDINATOR_EMAIL/PASSWORD` and `BENCH_TECHNICIAN_EMAIL/PASSWORD` environment pairs. Keep credentials outside source control. Do not use production accounts.

Set `BENCH_ORIGIN` to a local origin or authorized HTTPS staging origin. Remote execution requires `CONFIRM_REMOTE_ORIGIN` to equal the full origin. Start at one VU. Review resource usage and errors before separately authorizing 5, 10, 25 or 50 VUs with matching `BENCH_VUS` and `CONFIRM_VUS`. The auth rate limiter remains active. A throttled run is a measured outcome. The script deliberately does not retry denied logins.

Engineering targets are standard p95 below 500 ms, analytics p95 below 1 s, unexpected HTTP failures below 1%, and all response assertions passing. Scope and counts must also pass the two-technician and scheduler integration tests. Check the following queries after each write run. Both should return zero rows.

```sql
SELECT request_id FROM work_assignments WHERE ended_at IS NULL GROUP BY request_id HAVING COUNT(*)>1;
SELECT plan_id,scheduled_date FROM preventive_maintenance_occurrences GROUP BY plan_id,scheduled_date HAVING COUNT(*)>1;
```

Record the git revision, dataset counts, worker intervals, pool size, host limits, VUs, duration, percentiles, errors, peak RSS and DB connections. Keep synthetic output separate from application logs. No Railway performance result is claimed. [k6 thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/)
