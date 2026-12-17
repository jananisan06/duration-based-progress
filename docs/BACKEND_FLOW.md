# Backend Architecture, Calculation Logic & Edge Cases

## 1. End-to-End Architecture

```mermaid
flowchart LR
    UI["Angular 21 SPA\n(Overview, Planner, Analytics, Calendar)"] -->|"HTTP/JSON"| API["Express REST Routes\n+ Zod Validation"]
    API --> CTRL["ProgressController\n(Thin HTTP Adapter)"]
    CTRL --> SVC["ProgressService\n(Business Orchestration)"]
    SVC --> REPO["IProgressRepository"]
    REPO -->|"DATA_SOURCE=mock"| MOCK["MockProgressRepository\n(Seeded In-Memory Store)"]
    REPO -->|"DATA_SOURCE=mongodb"| MONGO["MongoProgressRepository\n(Mongoose Lean Queries)"]
    MONGO --> DB[("MongoDB\nduration_progress_db")]
    SVC --> ENGINE["Pure Calculation Engine\n1. Map Hierarchy & Cycle Check\n2. Calendar Prefix-Sum Index\n3. Leaf Planned & Actual Math\n4. Iterative Post-Order DFS\n5. Final-Stage Rounding"]
```

---

## 2. Calculation Rules

### Planned Progress (Leaf Tasks)
$$\text{Planned Progress (\%)} = \left(\frac{\text{Elapsed Working Days}}{\text{Total Planned Working Days}}\right) \times 100$$

- **Inclusive Date Counting:** Both `startDate` and `endDate` are included if they fall on configured working days and are not holidays.
- **Timezone Consistency:** If `asOfDate` is omitted, `getCurrentDateInTimezone(project.timezone)` uses `Intl.DateTimeFormat` parts to resolve the project's local `YYYY-MM-DD` date.
- **Boundaries:**
  - `asOfDate < startDate` → `0%` (`elapsedWorkingDays = 0`).
  - `asOfDate >= endDate` (for valid nonzero working duration) → `100%` (`elapsedWorkingDays = totalPlannedWorkingDays`).
  - `endDate < startDate`, invalid date format, or `totalPlannedWorkingDays === 0` → `plannedProgress = null`, `scheduleIndicator = "NOT_APPLICABLE"`.

### Actual Progress (Leaf Tasks)
- **Primary Source:** `activePercentage` when present and finite in `[0, 100]`. An explicit `0` is preserved (`actualProgressSource = "EXPLICIT"`).
- **Proposed Status-Based Fallback Rules** (applied only when `activePercentage` is `null` or `undefined`):
  - `NOT_STARTED` → `0%`
  - `OPEN` → `0%`
  - `IN_PROGRESS` → `50%`
  - `COMPLETED` → `100%`
  - `CLOSED` → `100%`
- **Historical `asOfDate` Policy:** Historical actual snapshots are not fabricated. When `asOfDate` is in the past, planned progress is recalculated for that date while actual progress shows the latest recorded value, labeled transparently via `actualProgressNote` and `actualProgressDataTimestamp`.

### Parent-Child Bottom-Up Aggregation & Limitations
- Computed via **iterative post-order DFS** (`Leaf Task` → `Task Group` → `Phase` → `Project`), supporting arbitrary future nesting depth without changing core logic.
- **Formula:** Equal-child arithmetic mean of immediate children's unrounded progress values (`Sum of Immediate Children's Progress / Count of Valid Immediate Children`).
- **Documented Limitations vs. Alternatives:**
  - *Equal-Child Averaging (implemented):* Treats all sibling task groups or leaves identically regardless of duration. A 1-day task and a 30-day task carry equal weight under the same parent.
  - *Duration-Weighted Aggregation:* Weights each leaf by `totalPlannedWorkingDays`, reflecting effort/calendar size more accurately, but requires weighting rules for non-leaf intermediates.
  - *Leaf-Weighted Aggregation:* Averages all descendant leaves directly instead of averaging per hierarchy tier, preventing small sibling groups from overweighting individual tasks.

### Variance & Schedule Indicators
- $\text{Variance} = \text{Actual Progress} - \text{Planned Progress}$ (in percentage points).
- `ON_TRACK`: $|\text{Variance}| \le 0.01$ (configured via `ON_TRACK_TOLERANCE`).
- `AHEAD_OF_SCHEDULE`: $\text{Variance} > 0.01$.
- `BEHIND_SCHEDULE`: $\text{Variance} < -0.01$.
- `NOT_APPLICABLE`: Either planned or actual progress is unavailable.
- *Disclaimer:* This indicator measures duration-based progress deviation, not formal critical-path schedule float/delay.

---

## 3. Validation & Edge-Case Matrix

| Edge Case | Handling Strategy |
| --- | --- |
| Invalid `startDate` / `endDate` or impossible date (`2026-02-30`) | Strict calendar validation (`isValidIsoDate`). Leaf marked `isValidRange: false`, `plannedProgress: null`, `NOT_APPLICABLE`. |
| `endDate < startDate` | Rejected from planned calculation; leaf receives `isValidRange: false` and explicit `validationNote`. |
| Tasks not started (`asOfDate < startDate`) | `elapsedWorkingDays = 0`, `plannedProgress = 0%`. |
| Overdue tasks (`asOfDate > endDate`) | `elapsedWorkingDays` capped at `totalPlannedWorkingDays`; `plannedProgress = 100%`; negative variance if `actual < 100%`. |
| Zero working-day duration | `totalPlannedWorkingDays = 0`, `plannedProgress = null`, `scheduleIndicator = NOT_APPLICABLE`. |
| Single-working-day task | `totalPlannedWorkingDays = 1`; `100%` planned on or after that date. |
| Holiday falling on weekend | Weekend check and holiday `Set` both skip the day once; never double-subtracted. |
| Missing parent / deleted parent with active child | Throws `HierarchyIntegrityError` (`409 Conflict`); never silently ignored. |
| Circular hierarchy (`A -> B -> A` or `A -> A`) | Detected by iterative 3-state DFS; throws `HierarchyIntegrityError` (`409 Conflict`). |
| Duplicate `taskId` in project | Detected during `Map` construction; throws `HierarchyIntegrityError` (`409 Conflict`). |
| Empty project / empty parent group | Empty project returns `null` percentages and `NOT_APPLICABLE`. Empty group returns `NOT_APPLICABLE` and is excluded from parent mean. |
| Invalid percentage (`<0`, `>100`, `NaN`) or unknown status | Rejected with `ValidationError` (`400 Bad Request`); never silently coerced. |
| Explicit `0` actual progress vs missing (`null`) | `0` is treated as `EXPLICIT`; `null` triggers `STATUS_FALLBACK`. |
| Soft-deleted tasks (`isDeleted: true`) | Filtered out at repository/hierarchy boundary. |
| Cross-project access or invalid IDs | All queries scope by `(projectId, taskId)`; cross-project task lookup returns `404 Not Found`. |
| Invalid `asOfDate` query param | Zod middleware returns `400 Bad Request`. |
| Database failure | `MongoProgressRepository` wraps errors in `DatabaseError` (`503 Service Unavailable`). |
