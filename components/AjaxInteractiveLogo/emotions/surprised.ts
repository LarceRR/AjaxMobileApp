import type { EmotionDefinition } from '../types';

export const surprisedEmotion: EmotionDefinition = {
  name: 'Удивление',
  pose: {
    eyeLh: 34,
    eyeRh: 34,
    eyeW: 15,
    eyeY: 41,
    earLx: -2,
    earLy: -6,
    earRx: 105.9,
    earRy: -6,
    sy: 1.04,
    sx: 0.98,
    dy: -3,
  },
  loop: [
    { to: { earLy: -4, earRy: -4, lookX: -2 }, duration: 500 },
    { to: { earLy: -6, earRy: -6, lookX: 2 }, duration: 500 },
  ],
};
