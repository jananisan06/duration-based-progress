# Test Results & Verification Summary (`duration-based-progress`)

> All counts, timings, and responses below reflect actual executed commands in this workspace. No unexecuted checks are reported as passing.

---

## 1. Automated Backend Unit, Integration & MongoDB Tests (`vitest run`)

Executed in `backend/` via `RUN_ISOLATED_MONGO_TEST=true npm test`:
- **Result:** Exit code `0` — **5 test files passed, 35 tests passed, 0 failed, 0 skipped** (`Duration: 4.53s`).

| Suite | Passed | Verified Coverage |
| --- | :---: | --- |
| `tests/workingDays.test.ts` | 9 / 9 | Calendar date validation, weekends, holidays, holiday-on-weekend, custom Sun–Thu workweek, prefix-sum parity, before/on/after boundaries, zero working days, timezone handling. |
| `tests/progressCalculator.test.ts` | 6 / 6 | Duration-based leaf actual/fallback, invalid percentage/status rejection, 10/6/40% benchmark, multi-level equal-child mean, soft-deleted exclusion, missing/deleted-parent, cycle, duplicate, cross-project checks. |
| `tests/milestoneEngine.test.ts` | 7 / 7 | **Section 21 Reference Fixture** (`Milestone Planned = 30%`, `Actual = 26.25%`, `Variance = -3.75`, `Explore Planned = 75%`, `Explore Actual = 65.63%`, `Duration Planned = 33.33%`, `Actual = 28.13%`, `Variance = -5.21`), mixed/repeating/0% weightages, Strict/Normalization (including all-zero rejection)/Flexible modes, zero-weightage parent & zero-working-day leaves, child-outside-project warning, order invariance. |
| `tests/api.test.ts` | 8 / 8 | Duration-based regression across `/api/health`, `/api/projects`, `/api/projects/P001/progress?asOfDate=2026-12-15` (`3/2` working days for `T006`), historical/future `asOfDate`, cross-project isolation, leaf `PATCH`, validation errors, calendar `GET`. |
| `tests/projectAndTaskCreation.test.ts` | 5 / 5 | `POST /api/projects` (auto-ID, duplicate `409`, bad dates `400`, empty project), `POST /api/projects/:id/tasks` (Phase/Group/Leaf hierarchy, orphan/cross-project rejection, date warning), `GET/PATCH /milestone-settings` (all 3 modes + optimistic concurrency `409`), `PUT /calendar`, and **isolated `duration_progress_test_db` persistence across Mongoose disconnect/reconnect** (`mongo:8.0`). |

---

## 2. Frontend Build & Unit Tests (`ng build` & `ng test`)

Executed in `frontend/`:
- **`npm run build` (`ng build`):** Exit code `0` (`Initial total: 710.43 kB`, lazy chunks for `analytics`, `planner`, `dashboard`, and `calendar`).
- **`npx ng test --watch=false`:** Exit code `0` — **1 test file passed, 3 tests passed, 0 failed, 0 skipped** (`src/app/app.spec.ts`).

---

## 3. Performance Benchmarks (`npm run benchmark`)

Measured in `backend/` via `tsx tests/benchmark.ts` (isolated from DB/HTTP/UI):

| Task Count | Leaf Count | Hierarchy Build | Duration Total | Milestone Total |
| ---: | ---: | ---: | ---: | ---: |
| **100** | 85 | 0.289 ms | 7.826 ms | 3.985 ms |
| **1,000** | 900 | 1.076 ms | 14.959 ms | 17.519 ms |
| **10,000** | 9,000 | 3.749 ms | 167.650 ms | 244.053 ms |

---

## 4. Live Server & MongoDB Read-Only Verification (`duration_progress_db`)

- **Backend (`http://localhost:4000`, `DATA_SOURCE=mongodb`):** Connected to `duration_progress_db` (`Existing records detected: projects=2, calendars=2, tasks=21; skipping seed without overwriting`).
- **`GET /api/health`:** `200 OK` (`dataSource: "mongodb"`, `databaseName: "duration_progress_db"`, `dbConnected: true`).
- **`GET /api/projects/P001/progress?method=duration&asOfDate=2026-12-15`:** `plannedProgress: 33.33`, `actualProgress: 48.75`, `variance: 15.42`, `scheduleIndicator: "AHEAD_OF_SCHEDULE"`.
- **`GET /api/projects/P001/progress?method=milestone&asOfDate=2026-12-15`:** `plannedProgress: 33.33`, `actualProgress: 48.75`, `variance: 15.42`, `milestoneValidationMode: "STRICT"`, `milestoneConfigStatus: "FINALIZED"`, `isFinalizedReport: true`.

---

## 5. Automated Browser Verification Note

- Automated Chrome DevTools browser walkthrough could not connect because Chrome's remote debugging confirmation dialog (`chrome://inspect/#remote-debugging` → **Allow**) timed out after 60s. Both `http://localhost:4200` and `http://localhost:4000` are running locally for manual browser inspection.
