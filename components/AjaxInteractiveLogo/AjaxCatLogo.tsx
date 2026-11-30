import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
  useColorScheme,
} from 'react-native';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useState,
  type ReactNode,
} from 'react';
import Svg, { G, Path } from 'react-native-svg';
import { emotions, type Emotion } from './emotions';
import { useCatAnimation } from './useCatAnimation';
import type { CatFrame } from './types';
import { appleColors } from '../../theme/colors';

const CENTER_X = 52;
const CENTER_Y = 46;
const BODY_PATH =
  'M101.981 51.9924 C101.981 79.6066 51.9814 91 51.9814 91 C51.9814 91 1.98137 79.6066 1.98137 51.9924 C1.98137 47.3145 2.62376 42.7867 3.82513 38.4924 C6.21591 29.9464 -4.17967 8.03202 1.98127 1.99235 C8.14346 -4.04856 30.8628 5.78584 39.4814 3.56758 C43.4766 2.53927 47.6651 1.99236 51.9814 1.99236 C56.2976 1.99236 60.4861 2.53927 64.4814 3.56758 C73.0999 5.78584 95.8191 -4.04855 101.981 1.99235 C108.142 8.03203 97.7468 29.9464 100.138 38.4924 C101.339 42.7867 101.981 47.3145 101.981 51.9924Z';

export type AjaxCatLogoHandle = {
  setEmotion: (emotion: Emotion) => void;
  jump: () => void;
};

export type AjaxCatLogoProps = {
  size?: number;
  initialEmotion?: Emotion;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

function rounded(value: number) {
  return Number(value.toFixed(3));
}

function getBodyPath(pose: CatFrame) {
  const a = pose.earLx - 1.98127;
  const b = pose.earLy + pose.earOffset - 1.99235;
  const c = pose.earRx - 101.981;
  const d = pose.earRy + pose.earOffset - 1.99235;
  return BODY_PATH.replace(
    'C6.21591 29.9464 -4.17967 8.03202 1.98127 1.99235 C8.14346 -4.04856 30.8628 5.78584',
    `C6.21591 29.9464 ${rounded(-4.17967 + a)} ${rounded(8.03202 + b)} ${rounded(1.98127 + a)} ${rounded(1.99235 + b)} C${rounded(8.14346 + a)} ${rounded(-4.04856 + b)} 30.8628 5.78584`,
  ).replace(
    'C73.0999 5.78584 95.8191 -4.04855 101.981 1.99235 C108.142 8.03203 97.7468 29.9464',
    `C73.0999 5.78584 ${rounded(95.8191 + c)} ${rounded(-4.04855 + d)} ${rounded(101.981 + c)} ${rounded(1.99235 + d)} C${rounded(108.142 + c)} ${rounded(8.03203 + d)} 97.7468 29.9464`,
  );
}

function getEyePath(
  x: number,
  centerY: number,
  height: number,
  bend: number,
  width: number,
) {
  const left = x - width / 2;
  const right = x + width / 2;
  const top = centerY - height / 2;
  const bottom = centerY + height / 2;
  const curve = Math.min(bend, height * 0.42);
  return `M ${left} ${top} L ${x} ${top - curve} L ${right} ${top} L ${right} ${bottom} L ${x} ${bottom - curve} L ${left} ${bottom} Z`;
}

function getEyeHeight(height: number, frame: CatFrame) {
  return Math.max(0.6, height * frame.eyeScale * (1 - frame.blink * 0.92));
}

function getCatTransform(frame: CatFrame) {
  return `translate(${CENTER_X + frame.jumpX} ${CENTER_Y + frame.dy + frame.jumpY}) rotate(${frame.rot + frame.jumpRotation}) scale(${frame.sx * frame.jumpScaleX} ${frame.sy * frame.jumpScaleY}) translate(${-CENTER_X} ${-CENTER_Y})`;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduced(enabled);
      })
      .catch((error: unknown) => {
        console.error('Unable to read reduced motion preference', error);
      });
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}

function CatBody({ frame, faceColor }: { frame: CatFrame; faceColor: string }) {
  return <Path d={getBodyPath(frame)} fill={faceColor} />;
}

function CatEye({
  frame,
  x,
  height,
  rotation,
  eyeColor,
}: {
  frame: CatFrame;
  x: number;
  height: number;
  rotation: number;
  eyeColor: string;
}) {
  const centerY = frame.eyeY + frame.lookY;
  const centerX = x + frame.lookX;
  return (
    <Path
      d={getEyePath(
        centerX,
        centerY,
        getEyeHeight(height, frame),
        frame.eyeBend,
        frame.eyeW,
      )}
      fill={eyeColor}
      transform={`rotate(${rotation} ${centerX} ${centerY})`}
    />
  );
}

function CatEyes({ frame, eyeColor }: { frame: CatFrame; eyeColor: string }) {
  return (
    <>
      <CatEye
        frame={frame}
        x={32}
        height={frame.eyeLh}
        rotation={frame.eyeLrot}
        eyeColor={eyeColor}
      />
      <CatEye
        frame={frame}
        x={71}
        height={frame.eyeRh}
        rotation={frame.eyeRrot}
        eyeColor={eyeColor}
      />
    </>
  );
}

function CatVein({
  frame,
  color,
}: {
  frame: CatFrame;
  color: string;
}) {
  return (
    <G
      fill="none"
      stroke={color}
      strokeWidth={2.4}
      strokeLinecap="round"
      transform={`translate(84 16) scale(${Math.max(frame.vein, 0.001)})`}
      opacity={Math.min(1, frame.vein * 2)}
    >
      <Path d="M2 -7Q2.5 -2.5 7 -2M-2 -7Q-2.5 -2.5 -7 -2M2 7Q2.5 2.5 7 2M-2 7Q-2.5 2.5 -7 2" />
    </G>
  );
}

function CatArtwork({
  frame,
  faceColor,
  eyeColor,
  veinColor,
}: {
  frame: CatFrame;
  faceColor: string;
  eyeColor: string;
  veinColor: string;
}) {
  return (
    <G transform={getCatTransform(frame)}>
      <CatBody frame={frame} faceColor={faceColor} />
      <CatEyes frame={frame} eyeColor={eyeColor} />
      <CatVein frame={frame} color={veinColor} />
    </G>
  );
}

type LogoVisualProps = {
  size: number;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  frame: CatFrame;
  faceColor: string;
  eyeColor: string;
  veinColor: string;
  press: () => void;
};

function LogoSurface({
  size,
  accessibilityLabel,
  style,
  press,
  children,
}: LogoVisualProps & { children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Котик подпрыгнет"
      onPress={press}
      style={[styles.container, { width: size, height: size }, style]}
    >
      {children}
    </Pressable>
  );
}

function LogoVisual(props: LogoVisualProps) {
  const { size, frame, faceColor, eyeColor, veinColor } = props;
  return (
    <LogoSurface {...props}>
      <Svg width={size} height={size} viewBox="-20 -15 144 116">
        <CatArtwork
          frame={frame}
          faceColor={faceColor}
          eyeColor={eyeColor}
          veinColor={veinColor}
        />
      </Svg>
    </LogoSurface>
  );
}

function useLogoController(initialEmotion: Emotion) {
  const colorScheme = useColorScheme();
  const mode = colorScheme === 'dark' ? 'dark' : 'light';
  const reducedMotion = useReducedMotion();
  const { frame, setEmotion, jump } = useCatAnimation(
    initialEmotion,
    reducedMotion,
  );
  return {
    frame,
    setEmotion,
    jump,
    faceColor: mode === 'dark' ? '#FFFFFF' : '#000000',
    eyeColor: mode === 'dark' ? '#000000' : '#FFFFFF',
    veinColor: appleColors[mode].error,
  };
}

export const AjaxCatLogo = forwardRef<AjaxCatLogoHandle, AjaxCatLogoProps>(
  function AjaxCatLogo(
    {
      size = 48,
      initialEmotion = 'neutral',
      accessibilityLabel = 'Котик Ajax. Нажмите, чтобы он подпрыгнул.',
      style,
    },
    ref,
  ) {
    const logo = useLogoController(initialEmotion);
    useImperativeHandle(
      ref,
      () => ({ setEmotion: logo.setEmotion, jump: logo.jump }),
      [logo.jump, logo.setEmotion],
    );
    return (
      <LogoVisual
        size={size}
        accessibilityLabel={accessibilityLabel}
        style={style}
        frame={logo.frame}
        faceColor={logo.faceColor}
        eyeColor={logo.eyeColor}
        veinColor={logo.veinColor}
        press={logo.jump}
      />
    );
  },
);

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

export { emotions };
export type { Emotion };
