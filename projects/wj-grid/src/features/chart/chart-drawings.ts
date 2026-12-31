import { drawBars } from '../../core/logic/chart-bars';
import { drawColumns } from '../../core/logic/chart-columns';
import { type ChartData, drawnSeries } from '../../core/logic/chart-data';
import { type ChartLegend, legendOfPie, legendOfSeries } from '../../core/logic/chart-legend';
import { drawLines } from '../../core/logic/chart-lines';
import { drawPie } from '../../core/logic/chart-pie';
import type { ChartDrawing, ChartFrame } from '../../core/logic/chart-shapes';
import type { WjGridChartType } from '../../core/model/wj-grid-chart-type';

/** The kinds in the order of their list. */
export const CHART_TYPES: readonly WjGridChartType[] = ['columns', 'bars', 'lines', 'pie'];

export const DRAW_CHART: Readonly<
  Record<WjGridChartType, (data: ChartData, frame: ChartFrame) => ChartDrawing>
> = { columns: drawColumns, bars: drawBars, lines: drawLines, pie: drawPie };

export interface LegendLook {
  /** The place that is pointed at. */
  readonly place: number | null;
  /** The name of the smallest parts of a pie. */
  readonly other: string;
  readonly locale: string;
}

export function legendOf(type: WjGridChartType, data: ChartData, look: LegendLook): ChartLegend {
  if (type === 'pie') {
    return legendOfPie(data, look);
  }
  const hasMarkers = type === 'lines' && drawnSeries(data).length > 1;
  return legendOfSeries(data, { place: look.place, hasMarkers });
}
