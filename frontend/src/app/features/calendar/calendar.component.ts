import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { WorkspaceStateService } from '../../core/services/workspace-state.service';

interface CalendarDayCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isWorkingDay: boolean;
  isWeekend: boolean;
  isHoliday: boolean;
  isAsOfDate: boolean;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [CommonModule, FormsModule, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state.calendar(); as cal) {
      <div class="calendar-page">
        <section class="enterprise-card cal-header">
          <div>
            <h1>Project Working Calendar</h1>
            <p>
              Configured schedule rules for <strong>{{ state.activeProject()?.projectName }}</strong>
            </p>
          </div>
          <div class="cal-meta">
            <span class="meta-badge">
              <mat-icon aria-hidden="true">public</mat-icon>
              Timezone: <strong>{{ cal.timezone }}</strong>
            </span>
            <span class="meta-badge">
              <mat-icon aria-hidden="true">event</mat-icon>
              Calculation Date: <strong>{{ state.asOfDate() }}</strong>
            </span>
            <button mat-stroked-button color="primary" type="button" (click)="toggleEditMode()">
              <mat-icon aria-hidden="true">{{ editing() ? 'close' : 'edit_calendar' }}</mat-icon>
              <span>{{ editing() ? 'Close Editor' : 'Configure Calendar' }}</span>
            </button>
          </div>
        </section>

        @if (editing()) {
          <section class="enterprise-card edit-panel">
            <h2>Configure Workweek & Project Holidays</h2>
            <div class="edit-grid">
              <div>
                <label class="edit-label">Working Weekdays</label>
                <div class="weekday-chips">
                  @for (idx of [0, 1, 2, 3, 4, 5, 6]; track idx) {
                    <button
                      type="button"
                      class="wd-btn"
                      [class.active]="editWorkingDays().includes(idx)"
                      (click)="toggleWeekday(idx)"
                    >
                      {{ weekdayNames[idx] }}
                    </button>
                  }
                </div>
              </div>

              <div>
                <label class="edit-label" for="cal-tz-select">Project Timezone</label>
                <select id="cal-tz-select" class="tz-select" [ngModel]="editTimezone()" (ngModelChange)="editTimezone.set($event)">
                  <option value="Asia/Kolkata">Asia/Kolkata</option>
                  <option value="Asia/Dubai">Asia/Dubai</option>
                  <option value="UTC">UTC</option>
                  <option value="Europe/Berlin">Europe/Berlin</option>
                  <option value="America/New_York">America/New_York</option>
                </select>
              </div>

              <div>
                <label class="edit-label" for="cal-holiday-add">Add Holiday Date</label>
                <div class="holiday-add">
                  <input id="cal-holiday-add" type="date" class="tz-select" #newHol />
                  <button mat-stroked-button type="button" (click)="addHoliday(newHol)">Add</button>
                </div>
                @if (editHolidays().length > 0) {
                  <div class="edit-holidays">
                    @for (h of editHolidays(); track h) {
                      <span class="hol-chip">
                        {{ h }}
                        <button type="button" (click)="removeHoliday(h)" aria-label="Remove holiday">×</button>
                      </span>
                    }
                  </div>
                }
              </div>
            </div>

            <div class="edit-actions">
              <button
                mat-flat-button
                color="primary"
                type="button"
                [disabled]="editWorkingDays().length === 0 || state.savingCalendar()"
                (click)="saveCalendar()"
              >
                {{ state.savingCalendar() ? 'Saving...' : 'Save Calendar Changes' }}
              </button>
            </div>
          </section>
        }

        <div class="calendar-layout">
          <section class="enterprise-card month-card">
            <div class="month-nav">
              <button mat-icon-button type="button" (click)="shiftMonth(-1)" aria-label="Previous month">
                <mat-icon>chevron_left</mat-icon>
              </button>
              <h2>{{ monthTitle() }}</h2>
              <button mat-icon-button type="button" (click)="shiftMonth(1)" aria-label="Next month">
                <mat-icon>chevron_right</mat-icon>
              </button>
            </div>

            <div class="legend-bar">
              <span class="legend-item"><span class="swatch working"></span> Working Day</span>
              <span class="legend-item"><span class="swatch weekend"></span> Non-Working / Weekend</span>
              <span class="legend-item"><span class="swatch holiday"></span> Configured Holiday</span>
              <span class="legend-item"><span class="swatch as-of"></span> Selected As-Of Date</span>
            </div>

            <div class="weekday-header">
              @for (day of weekdayNames; track day) {
                <div>{{ day }}</div>
              }
            </div>

            <div class="days-grid">
              @for (cell of monthCells(); track cell.isoDate) {
                <div
                  class="day-cell"
                  [class.outside]="!cell.inCurrentMonth"
                  [class.working]="cell.inCurrentMonth && cell.isWorkingDay"
                  [class.weekend]="cell.inCurrentMonth && cell.isWeekend && !cell.isHoliday"
                  [class.holiday]="cell.inCurrentMonth && cell.isHoliday"
                  [class.as-of]="cell.isAsOfDate"
                >
                  <span class="day-num">{{ cell.dayNumber }}</span>
                  @if (cell.isAsOfDate) {
                    <span class="day-tag as-of-tag">As-Of</span>
                  } @else if (cell.inCurrentMonth && cell.isHoliday) {
                    <span class="day-tag holiday-tag">Holiday</span>
                  }
                </div>
              }
            </div>
          </section>

          <aside class="side-panels">
            <section class="enterprise-card info-card">
              <h2>Configured Workweek</h2>
              <div class="weekday-chips">
                @for (idx of [0, 1, 2, 3, 4, 5, 6]; track idx) {
                  <span class="wd-chip" [class.active]="cal.workingDaysOfWeek.includes(idx)">
                    {{ weekdayNames[idx] }}
                  </span>
                }
              </div>
              <p class="explain-text">
                Both Duration-Based and Milestone-Based planned progress reuse this working calendar.
                Weekends and configured holidays are excluded from total planned working days and elapsed working days.
              </p>
            </section>

            <section class="enterprise-card info-card">
              <h2>Configured Project Holidays ({{ cal.holidays.length }})</h2>
              @if (cal.holidays.length === 0) {
                <p class="empty-msg">No holidays configured for this project.</p>
              } @else {
                <ul class="holiday-list">
                  @for (h of cal.holidays; track h) {
                    <li>
                      <mat-icon aria-hidden="true">celebration</mat-icon>
                      <span>{{ h }}</span>
                    </li>
                  }
                </ul>
              }
            </section>
          </aside>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .calendar-page {
        display: flex;
        flex-direction: column;
        gap: 18px;
      }
      .cal-header {
        padding: 18px 22px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
      }
      .cal-header h1 {
        margin: 0;
        font-size: 19px;
        font-weight: 700;
      }
      .cal-header p {
        margin: 4px 0 0;
        font-size: 13px;
        color: var(--color-text-secondary);
      }
      .cal-meta {
        display: flex;
        gap: 12px;
        flex-wrap: wrap;
        align-items: center;
      }
      .meta-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 8px;
        background: #f1f5f9;
        font-size: 12.5px;
      }
      .meta-badge mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
        color: var(--color-planned);
      }
      .edit-panel {
        padding: 18px 20px;
        display: flex;
        flex-direction: column;
        gap: 14px;
      }
      .edit-panel h2 {
        margin: 0;
        font-size: 15px;
        font-weight: 700;
      }
      .edit-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
      }
      .edit-label {
        display: block;
        font-size: 11.5px;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--color-text-muted);
        margin-bottom: 6px;
      }
      .wd-btn {
        padding: 5px 10px;
        border-radius: 6px;
        border: 1px solid #cbd5e1;
        background: #ffffff;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .wd-btn.active {
        background: #2563eb;
        border-color: #2563eb;
        color: #ffffff;
      }
      .tz-select {
        height: 36px;
        padding: 0 10px;
        border: 1px solid #cbd5e1;
        border-radius: 6px;
        font-family: inherit;
      }
      .holiday-add {
        display: flex;
        gap: 8px;
      }
      .edit-holidays {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 8px;
      }
      .hol-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 8px;
        border-radius: 6px;
        background: #fee2e2;
        color: #991b1b;
        font-size: 12px;
        font-weight: 600;
      }
      .hol-chip button {
        border: none;
        background: transparent;
        color: #991b1b;
        cursor: pointer;
        font-weight: 700;
      }
      .edit-actions {
        display: flex;
        justify-content: flex-end;
      }
      .calendar-layout {
        display: grid;
        grid-template-columns: 2fr 1fr;
        gap: 16px;
      }
      .month-card,
      .info-card {
        padding: 18px 20px;
      }
      .month-nav {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
      }
      .month-nav h2 {
        margin: 0;
        font-size: 16px;
        font-weight: 700;
      }
      .legend-bar {
        display: flex;
        flex-wrap: wrap;
        gap: 14px;
        margin-bottom: 14px;
        font-size: 12px;
        color: var(--color-text-secondary);
      }
      .legend-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .swatch {
        width: 12px;
        height: 12px;
        border-radius: 3px;
        border: 1px solid #cbd5e1;
      }
      .swatch.working {
        background: #ffffff;
      }
      .swatch.weekend {
        background: #f1f5f9;
      }
      .swatch.holiday {
        background: #fee2e2;
        border-color: #fca5a5;
      }
      .swatch.as-of {
        background: #dbeafe;
        border-color: #2563eb;
      }
      .weekday-header,
      .days-grid {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 6px;
      }
      .weekday-header {
        margin-bottom: 6px;
        text-align: center;
        font-size: 11.5px;
        font-weight: 700;
        color: var(--color-text-muted);
        text-transform: uppercase;
      }
      .day-cell {
        min-height: 62px;
        padding: 6px;
        border-radius: 8px;
        border: 1px solid #e2e8f0;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        background: #ffffff;
      }
      .day-cell.outside {
        opacity: 0.38;
        background: #f8fafc;
      }
      .day-cell.weekend {
        background: #f1f5f9;
        color: var(--color-text-muted);
      }
      .day-cell.holiday {
        background: #fef2f2;
        border-color: #fca5a5;
      }
      .day-cell.as-of {
        border: 2px solid var(--color-planned);
        background: #eff6ff;
      }
      .day-num {
        font-size: 12.5px;
        font-weight: 600;
      }
      .day-tag {
        font-size: 10px;
        font-weight: 700;
        padding: 1px 5px;
        border-radius: 4px;
        align-self: flex-start;
      }
      .holiday-tag {
        background: #fee2e2;
        color: #b91c1c;
      }
      .as-of-tag {
        background: #2563eb;
        color: #ffffff;
      }
      .side-panels {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      .info-card h2 {
        margin: 0 0 12px;
        font-size: 15px;
        font-weight: 700;
      }
      .weekday-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 12px;
      }
      .wd-chip {
        padding: 5px 10px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 600;
        background: #f1f5f9;
        color: var(--color-text-muted);
      }
      .wd-chip.active {
        background: #dbeafe;
        color: #1d4ed8;
      }
      .explain-text {
        margin: 0;
        font-size: 13px;
        line-height: 1.5;
        color: var(--color-text-secondary);
      }
      .holiday-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .holiday-list li {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        background: #fef2f2;
        border: 1px solid #fecaca;
        border-radius: 7px;
        font-size: 13px;
        font-weight: 600;
        color: #991b1b;
      }
      .holiday-list mat-icon {
        font-size: 17px;
        width: 17px;
        height: 17px;
      }
      @media (max-width: 960px) {
        .calendar-layout,
        .edit-grid {
          grid-template-columns: 1fr;
        }
      }
    `
  ]
})
export class CalendarComponent {
  public readonly state = inject(WorkspaceStateService);
  public readonly weekdayNames = WEEKDAY_NAMES;

  public readonly viewYear = signal<number>(2026);
  public readonly viewMonth = signal<number>(11);

  public readonly editing = signal<boolean>(false);
  public readonly editWorkingDays = signal<number[]>([1, 2, 3, 4, 5]);
  public readonly editHolidays = signal<string[]>([]);
  public readonly editTimezone = signal<string>('Asia/Kolkata');

  constructor() {
    effect(() => {
      const asOf = this.state.asOfDate();
      const parts = asOf.split('-').map(Number);
      if (parts.length === 3 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        this.viewYear.set(parts[0]);
        this.viewMonth.set(parts[1] - 1);
      }
    });
  }

  public readonly monthTitle = computed(
    () => `${MONTH_NAMES[this.viewMonth()]} ${this.viewYear()}`
  );

  public readonly monthCells = computed<CalendarDayCell[]>(() => {
    const cal = this.state.calendar();
    const asOf = this.state.asOfDate();
    const year = this.viewYear();
    const month = this.viewMonth();

    const workingSet = new Set(cal?.workingDaysOfWeek ?? [1, 2, 3, 4, 5]);
    const holidaySet = new Set(cal?.holidays ?? []);

    const firstDayUtc = new Date(Date.UTC(year, month, 1));
    const startOffset = firstDayUtc.getUTCDay();
    const gridStart = new Date(Date.UTC(year, month, 1 - startOffset));

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getTime() + i * 86_400_000);
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      const day = d.getUTCDate();
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const weekday = d.getUTCDay();
      const isHoliday = holidaySet.has(iso);
      const isWorkingWeekday = workingSet.has(weekday);

      cells.push({
        isoDate: iso,
        dayNumber: day,
        inCurrentMonth: m === month,
        isWorkingDay: isWorkingWeekday && !isHoliday,
        isWeekend: !isWorkingWeekday,
        isHoliday,
        isAsOfDate: iso === asOf
      });
    }
    return cells;
  });

  public toggleEditMode(): void {
    const next = !this.editing();
    this.editing.set(next);
    if (next) {
      const cal = this.state.calendar();
      if (cal) {
        this.editWorkingDays.set([...cal.workingDaysOfWeek]);
        this.editHolidays.set([...cal.holidays]);
        this.editTimezone.set(cal.timezone);
      }
    }
  }

  public toggleWeekday(idx: number): void {
    this.editWorkingDays.update((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  }

  public addHoliday(input: HTMLInputElement): void {
    const val = input.value.trim();
    if (!val) return;
    this.editHolidays.update((prev) => (prev.includes(val) ? prev : [...prev, val].sort()));
    input.value = '';
  }

  public removeHoliday(date: string): void {
    this.editHolidays.update((prev) => prev.filter((d) => d !== date));
  }

  public saveCalendar(): void {
    if (this.editWorkingDays().length === 0) return;
    this.state.saveCalendar(
      {
        workingDaysOfWeek: this.editWorkingDays(),
        holidays: this.editHolidays(),
        timezone: this.editTimezone()
      },
      () => this.editing.set(false)
    );
  }

  public shiftMonth(delta: number): void {
    const current = new Date(Date.UTC(this.viewYear(), this.viewMonth() + delta, 1));
    this.viewYear.set(current.getUTCFullYear());
    this.viewMonth.set(current.getUTCMonth());
  }
}
