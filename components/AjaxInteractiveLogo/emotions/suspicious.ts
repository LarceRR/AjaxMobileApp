import type { EmotionDefinition } from '../types';

export const suspiciousEmotion: EmotionDefinition = {
  name: 'Подозрение',
  pose: {},
  loop: [
    { to: { lookX: 5, sx: 1, sy: 1, rot: 0 }, duration: 850 },
    { to: { sx: 0.965, sy: 1.015, rot: 1.2 }, duration: 180 },
    { to: { lookX: -5, sx: 1, sy: 1, rot: 0 }, duration: 850 },
    { to: { sx: 0.965, sy: 1.015, rot: -1.2 }, duration: 180 },
  ],
};
