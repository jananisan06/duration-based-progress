import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-progress-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="progress-wrapper">
      <div class="track" role="progressbar" [attr.aria-valuenow]="value() ?? 0" aria-valuemin="0" aria-valuemax="100">
        <div
          class="fill"
          [class.planned]="variant() === 'planned'"
          [class.actual]="variant() === 'actual'"
          [style.width.%]="clampedWidth()"
        ></div>
      </div>
      <span class="pct-label">{{ value() !== null ? value()!.toFixed(2).replace(/\.00$/, '') + '%' : 'N/A' }}</span>
    </div>
  `,
  styles: [
    `
      .progress-wrapper {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 112px;
      }
      .track {
        flex: 1;
        height: 7px;
        background: #e2e8f0;
        border-radius: 999px;
        overflow: hidden;
      }
      .fill {
        height: 100%;
        border-radius: 999px;
        transition: width 220ms ease;
      }
      .fill.planned {
        background: var(--color-planned);
      }
      .fill.actual {
        background: var(--color-actual);
      }
      .pct-label {
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        color: var(--color-text-primary);
        min-width: 46px;
        text-align: right;
      }
    `
  ]
})
export class ProgressBarComponent {
  public readonly value = input<number | null>(null);
  public readonly variant = input<'planned' | 'actual'>('planned');

  public clampedWidth(): number {
    const val = this.value();
    if (val === null || !Number.isFinite(val)) return 0;
    return Math.min(100, Math.max(0, val));
  }
}
