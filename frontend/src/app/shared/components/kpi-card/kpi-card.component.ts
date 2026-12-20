// import { ChangeDetectionStrategy, Component, input } from '@angular/core';
// import { MatIconModule } from '@angular/material/icon';

// @Component({
//   selector: 'app-kpi-card',
//   standalone: true,
//   imports: [MatIconModule],
//   changeDetection: ChangeDetectionStrategy.OnPush,
//   template: `
//     <div class="kpi-card enterprise-card" [class]="accent()">
//       <div class="kpi-top">
//         <span class="kpi-label">{{ label() }}</span>
//         <span class="kpi-icon-wrap" [class]="accent()">
//           <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
//         </span>
//       </div>
//       <div class="kpi-value">{{ value() }}</div>
//       @if (subtitle()) {
//         <div class="kpi-subtitle">{{ subtitle() }}</div>
//       }
//     </div>
//   `,
//   styles: [
//     `
//       .kpi-card {
//         padding: 16px 18px;
//         display: flex;
//         flex-direction: column;
//         gap: 8px;
//         border-top: 3px solid transparent;
//         transition: transform 150ms ease, box-shadow 150ms ease;
//       }
//       .kpi-card:hover {
//         transform: translateY(-1px);
//         box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
//       }
//       .kpi-card.planned {
//         border-top-color: var(--color-planned);
//       }
//       .kpi-card.actual {
//         border-top-color: var(--color-actual);
//       }
//       .kpi-card.ahead {
//         border-top-color: var(--color-ahead);
//       }
//       .kpi-card.behind {
//         border-top-color: var(--color-behind);
//       }
//       .kpi-card.neutral {
//         border-top-color: var(--color-neutral);
//       }
//       .kpi-top {
//         display: flex;
//         align-items: center;
//         justify-content: space-between;
//         gap: 8px;
//       }
//       .kpi-label {
//         font-size: 12.5px;
//         font-weight: 600;
//         color: var(--color-text-secondary);
//         text-transform: uppercase;
//         letter-spacing: 0.03em;
//       }
//       .kpi-icon-wrap {
//         width: 32px;
//         height: 32px;
//         border-radius: 8px;
//         display: flex;
//         align-items: center;
//         justify-content: center;
//         background: #f1f5f9;
//         color: var(--color-text-secondary);
//       }
//       .kpi-icon-wrap.planned {
//         background: #eff6ff;
//         color: var(--color-planned);
//       }
//       .kpi-icon-wrap.actual {
//         background: #f0fdfa;
//         color: var(--color-actual);
//       }
//       .kpi-icon-wrap.ahead {
//         background: #f0fdf4;
//         color: var(--color-ahead);
//       }
//       .kpi-icon-wrap.behind {
//         background: #fef2f2;
//         color: var(--color-behind);
//       }
//       .kpi-icon-wrap mat-icon {
//         font-size: 18px;
//         width: 18px;
//         height: 18px;
//       }
//       .kpi-value {
//         font-size: 26px;
//         font-weight: 700;
//         letter-spacing: -0.02em;
//         color: var(--color-text-primary);
//         font-variant-numeric: tabular-nums;
//       }
//       .kpi-subtitle {
//         font-size: 12px;
//         color: var(--color-text-muted);
//       }
//     `
//   ]
// })
// export class KpiCardComponent {
//   public readonly label = input.required<string>();
//   public readonly value = input.required<string>();
//   public readonly subtitle = input<string>('');
//   public readonly icon = input<string>('analytics');
//   public readonly accent = input<'planned' | 'actual' | 'ahead' | 'behind' | 'neutral'>('neutral');
// }


import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-kpi-card',
  standalone: true,
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="kpi-card enterprise-card"
      [class]="accent()"
      [class.grouped]="grouped()"
    >
      <div class="kpi-top">
        <span class="kpi-label">{{ label() }}</span>

        <span class="kpi-icon-wrap" [class]="accent()">
          <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
        </span>
      </div>

      <div class="kpi-value">{{ value() }}</div>

      @if (subtitle()) {
        <div class="kpi-subtitle">{{ subtitle() }}</div>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }

      .kpi-card {
        box-sizing: border-box;
        height: 100%;
        padding: 16px 18px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        border-top: 3px solid transparent;
        transition: transform 150ms ease, box-shadow 150ms ease;
      }

      .kpi-card:hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
      }

      .kpi-card.planned {
        border-top-color: var(--color-planned);
      }

      .kpi-card.actual {
        border-top-color: var(--color-actual);
      }

      .kpi-card.ahead {
        border-top-color: var(--color-ahead);
      }

      .kpi-card.behind {
        border-top-color: var(--color-behind);
      }

      .kpi-card.neutral {
        border-top-color: var(--color-neutral);
      }

      .kpi-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }

      .kpi-label {
        font-size: 12.5px;
        font-weight: 600;
        color: var(--color-text-secondary);
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }

      .kpi-icon-wrap {
        width: 32px;
        height: 32px;
        flex-shrink: 0;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #f1f5f9;
        color: var(--color-text-secondary);
      }

      .kpi-icon-wrap.planned {
        background: #eff6ff;
        color: var(--color-planned);
      }

      .kpi-icon-wrap.actual {
        background: #f0fdfa;
        color: var(--color-actual);
      }

      .kpi-icon-wrap.ahead {
        background: #f0fdf4;
        color: var(--color-ahead);
      }

      .kpi-icon-wrap.behind {
        background: #fef2f2;
        color: var(--color-behind);
      }

      .kpi-icon-wrap mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }

      .kpi-value {
        font-size: 26px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--color-text-primary);
        font-variant-numeric: tabular-nums;
      }

      .kpi-subtitle {
        font-size: 12px;
        color: var(--color-text-muted);
      }

      /* Grouped KPI appearance */

      .kpi-card.grouped {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: 32px auto 1fr;
        align-content: start;
        gap: 8px;
        padding: 10px 14px;
        border: none;
        border-radius: 0;
        box-shadow: none;
        background: transparent;
        transition: none;
      }

      .kpi-card.grouped:hover {
        transform: none;
        box-shadow: none;
      }

      .grouped .kpi-top {
        display: contents;
      }

      .grouped .kpi-icon-wrap {
        grid-row: 1;
        grid-column: 1;
      }

      .grouped .kpi-value {
        grid-row: 2;
        grid-column: 1;
        font-size: 26px;
        line-height: 1.2;
      }

      .grouped .kpi-label {
        grid-row: 3;
        grid-column: 1;
        font-size: 12px;
        font-weight: 500;
        line-height: 1.4;
        text-transform: none;
        letter-spacing: normal;
        overflow-wrap: anywhere;
      }

      .grouped.planned .kpi-value {
        color: var(--color-planned);
      }

      .grouped.actual .kpi-value {
        color: var(--color-actual);
      }

      .grouped.ahead .kpi-value {
        color: var(--color-ahead);
      }

      .grouped.behind .kpi-value {
        color: var(--color-behind);
      }

      .grouped.neutral .kpi-value {
        color: var(--color-text-primary);
      }

      .grouped .kpi-subtitle {
        grid-column: 1;
      }
    `
  ]
})
export class KpiCardComponent {
  public readonly label = input.required<string>();
  public readonly value = input.required<string>();
  public readonly subtitle = input<string>('');
  public readonly icon = input<string>('analytics');

  public readonly accent = input<
    'planned' | 'actual' | 'ahead' | 'behind' | 'neutral'
  >('neutral');

  public readonly grouped = input<boolean>(false);
}
