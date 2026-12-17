# Test Results & Verification Summary (`duration-based-progress`)

> All counts and timings below reflect actual executed commands in this workspace. No synthetic or unexecuted test passes are reported.

---

## 1. Automated Backend Unit & API Integration Tests (`vitest run`)

Executed in `backend/` via `npm test`:
- **Command Result:** Exit code `0` — **3 test files passed, 23 tests passed** (`Duration: 3.15s`).

| Suite | Tests Passed | Verified Coverage |
| --- | :---: | --- |
| `tests/workingDays.test.ts` | 9 / 9 | Strict ISO calendar date validation (`2026-02-30` rejected), Mon–Fri default weekends, holiday exclusion without double-counting weekend holidays, custom Sun–Thu workweek, 10-total / 6-elapsed working days = `60%`, prefix-sum parity with direct counting, before-start `0%`, after-end `100%` cap, single-working-day tasks, reversed/zero-working-day invalid spans, and timezone local-date conversion (`UTC` vs `Asia/Kolkata`). |
| `tests/progressCalculator.test.ts` | 6 / 6 | Explicit `0%` preservation, status-based fallbacks (`NOT_STARTED: 0`, `OPEN: 0`, `IN_PROGRESS: 50`, `COMPLETED: 100`, `CLOSED: 100`), invalid percentage (`-5`, `101`, `NaN`) & unknown status rejection, reference `10 / 6 / 40%` -> `60%` planned / `40%` actual / `-20` variance / `BEHIND_SCHEDULE`, multi-level & >3-level equal-child arithmetic mean aggregation, soft-deleted task exclusion, empty projects, empty parent groups, missing parents, deleted parents with remaining active children, cycles, duplicate IDs, and cross-project mismatch errors. |
| `tests/api.test.ts` | 8 / 8 | `GET /api/health`, `GET /api/projects`, `GET /api/projects/P001/progress?asOfDate=2026-12-15`, historical & future `asOfDate` recalculation with transparent `actualProgressNote`, cross-project isolation (`P001` requesting `T103` -> `404`), `PATCH /api/projects/:projectId/tasks/T006/progress` recalculating parent `T005`, validation rejections (`400` on parent edit, invalid percentage, invalid date; `404` on unknown project), and `GET /api/projects/:projectId/calendar`. |

---

## 2. Live MongoDB Atlas Integration & Persistence Verification (`DATA_SOURCE=mongodb`)

Verified against the dedicated `duration_progress_db` database (with no credentials logged or stored in docs):
- **Startup & Strict Failure Guard:** Verified that when SRV DNS lookup initially failed (`ECONNREFUSED`), the backend exited with code `1` and refused to fall back to mock data. Adding an in-process loopback-DNS guard in `server.ts` allowed `mongodb+srv://` resolution on Windows hosts where `dns.getServers()` returns `['127.0.0.1']`.
- **Health Endpoint (`GET /api/health`):** Returned `200 OK` with `"dataSource": "mongodb"`, `"databaseName": "duration_progress_db"`, and `"dbConnected": true`.
- **Non-Destructive Seeding:** Initial startup seeded `2` projects, `2` calendars, and `21` tasks into `duration_progress_db`; subsequent restart detected existing counts (`projects=2, calendars=2, tasks=21`) and skipped seeding without overwriting.
- **Dynamic Calculation & Persistence Across Restart:**
  - Initial `GET /api/projects/P001/progress?asOfDate=2026-12-15`: `plannedProgress: 43.33`, `actualProgress: 38.13`, `variance: -5.21`, `scheduleIndicator: "BEHIND_SCHEDULE"`.
  - `PATCH /api/projects/P001/tasks/T006/progress` (`activePercentage: 75`): updated `T006` to `75%` (`AHEAD_OF_SCHEDULE`) and recalculated overall project `actualProgress` to `42.5` (`variance: -0.83`).
  - Killed and restarted the backend Node process: `GET` after restart still returned `T006` at `75%` and overall project `actualProgress: 42.5`, confirming real Atlas persistence. Restored `T006` to `40%` (`actualProgress: 38.13`).

---

## 3. Frontend Build & Unit Tests (`ng build` & `ng test`)

Executed in `frontend/`:
- **`npm run build` (`ng build`):** Exit code `0` — Production bundle built cleanly (`Initial total: 654.35 kB`, lazy chunks for `dashboard`, `planner`, `analytics`, and `calendar` components).
- **`npx ng test --watch=false`:** Exit code `0` — **1 test file passed, 2 tests passed** (`src/app/app.spec.ts`).

---

## 4. Performance Benchmarks (`npm run benchmark`)

Executed in `backend/` via `tsx tests/benchmark.ts` (pure calculation isolated from DB/HTTP/UI):

| Task Count | Leaf Count | Hierarchy Build | Progress Calc + Serialization | Total Processing | Heap Delta |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 85 | 0.387 ms | 8.442 ms | 8.829 ms | -547 KB |
| 1,000 | 900 | 0.592 ms | 15.885 ms | 16.477 ms | 442 KB |
| 10,000 | 9,000 | 12.613 ms | 131.437 ms | 144.050 ms | 6,326 KB |

---

## 5. Remaining Environment-Gated Check

- **Browser Automation (Chrome DevTools):** Could not attach to Chrome (`DevToolsActivePort` missing because `chrome://inspect/#remote-debugging` is not enabled). Live UI is running at `http://localhost:4200` against the Atlas-backed API at `http://localhost:4000`.
