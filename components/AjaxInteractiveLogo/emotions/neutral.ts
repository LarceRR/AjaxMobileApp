import type { EmotionDefinition } from '../types';

export const neutralEmotion: EmotionDefinition = {
  name: 'Спокойный',
  pose: {},
  loop: [
    { to: { dy: -3 }, duration: 1500 },
    { to: { dy: 0 }, duration: 1500 },
  ],
};
