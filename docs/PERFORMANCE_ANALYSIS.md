# Performance Optimization & Complexity Analysis

## 1. Optimization Techniques Implemented

1. **Bulk Database Fetching (Zero N+1 Queries):** All active tasks for a project are retrieved in a single query (`{ projectId, isDeleted: false }`) rather than issuing per-node recursive queries.
2. **Mongoose `.lean()` & Field Projections:** Read queries exclude `_id` and Mongoose hydration overhead, returning plain JavaScript objects.
3. **Recommended MongoDB Indexes (`Task.model.ts`):**
   - `{ projectId: 1, taskId: 1 }` (Unique) — O(log N) lookup and duplicate prevention.
   - `{ projectId: 1, parentId: 1 }` — Fast subtree/parent queries.
   - `{ projectId: 1, isDeleted: 1 }` — Covers the bulk active-task fetch per project.
4. **`Map`-Based Hierarchy Construction:** Builds parent-child adjacency lists and validates integrity in linear time.
5. **`Set`-Based Holiday & Working-Weekday Lookup:** Converts `workingDaysOfWeek` and `holidays` into `Set` structures for `O(1)` membership checks.
6. **Working-Day Prefix-Sum Index (`WorkingDayPrefixIndex`):** Precomputes cumulative working days once across the project's date span `[minStart, maxEnd]`, turning overlapping leaf working-day calculations from `O(task_span)` per leaf into `O(1)` per leaf.
7. **Iterative Post-Order DFS & Serialization:** Avoids call-stack overflow on deep hierarchies and computes every node once without redundant re-traversal.
8. **Deferred Rounding:** Intermediate aggregations retain full IEEE-754 floating-point precision; percentages are rounded to 2 decimal places only when constructing the final response DTO.

---

## 2. Time & Space Complexity Analysis

Let:
- $N$ = number of active tasks in the project ($L \le N$ leaves)
- $H$ = number of configured project holidays
- $D$ = calendar span in days between the earliest leaf `startDate` and latest `max(endDate, asOfDate)`

| Step | Time Complexity | Space Complexity | Notes |
| --- | --- | --- | --- |
| **Hierarchy Construction & Cycle Detection** | $O(N)$ | $O(N)$ | `Map` insertion, parent linking, and 3-state iterative DFS. |
| **Holiday & Weekday Lookup Setup** | $O(H)$ | $O(H)$ | Building `Set<number>` of holiday UTC day indices; each lookup is $O(1)$. |
| **Working-Day Prefix-Sum Build** | $O(D)$ | $O(D)$ | Single pass over `[minDay, maxDay]` stored in an `Int32Array`. |
| **Leaf & DFS Aggregation** | $O(N)$ | $O(N)$ | Each leaf queries prefix sums in $O(1)$; each parent averages immediate children once. |
| **Response Construction** | $O(N)$ | $O(N)$ | Iterative DTO assembly and 2-decimal rounding. |
| **Total Backend Calculation** | **$O(N + H + D)$** | **$O(N + H + D)$** | Not claimed as pure $O(N)$ because calendar span $D$ and holidays $H$ are independent of $N$ (though $D$ is bounded for fixed-horizon projects). |

---

## 3. Measured Synthetic Benchmark Results (`backend/tests/benchmark.ts`)

Measured on Windows x64 / Node.js `v22.22.0` (`npm run benchmark`), isolated from database I/O, HTTP transport, and browser rendering:

| Synthetic Tasks | Leaf Tasks | Hierarchy Build (ms) | Calculation + Serialization (ms) | Total Processing (ms) | Heap Delta (KB) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| **100** | 85 | 0.387 ms | 8.442 ms | 8.829 ms | -547 KB* |
| **1,000** | 900 | 0.592 ms | 15.885 ms | 16.477 ms | 442 KB |
| **10,000** | 9,000 | 12.613 ms | 131.437 ms | 144.050 ms | 6,326 KB |

*\*Negative heap delta on the smallest run reflects V8 garbage collection occurring during warmup between measurements.*

---

## 4. Future Optimization Opportunities

- **Snapshot Caching:** Cache computed `ProjectProgressResponse` objects keyed by `(projectId, asOfDate, latestTaskUpdatedAt, calendarUpdatedAt)` so repeated dashboard polls avoid recomputation.
- **Incremental Ancestor Recomputation:** When a single leaf is updated via `PATCH`, only the leaf and its ancestor chain up to the root Phase need recomputation ($O(\text{depth})$ instead of $O(N)$), provided a cached project tree state is maintained.
