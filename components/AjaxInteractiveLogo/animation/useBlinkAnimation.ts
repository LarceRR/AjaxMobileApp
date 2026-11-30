import { useEffect } from 'react';
import type { AnimateTo } from './useFrameAnimation';

export function useBlinkAnimation(
  animateTo: AnimateTo,
  still: { current: boolean },
  mounted: { current: boolean },
  reducedMotion: boolean,
) {
  useEffect(() => {
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timeout = setTimeout(async () => {
        if (!active) return;
        if (!reducedMotion && !still.current) {
          await animateTo({ blink: 1 }, 80, 'io', () => mounted.current);
          await animateTo({ blink: 0 }, 120, 'io', () => mounted.current);
        }
        if (active) schedule();
      }, 2200 + Math.random() * 3200);
    };
    schedule();
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [animateTo, mounted, reducedMotion, still]);
}
