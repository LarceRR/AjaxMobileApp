import type { EmotionDefinition } from '../types';

export const sadEmotion: EmotionDefinition = {
  name: 'Грусть',
  pose: {
    eyeLh: 7.25,
    eyeRh: 7.25,
    eyeLrot: -14,
    eyeRrot: 14,
    eyeY: 44,
    lookY: 3,
    earLx: -3,
    earLy: 12,
    earRx: 106.9,
    earRy: 12,
    dy: 2,
    sy: 0.97,
  },
  loop: [
    { to: { earLy: 14, earRy: 14, sy: 0.96 }, duration: 1300 },
    { to: { earLy: 10, earRy: 10, sy: 0.97 }, duration: 1300 },
  ],
};
