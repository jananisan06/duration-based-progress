# Performance Optimization & Complexity Analysis

## 1. Optimization Techniques

- **Zero N+1 Queries:** Single bulk `find({ projectId, isDeleted: false }).lean()` per progress request and single `aggregate` for project date bounds.
- **Single-Document Atomic Weightages:** `Project.milestoneWeights` avoids multi-document transactions on standalone MongoDB while preserving `O(1)` task-weight lookup.
- **Algorithmic Efficiency:**
  - `Map`-based hierarchy construction & cycle check: $O(N)$ time, $O(N)$ space.
  - Top-down milestone weightage distribution (BFS queue): $O(N)$ time, $O(N)$ space.
  - `Set`-based weekday & holiday lookup: $O(H)$ build, $O(1)$ per check.
  - `WorkingDayPrefixIndex`: $O(D)$ preprocessing across project day span, $O(1)$ per leaf range query.
  - Iterative post-order DFS rollup & serialization: $O(N)$ time, $O(N)$ space.
  - **Total Backend Calculation Complexity:** $O(N + H + D)$ (excluding database I/O).

---

## 2. Measured Synthetic Benchmarks (`backend/tests/benchmark.ts`)

Measured on Windows x64 / Node.js `v22.22.0` (isolated from DB/HTTP/UI):

| Task Count | Leaf Count | Hierarchy Build (ms) | Duration Total (ms) | Milestone Total (ms) |
| ---: | ---: | ---: | ---: | ---: |
| **100** | 85 | 0.289 ms | 7.826 ms | 3.985 ms |
| **1,000** | 900 | 1.076 ms | 14.959 ms | 17.519 ms |
| **10,000** | 9,000 | 3.749 ms | 167.650 ms | 244.053 ms |
