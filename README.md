# duration-based-progress

Enterprise **Duration-Based Project Progress Calculation** full-stack application for monitoring SAP S/4HANA implementation progress across hierarchical workstreams (**Phase → Task Group → Leaf Task → Project**).

> **Security & Proof-of-Concept Notice:** This application is a technical Proof of Concept and does not include user authentication or role-based access control. It is **not production-ready** until wrapped with authentication/authorization middleware (e.g., JWT/OIDC) and project-level RBAC.

---

## Key Features

- **Duration-Based Planned Progress:** Calculates inclusive working-day progress while excluding configurable project weekends and holidays in the project's timezone.
- **Actual Progress & Proposed Fallback Rules:** Uses explicit `activePercentage` (`0..100`, including valid `0%`) as primary source, and falls back to documented business-rule percentages (`NOT_STARTED: 0%`, `OPEN: 0%`, `IN_PROGRESS: 50%`, `COMPLETED: 100%`, `CLOSED: 100%`) when `activePercentage` is `null`.
- **Bottom-Up Post-Order DFS Aggregation:** Computes parent progress via equal-child arithmetic mean (`Leaf Task → Task Group → Phase → Overall Project`), keeping parent nodes read-only.
- **Schedule Variance & Indicators:** Computes `Actual - Planned` variance and classifies tasks (`AHEAD_OF_SCHEDULE`, `ON_TRACK` within `±0.01`, `BEHIND_SCHEDULE`, `NOT_APPLICABLE`).
- **Dual Repository Abstraction:** Switch seamlessly between `DATA_SOURCE=mock` (zero-setup seeded store) and `DATA_SOURCE=mongodb` (Mongoose + `duration_progress_db`).
- **Enterprise Angular 21 UI:** Collapsible navy sidebar, top project & calculation-date toolbar, **Project Overview** dashboard, **Hierarchical Project Planner** with search/filter/hierarchy-safe sort & leaf progress editing, **Progress Analytics**, and **Project Calendar**.

---

## Project Structure

```text
duration-based-progress/
├── backend/                  # Node.js + Express + TypeScript + Mongoose REST API
│   ├── src/
│   │   ├── config/           # Environment & business rule constants
│   │   ├── controllers/      # Lightweight HTTP adapters
│   │   ├── data/             # Seeded SAP S/4HANA (P001) & Payroll (P002) data
│   │   ├── middleware/       # Zod validation & centralized error handling
│   │   ├── models/           # Mongoose schemas & recommended indexes
│   │   ├── repositories/     # IProgressRepository, Mock & Mongo implementations
│   │   ├── routes/           # Express /api route definitions
│   │   ├── services/         # ProgressService orchestration
│   │   ├── types/            # TypeScript domain contracts & AppError hierarchy
│   │   ├── utils/            # Date, working-day prefix-sum, hierarchy, DFS engine
│   │   ├── app.ts            # Express app factory (testable without port bind)
│   │   └── server.ts         # Server bootstrap & DB connection lifecycle
│   └── tests/                # Vitest unit/API integration tests & 100/1k/10k benchmarks
├── frontend/                 # Angular 21 + Angular Material + Chart.js SPA
│   └── src/app/
│       ├── core/             # Models, API service, signal store, HTTP error interceptor
│       ├── shared/           # KPI card, progress bar, schedule/status badges, chart canvas
│       ├── layout/           # Collapsible sidebar + top bar shell
│       └── features/         # Overview dashboard, Planner, Analytics, Calendar
├── postman/                  # Importable Postman collection (valid & invalid scenarios)
├── docs/                     # Architecture, API, Business Problems, Performance & Test docs
└── README.md
```

---

## Installation & Local Startup

### Prerequisites
- Node.js `v20+` (verified on `v22.22.0`) and npm `10+`
- Optional for MongoDB persistence mode: MongoDB running locally or via `MONGODB_URI`

### 1. Start the Backend (`http://localhost:4000`)
```bash
cd backend
npm install
cp .env.example .env   # Windows PowerShell: Copy-Item .env.example .env
npm run build
npm run start          # Runs in DATA_SOURCE=mock by default; use npm run dev for watch mode
```
To use MongoDB (`duration_progress_db`), set `DATA_SOURCE=mongodb` and `MONGODB_URI` in `backend/.env`.

### 2. Start the Frontend (`http://localhost:4200`)
```bash
cd frontend
npm install
npm start
```
Open `http://localhost:4200` in your browser.

---

## Running Tests & Benchmarks

```bash
# Backend unit & REST API integration tests
cd backend
npm test

# Pure backend synthetic benchmarks (100, 1,000, 10,000 tasks)
npm run benchmark

# Frontend production build & unit tests
cd ../frontend
npm run build
npx ng test --watch=false
```

---

## Beginner Developer Guide (File-by-File Overview)

- **`backend/src/utils/dateUtils.ts`**: Safely validates `YYYY-MM-DD` dates (rejecting impossible dates like `2026-02-30`) and converts dates to DST-free UTC day numbers.
- **`backend/src/utils/workingDays.ts`**: Excludes weekends and holidays using `Set` lookups, and builds `WorkingDayPrefixIndex` so each leaf counts working days in `O(1)`.
- **`backend/src/utils/hierarchy.ts`**: Turns flat task arrays into a parent-child tree in `O(N)` while catching duplicate IDs, missing/deleted parents, and circular references.
- **`backend/src/utils/progressCalculator.ts`**: Runs an iterative post-order DFS traversal over the tree so every parent averages its immediate children after leaves are computed.
- **`backend/src/services/progressService.ts` & `controllers/progressController.ts`**: Fetches project data in bulk via `IProgressRepository`, validates inputs, and returns consistent JSON responses.
- **`frontend/src/app/core/services/workspace-state.service.ts`**: Signal-based store that keeps the selected project, `asOfDate`, progress tree, and calendar synchronized across all 4 pages without duplicating backend calculation formulas.

---

## Senior Technical Walkthrough

1. **Single Source of Truth:** All math lives on the backend (`progressCalculator.ts`); Angular renders backend DTOs via `OnPush` components and Signals.
2. **Complexity & N+1 Prevention:** `MongoProgressRepository` performs 1 bulk lean query per project (`{ projectId, isDeleted: false }`) using compound indexes (`{ projectId, taskId }`, `{ projectId, parentId }`, `{ projectId, isDeleted }`). Combined with the calendar prefix-sum array, total calculation time is $O(N + H + D)$.
3. **Extensibility:** The tree builder and iterative DFS engine do not hardcode a 3-level limit; deeper nesting (e.g., sub-task-groups) works without modifying the aggregation engine.

---

## Documentation Index

- [API Design](docs/API_DESIGN.md)
- [Backend Flow, Calculations & Edge Cases](docs/BACKEND_FLOW.md)
- [Business Problems Solved](docs/BUSINESS_PROBLEMS.md)
- [Performance & Complexity Analysis](docs/PERFORMANCE_ANALYSIS.md)
- [Test Results & E2E Verification](docs/TEST_RESULTS.md)
- [Postman Collection](postman/progress-api.postman_collection.json)
