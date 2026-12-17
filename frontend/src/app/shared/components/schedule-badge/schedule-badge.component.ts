import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ScheduleIndicator } from '../../../core/models/progress.models';

@Component({
  selector: 'app-schedule-badge',
  standalone: true,
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="badge" [class]="badgeClass()" [attr.aria-label]="label()">
      <mat-icon class="badge-icon" aria-hidden="true">{{ icon() }}</mat-icon>
      <span>{{ label() }}</span>
    </span>
  `,
  styles: [
    `
      .badge {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 9px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 600;
        letter-spacing: 0.01em;
        white-space: nowrap;
      }
      .badge-icon {
        font-size: 14px;
        width: 14px;
        height: 14px;
      }
      .ahead {
        background: #dcfce7;
        color: #15803d;
        border: 1px solid #bbf7d0;
      }
      .on-track {
        background: #dbeafe;
        color: #1d4ed8;
        border: 1px solid #bfdbfe;
      }
      .behind {
        background: #fee2e2;
        color: #b91c1c;
        border: 1px solid #fecaca;
      }
      .na {
        background: #f1f5f9;
        color: #475569;
        border: 1px solid #cbd5e1;
      }
    `
  ]
})
export class ScheduleBadgeComponent {
  public readonly indicator = input.required<ScheduleIndicator>();

  public readonly label = computed(() => {
    switch (this.indicator()) {
      case 'AHEAD_OF_SCHEDULE':
        return 'Ahead of Schedule';
      case 'ON_TRACK':
        return 'On Track';
      case 'BEHIND_SCHEDULE':
        return 'Behind Schedule';
      default:
        return 'Not Applicable';
    }
  });

  public readonly icon = computed(() => {
    switch (this.indicator()) {
      case 'AHEAD_OF_SCHEDULE':
        return 'trending_up';
      case 'ON_TRACK':
        return 'check_circle';
      case 'BEHIND_SCHEDULE':
        return 'warning';
      default:
        return 'help_outline';
    }
  });

  public readonly badgeClass = computed(() => {
    switch (this.indicator()) {
      case 'AHEAD_OF_SCHEDULE':
        return 'ahead';
      case 'ON_TRACK':
        return 'on-track';
      case 'BEHIND_SCHEDULE':
        return 'behind';
      default:
        return 'na';
    }
  });
}
