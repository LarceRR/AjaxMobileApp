import type { EmotionDefinition } from '../types';

export const sleepyEmotion: EmotionDefinition = {
  name: 'Сон',
  still: true,
  pose: {
    eyeLh: 3,
    eyeRh: 3,
    eyeY: 48,
    earLx: -1,
    earLy: 17,
    earRx: 104.9,
    earRy: 17,
    dy: 3,
    sy: 0.96,
    rot: 4,
  },
  loop: [
    { to: { sy: 1, dy: 0, earLy: 15, earRy: 15 }, duration: 1700 },
    { to: { sy: 0.96, dy: 3, earLy: 18, earRy: 18 }, duration: 1700 },
  ],
};
