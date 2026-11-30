import { useEffect } from 'react';
import type { Emotion } from './emotions';
import { useBlinkAnimation } from './animation/useBlinkAnimation';
import { useEmotionAnimation } from './animation/useEmotionAnimation';
import { useFrameAnimation } from './animation/useFrameAnimation';
import { useJumpAnimation } from './animation/useJumpAnimation';

export function useCatAnimation(
  initialEmotion: Emotion,
  reducedMotion: boolean,
) {
  const { frame, animateTo, mounted } = useFrameAnimation();
  const { setEmotion, still } = useEmotionAnimation(animateTo);
  const jump = useJumpAnimation(animateTo);
  useBlinkAnimation(animateTo, still, mounted, reducedMotion);

  useEffect(() => {
    setEmotion(initialEmotion);
  }, [initialEmotion, setEmotion]);

  return { frame, setEmotion, jump };
}
