import type { EmotionDefinition } from '../types';

const tremble = [
  { to: { rot: -1.5, lookX: -2 }, duration: 55 },
  { to: { rot: 1.5, lookX: 2 }, duration: 55 },
  { to: { rot: -1.5, lookX: -2 }, duration: 55 },
  { to: { rot: 1.5, lookX: 2 }, duration: 55 },
  { to: { rot: -1.5, lookX: -2 }, duration: 55 },
  { to: { rot: 1.5, lookX: 2 }, duration: 55 },
  { to: { rot: 0, lookX: 0 }, duration: 120 },
  { to: {}, duration: 600 },
];

export const fearEmotion: EmotionDefinition = {
  name: 'Страх',
  pose: {
    eyeLh: 38,
    eyeRh: 38,
    eyeW: 10,
    eyeLrot: 8,
    eyeRrot: -8,
    eyeY: 42,
    earLx: -8,
    earLy: 14,
    earRx: 111.9,
    earRy: 14,
    sy: 0.94,
    sx: 1.02,
    dy: 3,
  },
  loop: tremble,
};
