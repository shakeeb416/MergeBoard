/* eslint-disable react-hooks/refs --
 * The Gesture.Pan()/Tap() builders below are constructed in useMemo and
 * call runOnJS(fn) where `fn` is a useCallback closing over a plain ref
 * (lastPointRef). react-hooks/refs conservatively treats that as "reading
 * a ref during render" — but nothing is actually read at construction
 * time: `fn` only touches `.current` later, when the gesture worklet
 * invokes it on a real touch event, same as any other event handler. This
 * is the documented react-native-gesture-handler + Reanimated pattern for
 * bridging a UI-thread gesture callback back to JS-thread state; the
 * React Compiler lint rules don't yet model worklets, so this is a known
 * false positive rather than an actual render-purity violation. */
import { Canvas as SkiaCanvas, Path } from '@shopify/react-native-skia';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';

import { pointsToSkPath } from '@/components/board/stroke-path';
import { StrokeLayer } from '@/components/board/StrokeLayer';
import type { Stroke, StrokePoint } from '@/lib/types';

// Two points closer together than this are treated as the same point.
// Keeps a fast freehand stroke from writing a point (and, downstream, a
// few extra bytes into the Yjs update) every single frame — see the build
// guide's note on Skia strokes getting expensive to store at native
// pointer resolution.
const MIN_POINT_DISTANCE = 4;

interface DrawingCanvasProps {
  strokes: Stroke[];
  drawingActive: boolean;
  tapToPlaceActive: boolean;
  color: string;
  strokeWidth: number;
  onStrokeComplete: (stroke: { points: StrokePoint[]; color: string; width: number }) => void;
  onCanvasTap: (point: { x: number; y: number }) => void;
}

export function DrawingCanvas({
  strokes,
  drawingActive,
  tapToPlaceActive,
  color,
  strokeWidth,
  onStrokeComplete,
  onCanvasTap,
}: DrawingCanvasProps) {
  const [livePoints, setLivePoints] = useState<StrokePoint[]>([]);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const beginStroke = useCallback((x: number, y: number) => {
    lastPointRef.current = { x, y };
    setLivePoints([{ x, y, pressure: 1 }]);
  }, []);

  const extendStroke = useCallback((x: number, y: number) => {
    const last = lastPointRef.current;
    if (last) {
      const dx = x - last.x;
      const dy = y - last.y;
      if (dx * dx + dy * dy < MIN_POINT_DISTANCE * MIN_POINT_DISTANCE) return;
    }
    lastPointRef.current = { x, y };
    setLivePoints((points) => [...points, { x, y, pressure: 1 }]);
  }, []);

  const finishStroke = useCallback(() => {
    lastPointRef.current = null;
    setLivePoints((points) => {
      if (points.length > 1) {
        onStrokeComplete({ points, color, width: strokeWidth });
      }
      return [];
    });
  }, [color, strokeWidth, onStrokeComplete]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(drawingActive)
        .minDistance(0)
        .maxPointers(1)
        .onBegin((e) => {
          runOnJS(beginStroke)(e.x, e.y);
        })
        .onUpdate((e) => {
          runOnJS(extendStroke)(e.x, e.y);
        })
        .onEnd(() => {
          runOnJS(finishStroke)();
        })
        .onFinalize(() => {
          runOnJS(finishStroke)();
        }),
    [drawingActive, beginStroke, extendStroke, finishStroke],
  );

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .enabled(tapToPlaceActive)
        .onEnd((e) => {
          runOnJS(onCanvasTap)({ x: e.x, y: e.y });
        }),
    [tapToPlaceActive, onCanvasTap],
  );

  const composedGesture = useMemo(
    () => Gesture.Race(panGesture, tapGesture),
    [panGesture, tapGesture],
  );

  const livePath = useMemo(() => pointsToSkPath(livePoints), [livePoints]);

  return (
    <GestureDetector gesture={composedGesture}>
      <SkiaCanvas style={StyleSheet.absoluteFill}>
        {strokes.map((stroke) => (
          <StrokeLayer key={stroke.id} stroke={stroke} />
        ))}
        {livePoints.length > 1 && (
          <Path
            path={livePath}
            color={color}
            style="stroke"
            strokeWidth={strokeWidth}
            strokeCap="round"
            strokeJoin="round"
          />
        )}
      </SkiaCanvas>
    </GestureDetector>
  );
}
