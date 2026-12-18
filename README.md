# Project Progress Management (`duration-based-progress`)

Enterprise **Duration-Based & Milestone-Based Project Progress Management** full-stack application for monitoring hierarchical SAP S/4HANA and multi-project implementations (**Project → Phase → Task Group → Leaf Task**).

> **Security & Proof-of-Concept Notice:** This application is a technical Proof of Concept and does not include user authentication or role-based access control. It is **not production-ready** until wrapped with authentication/authorization middleware and project-level RBAC.

---

## Key Features

- **Dual Calculation Engines (Shared Hierarchy, Calendar & DB):**
  - **Duration-Based Progress Calculation:** Inclusive working-day progress excluding weekends and project holidays, rolled up bottom-up via equal-child arithmetic mean.
  - **Milestone-Based Progress Calculation:** Business-value-driven 100% project allocation with top-down weightage distribution (manual + automatic remainder), bottom-up sum contribution rollup, and explicit separation of individual completion % vs. weighted project contribution %.
- **Three Milestone Validation Modes:**
  - **Strict Mode (Default):** Rejects negative values, over-allocations, and manual mismatches (`400`).
  - **Normalization Mode:** Proportionally scales manual allocations against the parent budget while preserving original manual inputs; rejects all-zero manual allocations under positive parents (`400`).
  - **Flexible Mode:** Persists draft configurations with `isFinalizedReport: false` and explicit warning banners without silent normalization.
- **Dynamic Project & Task Creation:** Create new projects (with custom workweeks, holidays, timezone, default calculation method, and validation mode) and dynamically create Phases, Task Groups, and Leaf Tasks with hierarchy & date validation.
- **Standalone MongoDB Persistence (`duration_progress_db`):** Single-document atomic milestone configuration (`Project.milestoneWeights` + `milestoneConfigVersion` optimistic locking) compatible with standalone Docker `mongo:8.0`.
- **Enterprise Angular 21 UI:** Global **Calculation Method** selector and **Create Project** modal, **Project Overview**, **Hierarchical Project Planner** (dynamic milestone columns, **Create Phase/Task Group/Leaf Task**, **Configure Weightage** modal), **Progress Analytics**, and **Project Calendar** (view & edit).

---

## Installation & Startup (Docker MongoDB + Backend + Frontend)

### 1. Start MongoDB (`mongo:8.0`)
```bash
docker ps   # Ensure container `duration-progress-mongodb` is running on 127.0.0.1:27017
```

### 2. Start Backend (`http://localhost:4000`)
```bash
cd backend
npm install
# Configure backend/.env with DATA_SOURCE=mongodb, MONGODB_URI, MONGODB_DB_NAME=duration_progress_db
npm run build
npm run start
```

### 3. Start Frontend (`http://localhost:4200`)
```bash
cd frontend
npm install
npm start
```

---

## Running Tests & Benchmarks

```bash
# Backend unit, API, and milestone tests (35 tests; set RUN_ISOLATED_MONGO_TEST=true for isolated duration_progress_test_db persistence test)
cd backend
npm test

# Pure backend synthetic benchmarks (Duration + Milestone for 100, 1,000, 10,000 tasks)
npm run benchmark

# Frontend production build & unit tests
cd ../frontend
npm run build
npx ng test --watch=false
```

---

## Documentation Index

- [API Design](docs/API_DESIGN.md)
- [Backend Flow, Dual Calculation Engines & Edge Cases](docs/BACKEND_FLOW.md)
- [Business Problems Solved](docs/BUSINESS_PROBLEMS.md)
- [Performance & Complexity Analysis](docs/PERFORMANCE_ANALYSIS.md)
- [Test Results & Verification Summary](docs/TEST_RESULTS.md)
- [Postman Collection](postman/progress-api.postman_collection.json)
