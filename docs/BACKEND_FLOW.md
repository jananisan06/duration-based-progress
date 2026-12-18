# Backend Architecture, Dual Calculation Engines & Edge Cases

## 1. End-to-End Architecture

```mermaid
flowchart LR
    UI["Angular 21 SPA\n(Overview, Planner, Analytics, Calendar)"] -->|"HTTP/JSON"| API["Express REST Routes\n+ Zod Validation"]
    API --> CTRL["ProgressController"]
    CTRL --> SVC["ProgressService"]
    SVC --> REPO["IProgressRepository\n(MongoProgressRepository / Mock)"]
    REPO --> DB[("MongoDB\nduration_progress_db")]
    SVC --> HIER["Map Hierarchy Builder\n+ Cycle Check (O(N))"]
    HIER -->|"method=duration"| DUR["Duration Engine\nEqual-Child Arithmetic Mean"]
    HIER -->|"method=milestone"| MIL["Milestone Engine\n1. Top-Down Weightage Distribution\n2. Prefix-Sum Working Days\n3. Bottom-Up Sum Contribution Rollup"]
```

---

## 2. Duration-Based vs. Milestone-Based Calculation

### Duration-Based (Preserved Unchanged)
- Leaf planned progress = $(\text{Elapsed Working Days} / \text{Total Planned Working Days}) \times 100$.
- Leaf actual progress = explicit `activePercentage` (including `0`) or status fallback (`NOT_STARTED: 0`, `OPEN: 0`, `IN_PROGRESS: 50`, `COMPLETED: 100`, `CLOSED: 100`).
- Parent rollup = **equal-child arithmetic mean** of immediate children's progress.

### Milestone-Based (`milestoneEngine.ts`)
1. **Top-Down Weightage Distribution (`distributeMilestoneWeights`):**
   - Root project total budget = `100%`.
   - For each parent with effective weightage $W$:
     - Numeric `manualMilestonePercentage` (including explicit `0`) is treated as manually assigned.
     - `null` / absent is treated as unassigned (receives an equal share of remaining weightage: $(W - \sum \text{manual}) / \text{unassignedCount}$).
2. **Three Validation Modes:**
   - **Strict Mode (`STRICT`):** Rejects negative/non-finite inputs, manual sums exceeding $W$, or manual sums $\neq W$ when no unassigned children remain (`400 Bad Request`). Default for finalized configurations.
   - **Normalization Mode (`NORMALIZATION`):**
     - If unassigned children exist and $\sum \text{manual} \le W$, distributes remainder automatically to unassigned children.
     - If $\sum \text{manual} > W$ or all children are manual with $\sum \text{manual} \neq W$, scales each assigned value by $(\text{manual} / \sum \text{manual}) \times W$ (unassigned siblings receive `0%`) while preserving original manual inputs.
     - Rejects allocations where all children are manually assigned `0%` under a positive parent ($W > 0$), and safely handles $W = 0$ parents without division by zero.
   - **Flexible Mode (`FLEXIBLE`):** Preserves manual values as a `DRAFT` configuration without normalization or negative automatic weights, sets `isFinalizedReport: false`, and surfaces explicit warnings.
3. **Leaf Contributions & Parent Sum Rollup:**
   - $\text{Planned Contribution} = (\text{Planned Completion} / 100) \times \text{Effective Weightage}$.
   - $\text{Actual Contribution} = (\text{Actual Completion} / 100) \times \text{Effective Weightage}$.
   - Parent Contribution = $\sum \text{Immediate Children's Contributions}$ (no double counting).
   - Parent Individual Completion = $(\text{Parent Contribution} / \text{Parent Effective Weightage}) \times 100$ (returns `null` when parent weightage is `0` to prevent division by zero).
   - $\text{Contribution Variance} = \text{Actual Contribution} - \text{Planned Contribution}$.

---

## 3. Child Dates & Schedule Policy

- Overlapping task schedules and non-sequential SAP phases are allowed.
- `endDate < startDate` or invalid calendar dates (`2026-02-30`) are strictly rejected (`400`).
- Child leaf tasks whose valid schedules extend outside the project's nominal `startDate..endDate` are **allowed** and flagged with non-blocking `CHILD_OUTSIDE_PROJECT_DATES` warnings.

---

## 4. Atomic Standalone MongoDB Persistence

- `duration-progress-mongodb` runs as a single-node `mongo:8.0` container (no replica set).
- `Project.milestoneWeights` (`Record<string, number | null>`) + `Project.milestoneConfigVersion` (`number`) are updated in a **single atomic `findOneAndUpdate`** operation with optimistic locking (`409 Conflict` on stale concurrent edits), followed by task mirroring. Existing `projects` and `tasks` documents without milestone fields remain 100% compatible.
