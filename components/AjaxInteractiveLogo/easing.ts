import type { EasingName } from './types';

export const easing: Record<EasingName, (progress: number) => number> = {
  io: (progress) =>
    progress < 0.5
      ? 4 * progress ** 3
      : 1 - Math.pow(-2 * progress + 2, 3) / 2,
  out: (progress) => 1 - Math.pow(1 - progress, 3),
  in: (progress) => progress ** 3,
  back: (progress) => {
    const constant = 1.9;
    return (
      1 +
      (constant + 1) * Math.pow(progress - 1, 3) +
      constant * Math.pow(progress - 1, 2)
    );
  },
  bounce: (progress) =>
    1 - Math.exp(-6.5 * progress) * Math.cos(progress * Math.PI * 2.5),
};
