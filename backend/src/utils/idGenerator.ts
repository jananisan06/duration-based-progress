const PROJECT_ID_REGEX = /^P(\d+)$/i;
const TASK_ID_REGEX = /^T(\d+)$/i;

/**
 * Generates the next sequential project identifier (e.g., P001 -> P003).
 */
export function generateNextProjectId(existingIds: ReadonlyArray<string>): string {
  let maxNum = 0;
  for (const id of existingIds) {
    const match = PROJECT_ID_REGEX.exec(id.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `P${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Generates the next sequential task identifier within a project (e.g., T014 -> T015).
 */
export function generateNextTaskId(existingIds: ReadonlyArray<string>): string {
  let maxNum = 0;
  for (const id of existingIds) {
    const match = TASK_ID_REGEX.exec(id.trim());
    if (match) {
      const parsed = Number(match[1]);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `T${String(maxNum + 1).padStart(3, '0')}`;
}
