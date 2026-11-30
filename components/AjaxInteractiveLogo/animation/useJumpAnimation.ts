import { useCallback, useRef } from 'react';
import type { AnimateTo } from './useFrameAnimation';

const JUMP_STEPS: [number, number][] = [
  [-5, 50],
  [5, 80],
  [-4, 80],
  [3, 80],
  [-1.5, 70],
  [0, 70],
];

async function playJump(
  animateTo: AnimateTo,
  run: number,
  currentRun: { current: number },
) {
  for (const [jumpX, duration] of JUMP_STEPS) {
    const completed = await animateTo(
      { jumpX },
      duration,
      'io',
      () => run === currentRun.current,
    );
    if (!completed) return;
  }
}

export function useJumpAnimation(animateTo: AnimateTo) {
  const currentRun = useRef(0);
  return useCallback(() => {
    currentRun.current += 1;
    void playJump(animateTo, currentRun.current, currentRun);
  }, [animateTo]);
}
