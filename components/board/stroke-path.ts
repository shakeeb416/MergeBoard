import { Skia, type SkPath } from '@shopify/react-native-skia';

import type { StrokePoint } from '@/lib/types';

/**
 * Converts a flat list of points into a smoothed Skia path using quadratic
 * bezier segments between successive midpoints. A naive point-to-point
 * `lineTo` path looks visibly faceted for fast freehand strokes; this is
 * the standard "quadratic through midpoints" trick that fixes that with
 * no extra state.
 */
export function pointsToSkPath(points: readonly StrokePoint[]): SkPath {
  const path = Skia.Path.Make();
  if (points.length === 0) return path;

  const first = points[0]!;
  path.moveTo(first.x, first.y);

  if (points.length === 1) {
    // A tap with no movement — draw a dot by closing a tiny loop so it's
    // still visible.
    path.lineTo(first.x, first.y);
    return path;
  }

  for (let i = 1; i < points.length - 1; i += 1) {
    const current = points[i]!;
    const next = points[i + 1]!;
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    path.quadTo(current.x, current.y, midX, midY);
  }

  const last = points[points.length - 1]!;
  path.lineTo(last.x, last.y);

  return path;
}
