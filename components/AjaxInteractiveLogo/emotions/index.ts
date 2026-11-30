import { angryEmotion } from './angry';
import { fearEmotion } from './fear';
import { happyEmotion } from './happy';
import { neutralEmotion } from './neutral';
import { sadEmotion } from './sad';
import { sleepyEmotion } from './sleepy';
import { suspiciousEmotion } from './suspicious';
import { surprisedEmotion } from './surprised';

export {
  angryEmotion,
  fearEmotion,
  happyEmotion,
  neutralEmotion,
  sadEmotion,
  sleepyEmotion,
  suspiciousEmotion,
  surprisedEmotion,
};

export const emotions = {
  neutral: neutralEmotion,
  happy: happyEmotion,
  sad: sadEmotion,
  angry: angryEmotion,
  suspicious: suspiciousEmotion,
  fear: fearEmotion,
  surprised: surprisedEmotion,
  sleepy: sleepyEmotion,
};

export type Emotion = keyof typeof emotions;
