import { TaskRecord } from '../types/domain';
import { HierarchyIntegrityError } from '../types/errors';

export interface HierarchyNode {
  task: TaskRecord;
  children: HierarchyNode[];
}

export interface HierarchyBuildResult {
  roots: HierarchyNode[];
  nodeMap: Map<string, HierarchyNode>;
  postOrderNodes: HierarchyNode[];
}

/**
 * Constructs a tree hierarchy in O(N) time using a Map-based lookup,
 * enforcing strict integrity checks (duplicates, cross-project mismatch,
 * missing/deleted parents, leaf-as-parent, and cycles).
 */
export function buildTaskHierarchy(
  projectId: string,
  tasks: ReadonlyArray<TaskRecord>
): HierarchyBuildResult {
  const activeTasks = tasks.filter((t) => !t.isDeleted);
  const nodeMap = new Map<string, HierarchyNode>();

  for (const task of activeTasks) {
    if (task.projectId !== projectId) {
      throw new HierarchyIntegrityError(
        `Cross-project task detected: task "${task.taskId}" belongs to project "${task.projectId}", expected "${projectId}".`
      );
    }

    if (nodeMap.has(task.taskId)) {
      throw new HierarchyIntegrityError(
        `Duplicate task identifier "${task.taskId}" found in project "${projectId}".`
      );
    }

    nodeMap.set(task.taskId, {
      task,
      children: []
    });
  }

  const roots: HierarchyNode[] = [];

  for (const task of activeTasks) {
    const node = nodeMap.get(task.taskId)!;

    if (task.parentId === null || task.parentId === undefined) {
      roots.push(node);
      continue;
    }

    if (task.parentId === task.taskId) {
      throw new HierarchyIntegrityError(
        `Circular hierarchy detected: task "${task.taskId}" references itself as parent.`
      );
    }

    const parentNode = nodeMap.get(task.parentId);
    if (!parentNode) {
      throw new HierarchyIntegrityError(
        `Invalid hierarchy for task "${task.taskId}": parent task "${task.parentId}" is missing or has been soft-deleted.`
      );
    }

    if (parentNode.task.taskType === 'LEAF_TASK') {
      throw new HierarchyIntegrityError(
        `Invalid hierarchy: leaf task "${parentNode.task.taskId}" cannot have child task "${task.taskId}".`
      );
    }

    parentNode.children.push(node);
  }

  // Iterative cycle detection and post-order traversal generation (supports arbitrary depth)
  const visitState = new Map<string, 1 | 2>(); // 1 = visiting, 2 = visited
  const postOrderNodes: HierarchyNode[] = [];

  for (const node of nodeMap.values()) {
    if (visitState.get(node.task.taskId) === 2) {
      continue;
    }

    const stack: Array<{ node: HierarchyNode; expanded: boolean }> = [{ node, expanded: false }];

    while (stack.length > 0) {
      const current = stack.pop()!;
      const id = current.node.task.taskId;

      if (current.expanded) {
        visitState.set(id, 2);
        postOrderNodes.push(current.node);
        continue;
      }

      const state = visitState.get(id);
      if (state === 2) {
        continue;
      }
      if (state === 1) {
        throw new HierarchyIntegrityError(
          `Circular hierarchy detected involving task "${id}" in project "${projectId}".`
        );
      }

      visitState.set(id, 1);
      stack.push({ node: current.node, expanded: true });

      // Push children in reverse so left-to-right post-order is preserved
      for (let i = current.node.children.length - 1; i >= 0; i--) {
        const child = current.node.children[i];
        const childState = visitState.get(child.task.taskId);
        if (childState === 1) {
          throw new HierarchyIntegrityError(
            `Circular hierarchy detected between "${id}" and "${child.task.taskId}" in project "${projectId}".`
          );
        }
        if (childState !== 2) {
          stack.push({ node: child, expanded: false });
        }
      }
    }
  }

  return {
    roots,
    nodeMap,
    postOrderNodes
  };
}
