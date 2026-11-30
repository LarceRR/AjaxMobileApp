export type ChartXY = {
  x: number;
  y: number;
};

const EPSILON = 1e-8;

export function buildMonotoneCubicPath(points: readonly ChartXY[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`;
  }

  const count = points.length;
  const deltasX: number[] = [];
  const slopes: number[] = [];

  for (let index = 0; index < count - 1; index += 1) {
    const dx = points[index + 1].x - points[index].x;
    const dy = points[index + 1].y - points[index].y;
    deltasX.push(dx);
    slopes.push(dx === 0 ? 0 : dy / dx);
  }

  const tangents = new Array<number>(count).fill(0);
  tangents[0] = slopes[0];
  tangents[count - 1] = slopes[count - 2];

  for (let index = 1; index < count - 1; index += 1) {
    if (slopes[index - 1] * slopes[index] <= 0) {
      tangents[index] = 0;
    } else {
      tangents[index] = (slopes[index - 1] + slopes[index]) / 2;
    }
  }

  for (let index = 0; index < count - 1; index += 1) {
    if (Math.abs(slopes[index]) < EPSILON) {
      tangents[index] = 0;
      tangents[index + 1] = 0;
      continue;
    }

    const alpha = tangents[index] / slopes[index];
    const beta = tangents[index + 1] / slopes[index];
    const magnitude = alpha * alpha + beta * beta;

    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      tangents[index] = scale * alpha * slopes[index];
      tangents[index + 1] = scale * beta * slopes[index];
    }
  }

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 0; index < count - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const handle = deltasX[index] / 3;

    path += ` C ${start.x + handle} ${start.y + tangents[index] * handle} ${end.x - handle} ${end.y - tangents[index + 1] * handle} ${end.x} ${end.y}`;
  }

  return path;
}

export function closeAreaPath(
  linePath: string,
  points: readonly ChartXY[],
  baselineY: number,
): string {
  if (points.length === 0) return '';

  const first = points[0];
  const last = points[points.length - 1];

  return `${linePath} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;
}
