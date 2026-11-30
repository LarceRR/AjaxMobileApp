import type { EmotionDefinition } from '../types';

export const happyEmotion: EmotionDefinition = {
  name: 'Радость',
  pose: {
    eyeLh: 7,
    eyeRh: 7,
    eyeBend: 2.8,
    eyeLrot: 14,
    eyeRrot: -14,
    eyeY: 41.5,
    dy: -2,
  },
  loop: [
    { to: { rot: -7, dy: -5 }, duration: 650 },
    { to: { rot: 7, dy: -1 }, duration: 650 },
  ],
};
