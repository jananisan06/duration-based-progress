# REST API Design (`duration-based-progress`)

Base URL (local development): `http://localhost:4000/api`

All endpoints return a consistent JSON envelope with `"success": true` on success or `"success": false` with a structured `"error"` object (`code`, `message`, optional `details`) on failure.

---

## 1. Endpoints Overview

| Method | Path | Purpose | Status Codes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Service & repository health check | `200`, `503` |
| `GET` | `/api/projects` | List all available projects with date bounds | `200`, `503` |
| `GET` | `/api/projects/:projectId/progress` | Compute overall & hierarchical project progress | `200`, `400`, `404`, `409`, `503` |
| `GET` | `/api/projects/:projectId/tasks/:taskId/progress` | Compute progress for a single task or subtree | `200`, `400`, `404`, `409`, `503` |
| `PATCH` | `/api/projects/:projectId/tasks/:taskId/progress` | Update leaf task status/percentage & recalculate | `200`, `400`, `404`, `409`, `503` |
| `GET` | `/api/projects/:projectId/calendar` | Fetch project working days, holidays & timezone | `200`, `400`, `404`, `503` |

---

## 2. Endpoint Contracts

### `GET /api/health`
Returns runtime repository mode (`mock` or `mongodb`) and database connectivity status.

**Response (`200 OK`):**
```json
{
  "success": true,
  "status": "ok",
  "dataSource": "mock",
  "dbConnected": true,
  "timestamp": "2026-12-15T13:00:00.000Z"
}
```

### `GET /api/projects`
Fetches all projects along with their computed date bounds in bulk (no N+1 queries).

**Response (`200 OK`):**
```json
{
  "success": true,
  "projects": [
    {
      "projectId": "P001",
      "projectName": "SAP S/4HANA Implementation",
      "description": "Enterprise SAP S/4HANA greenfield rollout...",
      "timezone": "Asia/Kolkata",
      "startDate": "2026-12-01",
      "endDate": "2027-01-15",
      "updatedAt": "2026-12-15T09:00:00.000Z"
    }
  ]
}
```

### `GET /api/projects/:projectId/progress`
Computes planned progress, actual progress, variance, schedule indicators, summary KPIs, phase breakdown, and status distribution.

**Query Parameters:**
- `asOfDate` (optional): Strict `YYYY-MM-DD` calendar date. Defaults to the current local date in the project's configured IANA `timezone`.
- `includeHierarchy` (optional): `"true"` (default) or `"false"`. When `"false"`, returns summary metrics with `tasks: []` for lightweight polling.

**Response (`200 OK`):**
Contains `projectId`, `projectName`, `description`, `timezone`, `projectDateRange`, `asOfDate`, `plannedProgress`, `actualProgress`, `variance`, `scheduleIndicator`, `totalTaskCount`, `leafTaskCount`, `completedLeafTaskCount`, `behindScheduleLeafTaskCount`, `calculationMethod`, `actualProgressNote`, `actualProgressDataTimestamp`, `phaseSummary`, `statusDistribution`, and `tasks` (nested `TaskProgressNode[]` with `workingDays` on leaves).

### `GET /api/projects/:projectId/tasks/:taskId/progress`
Computes and returns the `TaskProgressNode` subtree rooted at `taskId`. Enforces cross-project isolation: requesting a `taskId` that belongs to another `projectId` returns `404 Not Found`.

### `PATCH /api/projects/:projectId/tasks/:taskId/progress`
Updates a `LEAF_TASK` item's `status` and/or `activePercentage` (`0..100` finite number, or `null` to revert to status-based fallback), persists the update, and returns both `updatedTask` and refreshed `projectProgress`.

**Request Body:**
```json
{
  "status": "IN_PROGRESS",
  "activePercentage": 65,
  "asOfDate": "2026-12-15"
}
```
At least one of `status` or `activePercentage` must be provided. Manual updates on `PHASE` or `TASK_GROUP` nodes are rejected with `400 Bad Request`.

### `GET /api/projects/:projectId/calendar`
Returns `workingDaysOfWeek` (`0..6`, Sunday=0), `holidays` (`YYYY-MM-DD[]`), `timezone`, and `updatedAt`.

---

## 3. Error Envelope & Security Notes

**Error Response (`400` / `404` / `409` / `500` / `503`):**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Cannot manually update progress on PHASE \"T001\". Parent task progress is aggregated from its children."
  }
}
```

### Security & Production Readiness Disclaimer
This Proof of Concept intentionally omits user authentication and role-based access control (RBAC). **It is not production-ready without authentication and authorization.** In production:
1. Add JWT / OAuth2 / OIDC verification middleware before `/api` routes.
2. Enforce project-level RBAC (e.g., Project Manager vs. Viewer roles) inside `ProgressService` so users can only view or update projects they are authorized for.
3. Restrict `CORS_ORIGIN` to explicit production origins and place the Express server behind HTTPS/TLS termination and rate limiting.
