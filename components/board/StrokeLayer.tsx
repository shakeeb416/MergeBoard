import { Path } from '@shopify/react-native-skia';
import { memo, useMemo } from 'react';

import { pointsToSkPath } from '@/components/board/stroke-path';
import type { Stroke } from '@/lib/types';

interface StrokeLayerProps {
  stroke: Stroke;
}

/**
 * Renders one finished (immutable) stroke. Memoized on the stroke's
 * identity so a board with hundreds of strokes doesn't rebuild every
 * Skia path on every render — only the stroke(s) that actually changed
 * (i.e. are new) pay the path-construction cost.
 */
function StrokeLayerComponent({ stroke }: StrokeLayerProps) {
  const path = useMemo(() => pointsToSkPath(stroke.points), [stroke.points]);

  return (
    <Path
      path={path}
      color={stroke.color}
      style="stroke"
      strokeWidth={stroke.width}
      strokeCap="round"
      strokeJoin="round"
    />
  );
}

export const StrokeLayer = memo(StrokeLayerComponent);
