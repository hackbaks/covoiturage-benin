import { useColorScheme } from 'react-native';

export interface Theme {
  dark: boolean;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  primary: string;
  onPrimary: string;
  danger: string;
  warn: string;
  good: string;
  focus: string;
}

const light: Theme = {
  dark: false,
  bg: '#f6f7f9',
  surface: '#ffffff',
  text: '#16202a',
  muted: '#5b6875',
  border: '#dfe3e8',
  primary: '#0b7a4b',
  onPrimary: '#ffffff',
  danger: '#b42318',
  warn: '#9a6700',
  good: '#0b7a4b',
  focus: '#1d6fdc',
};

const dark: Theme = {
  dark: true,
  bg: '#0f1419',
  surface: '#182028',
  text: '#e8edf2',
  muted: '#9aa7b4',
  border: '#2b3641',
  primary: '#2fb67b',
  onPrimary: '#06130d',
  danger: '#ff7b6e',
  warn: '#e3b341',
  good: '#2fb67b',
  focus: '#6aa8ff',
};

export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = 12;
/** Zone tactile minimale recommandée (48 dp) : l'application est utilisée en marchant, souvent d'une main. */
export const MIN_TOUCH = 48;
