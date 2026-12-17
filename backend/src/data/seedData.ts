import { ProjectCalendarRecord, ProjectRecord, TaskRecord } from '../types/domain';

export interface SeedDataset {
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  calendars: ProjectCalendarRecord[];
}

export function createSeedDataset(): SeedDataset {
  const baseDate = new Date('2026-12-15T09:00:00.000Z');

  const projects: ProjectRecord[] = [
    {
      projectId: 'P001',
      projectName: 'SAP S/4HANA Implementation',
      description:
        'Enterprise SAP S/4HANA greenfield rollout covering Explore and Realize phases across Finance, Procurement, and Testing workstreams.',
      timezone: 'Asia/Kolkata',
      createdAt: new Date('2026-11-25T08:00:00.000Z'),
      updatedAt: baseDate
    },
    {
      projectId: 'P002',
      projectName: 'SAP SuccessFactors Payroll Integration',
      description:
        'Regional HR & Payroll integration program operating on a Sunday–Thursday enterprise calendar.',
      timezone: 'Asia/Dubai',
      createdAt: new Date('2026-12-01T08:00:00.000Z'),
      updatedAt: baseDate
    }
  ];

  const calendars: ProjectCalendarRecord[] = [
    {
      projectId: 'P001',
      workingDaysOfWeek: [1, 2, 3, 4, 5],
      holidays: ['2026-12-25', '2027-01-01'],
      timezone: 'Asia/Kolkata',
      updatedAt: baseDate
    },
    {
      projectId: 'P002',
      workingDaysOfWeek: [0, 1, 2, 3, 4],
      holidays: ['2026-12-02', '2026-12-25'],
      timezone: 'Asia/Dubai',
      updatedAt: baseDate
    }
  ];

  const tasks: TaskRecord[] = [
    // =========================================================================
    // Project P001: SAP S/4HANA Implementation
    // =========================================================================
    {
      taskId: 'T001',
      projectId: 'P001',
      parentId: null,
      taskName: 'Explore Phase',
      taskType: 'PHASE',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T002',
      projectId: 'P001',
      parentId: 'T001',
      taskName: 'Fit-to-Standard Workshops',
      taskType: 'TASK_GROUP',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T003',
      projectId: 'P001',
      parentId: 'T002',
      taskName: 'Finance Workshop',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-01',
      endDate: '2026-12-07',
      status: 'COMPLETED',
      activePercentage: 100,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: new Date('2026-12-07T16:30:00.000Z')
    },
    {
      taskId: 'T004',
      projectId: 'P001',
      parentId: 'T002',
      taskName: 'Procurement Workshop',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-08',
      endDate: '2026-12-12',
      status: 'IN_PROGRESS',
      activePercentage: 80,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: new Date('2026-12-14T11:00:00.000Z')
    },
    {
      taskId: 'T005',
      projectId: 'P001',
      parentId: 'T001',
      taskName: 'Requirement Analysis',
      taskType: 'TASK_GROUP',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T006',
      projectId: 'P001',
      parentId: 'T005',
      taskName: 'Gap Identification',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-13',
      endDate: '2026-12-16',
      status: 'IN_PROGRESS',
      activePercentage: 40,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: new Date('2026-12-15T08:15:00.000Z')
    },
    {
      taskId: 'T007',
      projectId: 'P001',
      parentId: 'T005',
      taskName: 'Requirement Documentation',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-17',
      endDate: '2026-12-20',
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: new Date('2026-12-15T07:45:00.000Z')
    },
    {
      taskId: 'T008',
      projectId: 'P001',
      parentId: null,
      taskName: 'Realize Phase',
      taskType: 'PHASE',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T009',
      projectId: 'P001',
      parentId: 'T008',
      taskName: 'System Configuration',
      taskType: 'TASK_GROUP',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T010',
      projectId: 'P001',
      parentId: 'T009',
      taskName: 'Finance Configuration',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-21',
      endDate: '2026-12-28',
      status: 'IN_PROGRESS',
      activePercentage: 35,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: new Date('2026-12-15T10:20:00.000Z')
    },
    {
      taskId: 'T011',
      projectId: 'P001',
      parentId: 'T009',
      taskName: 'Procurement Configuration',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-29',
      endDate: '2027-01-05',
      status: 'OPEN',
      activePercentage: 0,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T012',
      projectId: 'P001',
      parentId: 'T008',
      taskName: 'Testing',
      taskType: 'TASK_GROUP',
      startDate: null,
      endDate: null,
      status: 'NOT_STARTED',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T013',
      projectId: 'P001',
      parentId: 'T012',
      taskName: 'Unit Testing',
      taskType: 'LEAF_TASK',
      startDate: '2027-01-06',
      endDate: '2027-01-08',
      status: 'NOT_STARTED',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T014',
      projectId: 'P001',
      parentId: 'T012',
      taskName: 'Integration Testing',
      taskType: 'LEAF_TASK',
      startDate: '2027-01-09',
      endDate: '2027-01-15',
      status: 'NOT_STARTED',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },

    // =========================================================================
    // Project P002: SAP SuccessFactors Payroll Integration
    // =========================================================================
    {
      taskId: 'T101',
      projectId: 'P002',
      parentId: null,
      taskName: 'Explore Phase',
      taskType: 'PHASE',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T102',
      projectId: 'P002',
      parentId: 'T101',
      taskName: 'Payroll Discovery',
      taskType: 'TASK_GROUP',
      startDate: null,
      endDate: null,
      status: 'IN_PROGRESS',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T103',
      projectId: 'P002',
      parentId: 'T102',
      taskName: 'Employee Central Mapping',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-06',
      endDate: '2026-12-10',
      status: 'COMPLETED',
      activePercentage: 100,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: new Date('2026-12-10T14:00:00.000Z')
    },
    {
      taskId: 'T104',
      projectId: 'P002',
      parentId: 'T102',
      taskName: 'Wage Type Verification',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-13',
      endDate: '2026-12-17',
      status: 'IN_PROGRESS',
      activePercentage: 75,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: new Date('2026-12-15T09:00:00.000Z')
    },
    {
      taskId: 'T105',
      projectId: 'P002',
      parentId: null,
      taskName: 'Realize Phase',
      taskType: 'PHASE',
      startDate: null,
      endDate: null,
      status: 'NOT_STARTED',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T106',
      projectId: 'P002',
      parentId: 'T105',
      taskName: 'Interface Build',
      taskType: 'TASK_GROUP',
      startDate: null,
      endDate: null,
      status: 'NOT_STARTED',
      activePercentage: null,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    },
    {
      taskId: 'T107',
      projectId: 'P002',
      parentId: 'T106',
      taskName: 'Configure Payroll Replication',
      taskType: 'LEAF_TASK',
      startDate: '2026-12-20',
      endDate: '2026-12-31',
      status: 'NOT_STARTED',
      activePercentage: 0,
      isDeleted: false,
      createdAt: baseDate,
      updatedAt: baseDate
    }
  ];

  return { projects, tasks, calendars };
}
