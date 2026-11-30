import { useCallback, useEffect, useRef, useState } from 'react';
import { easing } from '../easing';
import type { CatFrame, EasingName } from '../types';

const INITIAL_FRAME: CatFrame = {
  earLx: 1.98127,
  earLy: 1.99235,
  earRx: 101.981,
  earRy: 1.99235,
  eyeLh: 29,
  eyeRh: 29,
  eyeW: 14,
  eyeY: 41.5,
  eyeBend: 0,
  eyeLrot: 0,
  eyeRrot: 0,
  lookX: 0,
  lookY: 0,
  rot: 0,
  dy: 0,
  sx: 1,
  sy: 1,
  vein: 0,
  jumpX: 0,
  jumpY: 0,
  jumpScaleX: 1,
  jumpScaleY: 1,
  jumpRotation: 0,
  earOffset: 0,
  eyeScale: 1,
  blink: 0,
};

export type FrameTarget = Partial<CatFrame>;
export type AnimateTo = (
  target: FrameTarget,
  duration: number,
  easeName: EasingName,
  isCurrent: () => boolean,
) => Promise<boolean>;

function interpolateFrame(
  current: CatFrame,
  starts: Partial<CatFrame>,
  target: FrameTarget,
  progress: number,
): CatFrame {
  const next = { ...current };
  (Object.keys(target) as (keyof CatFrame)[]).forEach((key) => {
    const start = starts[key] ?? current[key];
    const end = target[key] ?? start;
    next[key] = start + (end - start) * progress;
  });
  return next;
}

function createTweenStep(
  target: FrameTarget,
  duration: number,
  easeName: EasingName,
  isCurrent: () => boolean,
  starts: Partial<CatFrame>,
  frameRef: { current: CatFrame },
  updateFrame: (frame: CatFrame) => void,
  mounted: { current: boolean },
  resolve: (completed: boolean) => void,
) {
  let startedAt: number | undefined;
  const step = (timestamp: number) => {
    if (!mounted.current || !isCurrent()) return resolve(false);
    startedAt ??= timestamp;
    const progress = Math.min(1, (timestamp - startedAt) / duration);
    const next = interpolateFrame(
      frameRef.current,
      starts,
      target,
      easing[easeName](progress),
    );
    updateFrame(next);
    if (progress === 1) resolve(true);
    else requestAnimationFrame(step);
  };
  return step;
}

function runFrameTween(
  target: FrameTarget,
  duration: number,
  easeName: EasingName,
  isCurrent: () => boolean,
  frameRef: { current: CatFrame },
  updateFrame: (frame: CatFrame) => void,
  mounted: { current: boolean },
) {
  return new Promise<boolean>((resolve) => {
    const starts: Partial<CatFrame> = {};
    (Object.keys(target) as (keyof CatFrame)[]).forEach((key) => {
      starts[key] = frameRef.current[key];
    });
    const step = createTweenStep(
      target,
      duration,
      easeName,
      isCurrent,
      starts,
      frameRef,
      updateFrame,
      mounted,
      resolve,
    );
    requestAnimationFrame(step);
  });
}

export function useFrameAnimation() {
  const [frame, setFrame] = useState(INITIAL_FRAME);
  const frameRef = useRef(frame);
  const mounted = useRef(true);
  const updateFrame = useCallback((next: CatFrame) => {
    frameRef.current = next;
    if (mounted.current) setFrame(next);
  }, []);
  const animateTo = useCallback<AnimateTo>(
    (target, duration, easeName, isCurrent) =>
      runFrameTween(
        target,
        duration,
        easeName,
        isCurrent,
        frameRef,
        updateFrame,
        mounted,
      ),
    [updateFrame],
  );

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  return { frame, animateTo, mounted };
}
