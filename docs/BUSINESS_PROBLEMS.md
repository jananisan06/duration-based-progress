# Business Problems Solved (`duration-based-progress`)

| # | Enterprise Problem | Solution Implemented |
| --- | --- | --- |
| 1 | **Manual project progress calculation** | Centralized backend calculation engine derives planned, actual, and variance automatically from task dates, project calendars, and leaf status/percentage inputs. |
| 2 | **Difficulty monitoring large hierarchical projects** | Expandable/collapsible 3-level tree table (`Phase -> Task Group -> Leaf Task`) with search, phase/status/schedule filters that preserve ancestor context, and iterative tree traversal tested up to 10,000 tasks. |
| 3 | **Incorrect planned progress due to weekends & holidays** | Configurable project calendar (`workingDaysOfWeek`, `holidays`, `timezone`) excludes non-working weekdays and project holidays cleanly without double-counting weekend holidays. |
| 4 | **Lack of visibility into planned vs. actual progress** | Project Overview dashboard and Progress Analytics charts present side-by-side Planned (Blue) vs. Actual (Teal) metrics across project and phase levels. |
| 5 | **Difficulty identifying delayed & ahead-of-schedule tasks** | Automated variance (`Actual - Planned`) and accessible color+icon schedule badges (`BEHIND_SCHEDULE`, `ON_TRACK`, `AHEAD_OF_SCHEDULE`) plus a dedicated Behind-Schedule Leaf Tasks panel sorted by severity. |
| 6 | **Inconsistent progress aggregation across hierarchy levels** | Single backend source of truth using iterative post-order DFS equal-child arithmetic mean; parent tasks are read-only to prevent manual overrides from contradicting child values. |
| 7 | **Redundant database queries (N+1)** | Bulk fetch by `projectId` (`getActiveTasksByProjectId`) plus single-aggregation project date bounds (`getAllTaskDateBoundsByProject`). |
| 8 | **Performance degradation on large projects** | `Map`-based hierarchy lookup, `Set`-based holiday lookup, `O(D)` working-day prefix-sum index enabling `O(1)` leaf range queries, Mongoose `.lean()` projections, and Angular `OnPush` + Signals. |
| 9 | **Difficulty updating overall progress when tasks change** | `PATCH /api/projects/:projectId/tasks/:taskId/progress` atomically persists leaf updates and immediately returns recalculated ancestor, phase, and project progress to refresh all dashboard cards and charts. |
