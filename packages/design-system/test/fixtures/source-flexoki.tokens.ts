/**
 * Covoiturage Bénin — shared design tokens.
 * Keep this file platform-neutral. CSS and native adapters consume these values.
 */

export const colors = {
  base: {
    paper: "#FFFCF0",
    ink: "#100F0F",
    blue: "#205EA6",
    selection: "#CECDC3",
    muted: "#B7B5AC",
    creamDark: "#F2EFE4",
    creamDeeper: "#E5E2D8",
    inkMuted: "#575653",
    inkSoft: "#878580",
    blueBright: "#4385BE",
    red: "#D14D41",
    orange: "#D0772B",
    yellow: "#D0A215",
    green: "#879A39",
    cyan: "#3AA99F",
    brown: "#683B15",
  },
  bg: "#FFFCF0",
  bgSubtle: "#F2EFE4",
  surface: "#FFFCF0",
  surfaceRaised: "#FFFFFF",
  surfaceMuted: "#E5E2D8",
  text: "#100F0F",
  textSecondary: "#403E3C",
  textMuted: "#575653",
  textDisabled: "#878580",
  border: "#D6D3C8",
  borderStrong: "#A8A59B",
  accent: "#205EA6",
  accentHover: "#17477F",
  accentPressed: "#12365F",
  accentSoft: "#E4EFFB",
  onAccent: "#FFFFFF",
  status: {
    success: { text: "#48631F", bg: "#E8EEDC", source: "#879A39" },
    warning: { text: "#805B00", bg: "#FFF0C2", source: "#D0A215" },
    danger: { text: "#A22E27", bg: "#FCE7E3", source: "#D14D41" },
    info: { text: "#205EA6", bg: "#E4EFFB", source: "#205EA6" },
    neutral: { text: "#403E3C", bg: "#F2EFE4" },
  },
} as const;

export const typography = {
  fontFamily: {
    heading: "Geist",
    body: "JetBrains Mono",
    fallbackHeading: "system-ui",
    fallbackBody: "monospace",
  },
  size: {
    caption: 12,
    label: 13,
    bodySmall: 14,
    body: 16,
    bodyLarge: 18,
    h6: 18,
    h5: 20,
    h4: 24,
    h3: 30,
    h2: 38,
    h1Min: 40,
    h1Max: 64,
    numericXL: 28,
  },
  lineHeight: {
    tight: 1.12,
    heading: 1.2,
    body: 1.6,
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
} as const;

export const layout = {
  containerMax: 1280,
  readingMax: 768,
  webGutterMin: 16,
  webGutterMax: 48,
  webBreakpointCompact: 640,
  webBreakpointTablet: 1024,
  webBreakpointWide: 1280,
  webGridGap: 24,
  mobileGutter: 16,
} as const;

export const shape = {
  radius: {
    none: 0,
    sm: 2,
    control: 4,
    md: 6,
    pill: 999,
  },
  borderWidth: 1,
} as const;

export const motion = {
  duration: {
    fast: 140,
    base: 220,
    reveal: 480,
    revealSlow: 600,
  },
  distance: {
    reveal: 18,
    revealSmall: 10,
  },
  stagger: 55,
  staggerMax: 280,
  viewportAmount: 0.18,
  viewportMargin: "0px 0px -8% 0px",
  easing: {
    standard: [0.22, 1, 0.36, 1] as const,
  },
} as const;

export type StatusTone = keyof typeof colors.status;
export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "quiet"
  | "danger"
  | "icon";
