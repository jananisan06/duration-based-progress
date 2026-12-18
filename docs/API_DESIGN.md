# REST API Design (`duration-based-progress`)

Base URL (local development): `http://localhost:4000/api`

All endpoints return a consistent JSON envelope (`"success": true` on success or `"success": false` with `error: { code, message, details? }` on error).

---

## 1. Endpoints Inventory

| Method | Path | Purpose | Status Codes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Service, active `dataSource`, `databaseName`, and connection check | `200`, `503` |
| `GET` | `/api/projects` | List all projects with date bounds and milestone config metadata | `200`, `503` |
| `POST` | `/api/projects` | Dynamically create a new project and its working calendar | `201`, `400`, `409`, `503` |
| `GET` | `/api/projects/:projectId/tasks` | Bulk fetch active tasks for a project | `200`, `404`, `503` |
| `POST` | `/api/projects/:projectId/tasks` | Create a Phase, Task Group, or Leaf Task with hierarchy validation | `201`, `400`, `404`, `409`, `503` |
| `GET` | `/api/projects/:projectId/progress` | Calculate project progress (`?method=duration\|milestone&asOfDate=...&includeHierarchy=...`) | `200`, `400`, `404`, `409`, `503` |
| `GET` | `/api/projects/:projectId/tasks/:taskId/progress` | Calculate subtree progress (`?method=duration\|milestone&asOfDate=...`) | `200`, `400`, `404`, `409`, `503` |
| `PATCH` | `/api/projects/:projectId/tasks/:taskId/progress` | Update leaf task status/`activePercentage` and recalculate | `200`, `400`, `404`, `409`, `503` |
| `GET` | `/api/projects/:projectId/milestone-settings` | Retrieve validation mode, version, and effective weightage tree | `200`, `404`, `409`, `503` |
| `PATCH` | `/api/projects/:projectId/milestone-settings` | Atomically update validation mode, default method, and weights (optimistic locking) | `200`, `400`, `404`, `409`, `503` |
| `GET` | `/api/projects/:projectId/calendar` | Retrieve working days, holidays, and timezone | `200`, `400`, `404`, `503` |
| `PUT` | `/api/projects/:projectId/calendar` | Update working days, holidays, and timezone | `200`, `400`, `404`, `503` |

---

## 2. New & Extended Payloads

### `POST /api/projects`
```json
{
  "projectName": "SAP S/4HANA Rollout Wave 2",
  "projectId": "P003",
  "description": "Finance and Supply Chain rollout",
  "timezone": "Asia/Kolkata",
  "startDate": "2026-12-01",
  "endDate": "2027-01-31",
  "workingDaysOfWeek": [1, 2, 3, 4, 5],
  "holidays": ["2026-12-25"],
  "defaultCalculationMethod": "milestone",
  "milestoneValidationMode": "STRICT"
}
```
If `projectId` is omitted, the backend auto-generates the next `P###` identifier safely with collision retry.

### `POST /api/projects/:projectId/tasks`
```json
{
  "taskName": "Cutover Verification",
  "taskType": "LEAF_TASK",
  "parentId": "T012",
  "startDate": "2027-01-10",
  "endDate": "2027-01-14",
  "status": "NOT_STARTED",
  "activePercentage": 0,
  "manualMilestonePercentage": null
}
```
- `PHASE` requires `parentId: null`.
- `TASK_GROUP` requires a `PHASE` parent in the same project.
- `LEAF_TASK` requires a `TASK_GROUP` parent in the same project and valid `startDate <= endDate`.

### `GET /api/projects/:projectId/progress?method=milestone&asOfDate=2026-12-15`
Preserves backward compatibility when `method` is omitted (defaults to the project's `defaultCalculationMethod`, which is `duration` for existing projects). In `milestone` mode, every node returns:
- `manualMilestoneWeightage` (`number | null`)
- `effectiveMilestoneWeightage` (`number`)
- `allocationSource` (`"MANUAL" | "AUTOMATIC" | "NORMALIZED"`)
- `plannedCompletion` / `actualCompletion` (individual 0–100% completion; `null` for 0-weightage parents)
- `plannedContribution` / `actualContribution` (weighted share of the 100% project)
- `contributionVariance` / `completionVariance`
- Top-level `isFinalizedReport`, `milestoneValidationMode`, `milestoneConfigStatus`, `milestoneConfigVersion`, and `validationWarnings[]`.

### `PATCH /api/projects/:projectId/milestone-settings`
```json
{
  "defaultCalculationMethod": "milestone",
  "milestoneValidationMode": "STRICT",
  "expectedVersion": 1,
  "weights": {
    "T001": 40,
    "T002": 25,
    "T003": 15,
    "T004": 10,
    "T008": 60
  }
}
```
Uses single-document optimistic concurrency (`expectedVersion`). Stale updates return `409 Conflict`.
