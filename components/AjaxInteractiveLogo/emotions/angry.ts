import type { EmotionDefinition } from '../types';

const shakeLoop = [
  ...Array.from({ length: 8 }, (_, index) => ({
    to: { rot: index % 2 ? 2 : -2 },
    duration: 60,
  })),
  { to: { rot: 0 }, duration: 120 },
  { to: { vein: 1.3 }, duration: 350 },
  { to: { vein: 1 }, duration: 350 },
];

export const angryEmotion: EmotionDefinition = {
  name: 'Злость',
  pose: {
    eyeLh: 7.25,
    eyeRh: 7.25,
    eyeLrot: 20,
    eyeRrot: -20,
    eyeY: 43,
    lookY: 1,
    earLx: 3,
    earLy: -5,
    earRx: 100.9,
    earRy: -5,
    sy: 1.02,
    vein: 1,
  },
  loop: shakeLoop,
};
