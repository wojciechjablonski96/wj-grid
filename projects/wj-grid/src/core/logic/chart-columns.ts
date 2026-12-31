import { uprightPlot } from './chart-axis';
import { barPath, leastBand, partsOfBand } from './chart-bands';
import { type ChartData, drawnSeries } from './chart-data';
import { spanWithZero } from './chart-scale';
import {
  type ChartDrawing,
  type ChartFrame,
  type ChartMark,
  emptyDrawing,
  fromStart,
  point,
} from './chart-shapes';

/** A column for each number, from zero; the series of a place are side by side (#891, D9). */
export function drawColumns(data: ChartData, frame: ChartFrame): ChartDrawing {
  const series = drawnSeries(data);
  const least = leastBand(Math.max(1, series.length));
  const kind = { leastBand: least, inset: 0, scaleOver: spanWithZero };
  const plot = uprightPlot(data, frame, kind);
  if (!plot || series.length === 0) {
    return emptyDrawing(frame);
  }
  const { axes, band, startOf, yOf } = plot;
  const parts = partsOfBand(band, series.length, frame);
  const base = yOf(0);
  const pointAt = (y: number, start: number) => point(fromStart(frame, start), y);
  const marks = series.map(({ numbers, index }, at): ChartMark => {
    const columns = numbers.slice(0, axes.shownPlaces).map((number, place) => {
      const start = startOf(place) + parts.startOf(at);
      const column = { base, tip: yOf(number ?? 0), start, thickness: parts.thickness };
      return number ? barPath(column, pointAt) : '';
    });
    return { path: columns.join(''), paint: 'fill', color: index };
  });
  return { ...axes, marks };
}
