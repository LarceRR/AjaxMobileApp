import { useCallback, useRef } from 'react';
import { emotions, type Emotion } from '../emotions';
import type { CatPose } from '../types';
import type { AnimateTo } from './useFrameAnimation';

const DEFAULT_POSE: CatPose = {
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
};

async function playEmotionLoop(
  animateTo: AnimateTo,
  emotion: Emotion,
  isCurrent: () => boolean,
) {
  const definition = emotions[emotion];
  while (isCurrent()) {
    for (const keyframe of definition.loop) {
      const completed = await animateTo(
        keyframe.to,
        keyframe.duration,
        keyframe.easing ?? 'io',
        isCurrent,
      );
      if (!completed) return;
    }
  }
}

async function playEmotion(
  animateTo: AnimateTo,
  emotion: Emotion,
  run: number,
  currentRun: { current: number },
  still: { current: boolean },
) {
  const definition = emotions[emotion];
  const isCurrent = () => run === currentRun.current;
  still.current = !!definition.still;
  const entered = await animateTo(
    { ...DEFAULT_POSE, ...definition.pose },
    480,
    definition.entryEase ?? 'bounce',
    isCurrent,
  );
  if (entered && definition.loop.length > 0) {
    await playEmotionLoop(animateTo, emotion, isCurrent);
  }
}

export function useEmotionAnimation(animateTo: AnimateTo) {
  const currentRun = useRef(0);
  const still = useRef(false);
  const setEmotion = useCallback(
    (emotion: Emotion) => {
      currentRun.current += 1;
      void playEmotion(animateTo, emotion, currentRun.current, currentRun, still);
    },
    [animateTo],
  );
  return { setEmotion, still };
}
