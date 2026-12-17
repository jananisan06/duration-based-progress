import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  input
} from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-chart-canvas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="chart-box" [style.height.px]="height()">
      <canvas #canvas></canvas>
    </div>
  `,
  styles: [
    `
      .chart-box {
        position: relative;
        width: 100%;
      }
      canvas {
        width: 100% !important;
        height: 100% !important;
      }
    `
  ]
})
export class ChartCanvasComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('canvas', { static: true })
  private readonly canvasRef!: ElementRef<HTMLCanvasElement>;

  public readonly config = input.required<ChartConfiguration>();
  public readonly height = input<number>(260);

  private chart: Chart | null = null;

  public ngAfterViewInit(): void {
    this.renderChart();
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (changes['config'] && !changes['config'].firstChange) {
      this.renderChart();
    }
  }

  public ngOnDestroy(): void {
    this.chart?.destroy();
    this.chart = null;
  }

  private renderChart(): void {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    if (this.chart) {
      this.chart.destroy();
      this.chart = null;
    }
    const cfg = this.config();
    this.chart = new Chart(canvas, cfg);
  }
}
