import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TaskStatus } from '../../../core/models/progress.models';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="status-pill" [class]="statusClass()">
      <mat-icon class="status-icon" aria-hidden="true">{{ icon() }}</mat-icon>
      <span>{{ label() }}</span>
    </span>
  `,
  styles: [
    `
      .status-pill {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 11.5px;
        font-weight: 600;
        white-space: nowrap;
      }
      .status-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }
      .completed {
        background: #dcfce7;
        color: #15803d;
      }
      .in-progress {
        background: #fef3c7;
        color: #b45309;
      }
      .not-started {
        background: #f1f5f9;
        color: #475569;
      }
    `
  ]
})
export class StatusBadgeComponent {
  public readonly status = input.required<TaskStatus>();

  public readonly label = computed(() => {
    switch (this.status()) {
      case 'COMPLETED':
        return 'Completed';
      case 'CLOSED':
        return 'Closed';
      case 'IN_PROGRESS':
        return 'In Progress';
      case 'OPEN':
        return 'Open';
      default:
        return 'Not Started';
    }
  });

  public readonly icon = computed(() => {
    switch (this.status()) {
      case 'COMPLETED':
      case 'CLOSED':
        return 'task_alt';
      case 'IN_PROGRESS':
        return 'timelapse';
      case 'OPEN':
        return 'radio_button_unchecked';
      default:
        return 'schedule';
    }
  });

  public readonly statusClass = computed(() => {
    switch (this.status()) {
      case 'COMPLETED':
      case 'CLOSED':
        return 'completed';
      case 'IN_PROGRESS':
        return 'in-progress';
      default:
        return 'not-started';
    }
  });
}
