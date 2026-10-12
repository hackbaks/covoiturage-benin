export const colors = {
  canvas: "#FAF9F6",
  surface: "#FFFFFF",
  surfaceSubtle: "#F2F1EC",
  surfaceSunken: "#ECEAE4",
  textPrimary: "#191D24",
  textSecondary: "#5B626D",
  textTertiary: "#747C87",
  border: "#E0E3E8",
  borderStrong: "#BAC1CC",
  brandPrimary: "#2B55D4",
  brandHover: "#2247B9",
  brandPressed: "#1B3995",
  brandSoft: "#E9EEFF",
  onBrand: "#FFFFFF",
  success: "#176B43",
  successSoft: "#E7F4EC",
  warning: "#925A08",
  warningSoft: "#FFF3D9",
  danger: "#B42332",
  dangerSoft: "#FCEBED",
  info: "#2455BD",
  infoSoft: "#EAF0FC",
  focusRing: "#315EDC",
  overlay: "rgba(25, 29, 36, 0.42)",
} as const;

export const typography = {
  fontFamily: {
    sans: '"Inter", "SF Pro Display", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    mono: '"JetBrains Mono", "SFMono-Regular", Consolas, monospace',
  },
  fontSize: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    "2xl": 24,
    "3xl": 28,
    "4xl": 32,
    "5xl": 40,
    "6xl": 48,
    display: 64,
  },
  lineHeight: {
    tight: 1.08,
    heading: 1.16,
    subheading: 1.24,
    body: 1.5,
    relaxed: 1.55,
  },
  weight: {
    regular: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
  },
} as const;

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
  24: 96,
  30: 120,
} as const;

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const controlSize = {
  minTapTarget: 44,
  buttonSm: 36,
  buttonMd: 44,
  buttonLg: 48,
  inputMd: 48,
  inputLg: 52,
} as const;

export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  xxl: 1536,
} as const;

export const zIndex = {
  base: 0,
  sticky: 10,
  header: 20,
  mapControls: 25,
  dropdown: 30,
  overlay: 40,
  dialog: 50,
  toast: 60,
  emergency: 70,
} as const;

export type ColorToken = keyof typeof colors;
export type SpacingToken = keyof typeof spacing;
