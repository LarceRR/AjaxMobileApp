export type ThemeColors = {
  background: string;
  surface: string;
  surfaceAccent: string;

  border: string;
  borderAccent: string;

  primary: string;
  primaryMuted: string;

  // Semantic colors (independent from seed)
  info: string;
  warn: string;
  success: string;
  error: string;

  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textSubtle: string;

  textOnAccent: string;
  textOnAccentMuted: string;

  textOnInfo: string;
  textOnWarn: string;
  textOnSuccess: string;
  textOnError: string;

  iconMuted: string;
};

export type ThemeMode = 'light' | 'dark';

type RGB = {
  r: number;
  g: number;
  b: number;
};

type OKLCH = {
  l: number;
  c: number;
  h: number;
};

/** Lightness + chroma multiplier (relative to the seed's chroma). */
type Tone = {
  l: number;
  chromaScale: number;
};

/** A color that must keep a minimum contrast against a set of backgrounds. */
type ContrastTone = Tone & {
  minContrast: number;
};

type ContrastOptions = ContrastTone & {
  direction: 'lighter' | 'darker';
  backgrounds: readonly string[];
};

type SemanticKey = 'info' | 'warn' | 'success' | 'error';

type SemanticColors = Record<SemanticKey, string> & {
  textOnInfo: string;
  textOnWarn: string;
  textOnSuccess: string;
  textOnError: string;
};

type PaletteSpec = {
  /** Direction in which text moves to gain contrast. */
  textDirection: 'lighter' | 'darker';

  background: Tone;
  surface: Tone;
  surfaceAccent: Tone;
  border: Tone;
  borderAccent: Tone;

  primary: Tone;
  primaryMuted: Tone;

  textPrimary: ContrastTone;
  textSecondary: ContrastTone;
  textMuted: ContrastTone;
  textSubtle: ContrastTone;
  iconMuted: ContrastTone;
};

// ============================================================
// CONFIGURATION
// ============================================================

const seedColor = '#808080';

const WHITE = '#FFFFFF';
const BLACK = '#000000';

// WCAG contrast thresholds
const WCAG_AAA = 7;
const WCAG_AA = 4.5;
const WCAG_UI = 3;

// Search settings for createContrastSafeColor
const CONTRAST_SEARCH_STEP = 0.005;
const CONTRAST_SEARCH_STEPS = 200;

// Binary search iterations (2^-24 precision is far below 1/255)
const BISECT_ITERATIONS = 24;

// Apple System Colors (standard contrast)
// Values are based on Apple's Human Interface Guidelines.
// These are reference values, not permanent platform guarantees.

export const appleColors: Record<ThemeMode, Record<SemanticKey, string>> = {
  light: {
    info: '#0088FF',
    warn: '#FF8D28',
    success: '#34C759',
    error: '#FF383C',
  },
  dark: {
    info: '#0091FF',
    warn: '#FF9230',
    success: '#30D158',
    error: '#FF4245',
  },
};

const paletteSpecs: Record<ThemeMode, PaletteSpec> = {
  light: {
    textDirection: 'darker',

    background: { l: 0.975, chromaScale: 0.10 },
    surface: { l: 0.995, chromaScale: 0.04 },
    surfaceAccent: { l: 0.920, chromaScale: 0.28 },
    border: { l: 0.900, chromaScale: 0.16 },
    borderAccent: { l: 0.830, chromaScale: 0.20 },

    primary: { l: 0.25, chromaScale: 0.90 },
    primaryMuted: { l: 0.48, chromaScale: 0.55 },

    textPrimary: { l: 0.18, chromaScale: 0.04, minContrast: WCAG_AAA },
    textSecondary: { l: 0.40, chromaScale: 0.05, minContrast: WCAG_AA },
    textMuted: { l: 0.53, chromaScale: 0.04, minContrast: WCAG_UI },
    textSubtle: { l: 0.63, chromaScale: 0.04, minContrast: WCAG_UI },
    iconMuted: { l: 0.55, chromaScale: 0.08, minContrast: WCAG_UI },
  },

  dark: {
    textDirection: 'lighter',

    background: { l: 0.075, chromaScale: 0.12 },
    surface: { l: 0.155, chromaScale: 0.16 },
    surfaceAccent: { l: 0.225, chromaScale: 0.24 },
    border: { l: 0.270, chromaScale: 0.16 },
    borderAccent: { l: 0.340, chromaScale: 0.20 },

    primary: { l: 0.94, chromaScale: 0.90 },
    primaryMuted: { l: 0.78, chromaScale: 0.48 },

    textPrimary: { l: 0.96, chromaScale: 0.04, minContrast: WCAG_AAA },
    textSecondary: { l: 0.78, chromaScale: 0.05, minContrast: WCAG_AA },
    textMuted: { l: 0.64, chromaScale: 0.04, minContrast: WCAG_UI },
    textSubtle: { l: 0.54, chromaScale: 0.04, minContrast: WCAG_UI },
    iconMuted: { l: 0.65, chromaScale: 0.08, minContrast: WCAG_UI },
  },
};

// ============================================================
// UTILITIES
// ============================================================

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const toRadians = (degrees: number) =>
  (degrees * Math.PI) / 180;

const toDegrees = (radians: number) =>
  (radians * 180) / Math.PI;

// ============================================================
// HEX <-> RGB
// ============================================================

/** Returns RGB channels normalized to the 0..1 range. */
const hexToRgb = (hex: string): RGB => {
  let value = hex.trim().replace(/^#/, '');

  if (/^[0-9a-fA-F]{3}$/.test(value)) {
    value = value
      .split('')
      .map((char) => char + char)
      .join('');
  }

  if (!/^[0-9a-fA-F]{6}$/.test(value)) {
    throw new Error(`Invalid HEX color: ${hex}`);
  }

  const number = Number.parseInt(value, 16);

  return {
    r: ((number >> 16) & 255) / 255,
    g: ((number >> 8) & 255) / 255,
    b: (number & 255) / 255,
  };
};

const rgbToHex = ({ r, g, b }: RGB): string => {
  const channel = (value: number) =>
    Math.round(clamp(value, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');

  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
};

// ============================================================
// SRGB <-> LINEAR RGB
// ============================================================

const srgbToLinear = (value: number): number =>
  value <= 0.04045
    ? value / 12.92
    : Math.pow((value + 0.055) / 1.055, 2.4);

const linearToSrgb = (value: number): number =>
  value <= 0.0031308
    ? value * 12.92
    : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;

const rgbToLinear = (rgb: RGB): RGB => ({
  r: srgbToLinear(rgb.r),
  g: srgbToLinear(rgb.g),
  b: srgbToLinear(rgb.b),
});

const linearToRgb = (rgb: RGB): RGB => ({
  r: linearToSrgb(rgb.r),
  g: linearToSrgb(rgb.g),
  b: linearToSrgb(rgb.b),
});

// ============================================================
// RGB -> OKLCH
// ============================================================

const rgbToOklch = (rgb: RGB): OKLCH => {
  const { r, g, b } = rgbToLinear(rgb);

  const l = Math.cbrt(
    0.4122214708 * r +
    0.5363325363 * g +
    0.0514459929 * b
  );

  const m = Math.cbrt(
    0.2119034982 * r +
    0.6806995451 * g +
    0.1073969566 * b
  );

  const s = Math.cbrt(
    0.0883024619 * r +
    0.2817188376 * g +
    0.6299787005 * b
  );

  const L =
    0.2104542553 * l +
    0.7936177850 * m -
    0.0040720468 * s;

  const a =
    1.9779984951 * l -
    2.4285922050 * m +
    0.4505937099 * s;

  const bb =
    0.0259040371 * l +
    0.7827717662 * m -
    0.8086757660 * s;

  const c = Math.sqrt(a * a + bb * bb);

  // Hue is meaningless for achromatic colors, so fall back to 0.
  const h =
    c < 0.00001
      ? 0
      : (toDegrees(Math.atan2(bb, a)) + 360) % 360;

  return { l: L, c, h };
};

// ============================================================
// OKLCH -> LINEAR RGB
// ============================================================

const oklchToLinearRgb = ({ l, c, h }: OKLCH): RGB => {
  const angle = toRadians(h);

  const a = c * Math.cos(angle);
  const b = c * Math.sin(angle);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.2914855480 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  return {
    r:
      4.0767416621 * l3 -
      3.3077115913 * m3 +
      0.2309699292 * s3,

    g:
      -1.2684380046 * l3 +
      2.6097574011 * m3 -
      0.3413193965 * s3,

    b:
      -0.0041960863 * l3 -
      0.7034186147 * m3 +
      1.7076147010 * s3,
  };
};

// ============================================================
// GAMUT MAPPING (OKLCH -> SRGB)
// ============================================================

const GAMUT_EPSILON = 0.000001;

const isInGamut = (rgb: RGB): boolean =>
  rgb.r >= -GAMUT_EPSILON && rgb.r <= 1 + GAMUT_EPSILON &&
  rgb.g >= -GAMUT_EPSILON && rgb.g <= 1 + GAMUT_EPSILON &&
  rgb.b >= -GAMUT_EPSILON && rgb.b <= 1 + GAMUT_EPSILON;

/**
 * Converts OKLCH to HEX. Out-of-gamut colors are mapped by reducing
 * chroma (keeping lightness and hue) via binary search.
 */
const oklchToHex = (color: OKLCH): string => {
  const l = clamp(color.l, 0, 1);
  const c = Math.max(0, color.c);
  const h = color.h;

  let rgb = oklchToLinearRgb({ l, c, h });

  if (!isInGamut(rgb)) {
    let low = 0;
    let high = c;

    for (let i = 0; i < BISECT_ITERATIONS; i++) {
      const mid = (low + high) / 2;

      if (isInGamut(oklchToLinearRgb({ l, c: mid, h }))) {
        low = mid;
      } else {
        high = mid;
      }
    }

    rgb = oklchToLinearRgb({ l, c: low, h });
  }

  return rgbToHex(
    linearToRgb({
      r: clamp(rgb.r, 0, 1),
      g: clamp(rgb.g, 0, 1),
      b: clamp(rgb.b, 0, 1),
    })
  );
};

// ============================================================
// WCAG CONTRAST
// ============================================================

const getRelativeLuminance = (hex: string): number => {
  const rgb = hexToRgb(hex);

  return (
    0.2126 * srgbToLinear(rgb.r) +
    0.7152 * srgbToLinear(rgb.g) +
    0.0722 * srgbToLinear(rgb.b)
  );
};

const getContrastRatio = (
  foreground: string,
  background: string
): number => {
  const l1 = getRelativeLuminance(foreground);
  const l2 = getRelativeLuminance(background);

  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  return (lighter + 0.05) / (darker + 0.05);
};

/** Lowest contrast of `foreground` across all `backgrounds`. */
const getMinContrast = (
  foreground: string,
  backgrounds: readonly string[]
): number =>
  Math.min(
    ...backgrounds.map((background) =>
      getContrastRatio(foreground, background)
    )
  );

// ============================================================
// AUTOMATIC TEXT CONTRAST
// ============================================================

const getBestContrastText = (background: string): string =>
  getContrastRatio(WHITE, background) >= getContrastRatio(BLACK, background)
    ? WHITE
    : BLACK;

const mixRgb = (
  color1: string,
  color2: string,
  amount: number
): string => {
  const a = hexToRgb(color1);
  const b = hexToRgb(color2);

  return rgbToHex({
    r: a.r + (b.r - a.r) * amount,
    g: a.g + (b.g - a.g) * amount,
    b: a.b + (b.b - a.b) * amount,
  });
};

/**
 * Finds the color closest to `background` (on the line towards the best
 * black/white text color) that still reaches `minContrast`.
 */
const getMutedContrastText = (
  background: string,
  minContrast = WCAG_AA
): string => {
  const target = getBestContrastText(background);

  let low = 0;
  let high = 1;

  for (let i = 0; i < BISECT_ITERATIONS; i++) {
    const mid = (low + high) / 2;
    const candidate = mixRgb(background, target, mid);

    if (getContrastRatio(candidate, background) >= minContrast) {
      high = mid;
    } else {
      low = mid;
    }
  }

  return mixRgb(background, target, high);
};

// ============================================================
// CONTRAST-SAFE PALETTE COLORS
// ============================================================

/**
 * Starts at `startL` and moves lightness step by step until the color
 * reaches `minContrast` on every background. Falls back to black/white.
 */
const createContrastSafeColor = (
  seed: OKLCH,
  options: ContrastOptions
): string => {
  const sign = options.direction === 'lighter' ? 1 : -1;

  for (let i = 0; i <= CONTRAST_SEARCH_STEPS; i++) {
    const candidate = oklchToHex({
      l: clamp(options.l + sign * i * CONTRAST_SEARCH_STEP, 0, 1),
      c: seed.c * options.chromaScale,
      h: seed.h,
    });

    if (getMinContrast(candidate, options.backgrounds) >= options.minContrast) {
      return candidate;
    }
  }

  const whiteMin = getMinContrast(WHITE, options.backgrounds);
  const blackMin = getMinContrast(BLACK, options.backgrounds);

  return whiteMin >= blackMin ? WHITE : BLACK;
};

// ============================================================
// SEMANTIC COLOR GENERATOR
// ============================================================

const createSemanticColors = (mode: ThemeMode): SemanticColors => {
  const colors = appleColors[mode];

  return {
    ...colors,

    // Text colors automatically adapt to each semantic fill.
    textOnInfo: getBestContrastText(colors.info),
    textOnWarn: getBestContrastText(colors.warn),
    textOnSuccess: getBestContrastText(colors.success),
    textOnError: getBestContrastText(colors.error),
  };
};

// ============================================================
// THEME GENERATOR
// ============================================================

const createTheme = (seed: OKLCH, mode: ThemeMode): ThemeColors => {
  const spec = paletteSpecs[mode];

  const color = ({ l, chromaScale }: Tone): string =>
    oklchToHex({ l, c: seed.c * chromaScale, h: seed.h });

  // Surfaces

  const background = color(spec.background);
  const surface = color(spec.surface);
  const surfaceAccent = color(spec.surfaceAccent);
  const primary = color(spec.primary);

  // Text must be readable on all three surfaces.
  const textBackgrounds = [background, surface, surfaceAccent];

  const contrastColor = (tone: ContrastTone): string =>
    createContrastSafeColor(seed, {
      ...tone,
      direction: spec.textDirection,
      backgrounds: textBackgrounds,
    });

  return {
    background,
    surface,
    surfaceAccent,

    border: color(spec.border),
    borderAccent: color(spec.borderAccent),

    primary,
    primaryMuted: color(spec.primaryMuted),

    ...createSemanticColors(mode),

    textPrimary: contrastColor(spec.textPrimary),
    textSecondary: contrastColor(spec.textSecondary),
    textMuted: contrastColor(spec.textMuted),
    textSubtle: contrastColor(spec.textSubtle),

    textOnAccent: getBestContrastText(primary),
    textOnAccentMuted: getMutedContrastText(primary),

    iconMuted: contrastColor(spec.iconMuted),
  };
};

export const createThemes = (
  seedHex: string
): Record<ThemeMode, ThemeColors> => {
  const seed = rgbToOklch(hexToRgb(seedHex));

  return {
    light: createTheme(seed, 'light'),
    dark: createTheme(seed, 'dark'),
  };
};

// ============================================================
// EXPORTS
// ============================================================

const generatedThemes = createThemes(seedColor);

export const themes: Record<ThemeMode, ThemeColors> = {
  light: generatedThemes.light,
  dark: {
    background: '#010101',
    surface: '#0C0C0C',
    surfaceAccent: '#1C1C1C',
    border: '#262626',
    borderAccent: '#383838',
    primary: '#FFFFFF',
    primaryMuted: '#B7B7B7',
    textPrimary: '#F2F2F2',
    textSecondary: '#B7B7B7',
    textMuted: '#8C8C8C',
    textSubtle: '#6F6F6F',
    textOnAccent: '#000000',
    textOnAccentMuted: '#333333',
    iconMuted: '#8F8F8F',
    info: '#0091FF',
    warn: '#FF9230',
    success: '#30D158',
    error: '#FF4245',
    textOnInfo: '#FFFFFF',
    textOnWarn: '#000000',
    textOnSuccess: '#000000',
    textOnError: '#000000',
  },
};