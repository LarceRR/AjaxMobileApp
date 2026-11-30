export type CatPose = {
  earLx: number;
  earLy: number;
  earRx: number;
  earRy: number;
  eyeLh: number;
  eyeRh: number;
  eyeW: number;
  eyeY: number;
  eyeBend: number;
  eyeLrot: number;
  eyeRrot: number;
  lookX: number;
  lookY: number;
  rot: number;
  dy: number;
  sx: number;
  sy: number;
  vein: number;
};

export type CatFrame = CatPose & {
  jumpX: number;
  jumpY: number;
  jumpScaleX: number;
  jumpScaleY: number;
  jumpRotation: number;
  earOffset: number;
  eyeScale: number;
  blink: number;
};

export type EasingName = 'io' | 'out' | 'in' | 'back' | 'bounce';

export type EmotionKeyframe = {
  to: Partial<CatPose>;
  duration: number;
  easing?: EasingName;
};

export type EmotionDefinition = {
  name: string;
  pose: Partial<CatPose>;
  still?: boolean;
  entryEase?: EasingName;
  loop: EmotionKeyframe[];
};
