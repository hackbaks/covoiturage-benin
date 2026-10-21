import { colors } from './tokens';

/**
 * Palette cartographique claire et désaturée, dérivée des tokens (les routes et marqueurs ressortent, la géographie reste lisible).
 * Origine : spécification « Inter » ; recolorée sur la palette des maquettes Figma de l'étape 8.
 */
export const mapPalette = {
  land: '#F5EFEE',
  water: '#D8E2FF',
  park: '#DCEFDF',
  road: '#FFFFFF',
  roadBorder: colors.border,
  arterial: colors.surfaceMuted,
  label: colors.textMuted,
  labelStroke: '#F5EFEE',
  boundary: colors.border,
  poiLabel: '#5A5F6B',
  route: colors.accent,
  routeOutline: colors.bg,
  origin: colors.accent,
  destination: colors.text,
  meetingPoint: colors.accentWarm,
  selectedHalo: colors.accentSoft,
} as const;

/**
 * Style de repli pour l'ancien tableau `styles` de Google Maps (Maps JavaScript API, react-native-maps `customMapStyle`).
 * En production multi-plateforme, privilégier un style cloud avec des Map IDs ; ne pas combiner les deux sur une même carte.
 */
export const googleMapsFallbackStyle = [
  { elementType: 'geometry', stylers: [{ color: mapPalette.land }] },
  { elementType: 'labels.text.fill', stylers: [{ color: mapPalette.label }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: mapPalette.labelStroke }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: mapPalette.boundary }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: mapPalette.land }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: mapPalette.park }] },
  { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: mapPalette.poiLabel }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: mapPalette.road }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ color: mapPalette.roadBorder }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: mapPalette.arterial }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: mapPalette.water }] },
] as const;

/** États cartographiques à toujours prévoir (équivalent texte inclus). */
export const mapStates = ['loading', 'error', 'empty', 'locationDenied', 'locationUnavailable', 'lowNetwork'] as const;
export type MapState = (typeof mapStates)[number];
