import { colors } from "./source-inter.tokens";

export const mapPalette = {
  land: "#F7F7F3",
  water: "#E5EEF8",
  park: "#E9EEE6",
  road: "#FFFFFF",
  roadBorder: "#E0E4EA",
  arterial: "#E2E7F0",
  label: "#626A75",
  route: colors.brandPrimary,
  routeOutline: "#FFFFFF",
  origin: colors.brandPrimary,
  destination: colors.textPrimary,
  meetingPoint: "#A66A12",
  selectedHalo: colors.brandSoft,
} as const;

/**
 * Style de repli pour les configurations Google Maps qui utilisent l'ancien
 * tableau `styles` (Maps JavaScript API / react-native-maps `customMapStyle`).
 * En production multi-plateforme, privilégier un style cloud et des Map IDs.
 * Ne pas combiner ce tableau avec un style cloud sur la même carte.
 */
export const googleMapsFallbackStyle = [
  { elementType: "geometry", stylers: [{ color: mapPalette.land }] },
  { elementType: "labels.text.fill", stylers: [{ color: mapPalette.label }] },
  { elementType: "labels.text.stroke", stylers: [{ color: mapPalette.land }] },
  {
    featureType: "administrative",
    elementType: "geometry.stroke",
    stylers: [{ color: "#D9DEE5" }],
  },
  {
    featureType: "landscape",
    elementType: "geometry",
    stylers: [{ color: mapPalette.land }],
  },
  {
    featureType: "poi",
    elementType: "geometry",
    stylers: [{ color: mapPalette.park }],
  },
  {
    featureType: "poi",
    elementType: "labels.text.fill",
    stylers: [{ color: "#7A827C" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: mapPalette.road }],
  },
  {
    featureType: "road",
    elementType: "geometry.stroke",
    stylers: [{ color: mapPalette.roadBorder }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry",
    stylers: [{ color: mapPalette.arterial }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: mapPalette.water }],
  },
];
