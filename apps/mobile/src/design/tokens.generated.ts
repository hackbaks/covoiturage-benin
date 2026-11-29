/* GÉNÉRÉ par packages/design-system/scripts/sync-mobile.mjs — ne pas modifier à la main.
 * Pour changer une valeur : modifier packages/design-system/src, puis lancer `pnpm --filter @covoiturage/design-system sync:mobile`. */

export const colors = {
  "base": {
    "paper": "#FFFCF0",
    "ink": "#100F0F",
    "blue": "#205EA6",
    "selection": "#CECDC3",
    "muted": "#B7B5AC",
    "creamDark": "#F2EFE4",
    "creamDeeper": "#E5E2D8",
    "inkMuted": "#575653",
    "inkSoft": "#878580",
    "blueBright": "#4385BE",
    "red": "#D14D41",
    "orange": "#D0772B",
    "orangeDeep": "#BC5215",
    "yellow": "#D0A215",
    "green": "#879A39",
    "cyan": "#3AA99F",
    "brown": "#683B15"
  },
  "bg": "#FFFFFF",
  "bgSubtle": "#F5F7FA",
  "surface": "#FFFFFF",
  "surfaceRaised": "#FFFFFF",
  "surfaceMuted": "#E9EEF5",
  "surfaceInverse": "#0B1B33",
  "text": "#0B1B33",
  "textSecondary": "#33445C",
  "textMuted": "#5B6B82",
  "textDisabled": "#8A97AB",
  "textOnInverse": "#FFFFFF",
  "border": "#E3E8EF",
  "borderStrong": "#B8C2D1",
  "borderControl": "#7A8AA0",
  "accent": "#1647C0",
  "accentHover": "#113A9F",
  "accentPressed": "#0D2E80",
  "accentSoft": "#EAF0FF",
  "onAccent": "#FFFFFF",
  "accentWarm": "#B45309",
  "focusRing": "#1647C0",
  "overlay": "rgba(11, 27, 51, 0.42)",
  "status": {
    "success": {
      "text": "#137A3A",
      "bg": "#E6F6EC",
      "source": "#16A34A"
    },
    "warning": {
      "text": "#8A5100",
      "bg": "#FFF4DB",
      "source": "#D97706"
    },
    "danger": {
      "text": "#B42318",
      "bg": "#FEECEA",
      "source": "#DC2626"
    },
    "info": {
      "text": "#1647C0",
      "bg": "#EAF0FF",
      "source": "#1647C0"
    },
    "neutral": {
      "text": "#33445C",
      "bg": "#EEF1F6",
      "source": "#8A97AB"
    }
  }
} as const;

export const palette = {
  "paper": "#FFFCF0",
  "ink": "#100F0F",
  "blue": "#205EA6",
  "selection": "#CECDC3",
  "muted": "#B7B5AC",
  "creamDark": "#F2EFE4",
  "creamDeeper": "#E5E2D8",
  "inkMuted": "#575653",
  "inkSoft": "#878580",
  "blueBright": "#4385BE",
  "red": "#D14D41",
  "orange": "#D0772B",
  "orangeDeep": "#BC5215",
  "yellow": "#D0A215",
  "green": "#879A39",
  "cyan": "#3AA99F",
  "brown": "#683B15"
} as const;

export const spacing = {
  "0": 0,
  "1": 4,
  "2": 8,
  "3": 12,
  "4": 16,
  "5": 20,
  "6": 24,
  "8": 32,
  "10": 40,
  "12": 48,
  "16": 64,
  "20": 80,
  "24": 96,
  "30": 120,
  "32": 128
} as const;

export const radius = {
  "none": 0,
  "sm": 6,
  "control": 10,
  "md": 12,
  "card": 12,
  "lg": 16,
  "pill": 999
} as const;

export const controlSize = {
  "minTapTarget": 44,
  "nativeTapTarget": 48,
  "buttonSm": 36,
  "buttonMd": 44,
  "buttonLg": 48,
  "inputMd": 48,
  "inputLg": 52,
  "nativeButton": 52,
  "nativeInput": 52
} as const;

export const zIndex = {
  "base": 0,
  "sticky": 10,
  "header": 20,
  "mapControls": 25,
  "dropdown": 30,
  "overlay": 40,
  "dialog": 50,
  "toast": 60,
  "emergency": 70
} as const;

export const typographyNative = {
  "heading": "Inter_600SemiBold",
  "headingBold": "Inter_700Bold",
  "body": "Inter_400Regular",
  "bodyMedium": "Inter_500Medium",
  "bodyBold": "Inter_600SemiBold",
  "reading": "Inter_400Regular",
  "fallbackHeading": "System",
  "fallbackBody": "System",
  "size": {
    "caption": 12,
    "label": 13,
    "bodySmall": 14,
    "body": 16,
    "bodyLarge": 18,
    "h6": 18,
    "h5": 20,
    "h4": 24,
    "h3": 30,
    "h2": 38,
    "h1Min": 40,
    "h1Max": 64,
    "numericXL": 28,
    "displayLg": 52,
    "displayXl": 64
  },
  "mobile": {
    "screenTitle": 28,
    "sectionTitle": 22,
    "componentTitle": 18,
    "h1": 36,
    "h2": 32,
    "h3": 28,
    "body": 16,
    "secondary": 14,
    "fieldLabel": 14,
    "meta": 12
  },
  "lineHeight": {
    "tight": 1.12,
    "heading": 1.2,
    "subheading": 1.24,
    "body": 1.6,
    "relaxed": 1.55
  }
} as const;

export const motion = {
  "duration": {
    "instant": 0,
    "fast": 140,
    "base": 220,
    "normal": 220,
    "expand": 240,
    "revealSmall": 380,
    "reveal": 480,
    "revealSlow": 600
  },
  "distance": {
    "reveal": 18,
    "revealSmall": 10
  },
  "stagger": 55,
  "staggerMax": 280,
  "viewport": {
    "amount": 0.18,
    "margin": "0px 0px -8% 0px"
  },
  "easing": {
    "standard": "cubic-bezier(0.22, 1, 0.36, 1)",
    "standardPoints": [
      0.22,
      1,
      0.36,
      1
    ],
    "enter": "cubic-bezier(0.16, 1, 0.3, 1)",
    "exit": "cubic-bezier(0.4, 0, 1, 1)"
  },
  "press": {
    "scale": 0.985,
    "duration": 120
  }
} as const;

export const mapPalette = {
  "land": "#F7F4EA",
  "water": "#E4EFFB",
  "park": "#E8EEDC",
  "road": "#FFFCF0",
  "roadBorder": "#E3E8EF",
  "arterial": "#E9EEF5",
  "label": "#5B6B82",
  "labelStroke": "#F7F4EA",
  "boundary": "#E3E8EF",
  "poiLabel": "#6B6A63",
  "route": "#1647C0",
  "routeOutline": "#FFFFFF",
  "origin": "#1647C0",
  "destination": "#0B1B33",
  "meetingPoint": "#B45309",
  "selectedHalo": "#EAF0FF"
} as const;

export const googleMapsFallbackStyle = [
  {
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#F7F4EA"
      }
    ]
  },
  {
    "elementType": "labels.text.fill",
    "stylers": [
      {
        "color": "#5B6B82"
      }
    ]
  },
  {
    "elementType": "labels.text.stroke",
    "stylers": [
      {
        "color": "#F7F4EA"
      }
    ]
  },
  {
    "featureType": "administrative",
    "elementType": "geometry.stroke",
    "stylers": [
      {
        "color": "#E3E8EF"
      }
    ]
  },
  {
    "featureType": "landscape",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#F7F4EA"
      }
    ]
  },
  {
    "featureType": "poi",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#E8EEDC"
      }
    ]
  },
  {
    "featureType": "poi",
    "elementType": "labels.text.fill",
    "stylers": [
      {
        "color": "#6B6A63"
      }
    ]
  },
  {
    "featureType": "road",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#FFFCF0"
      }
    ]
  },
  {
    "featureType": "road",
    "elementType": "geometry.stroke",
    "stylers": [
      {
        "color": "#E3E8EF"
      }
    ]
  },
  {
    "featureType": "road.highway",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#E9EEF5"
      }
    ]
  },
  {
    "featureType": "water",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#E4EFFB"
      }
    ]
  }
] as const;

export const statusTone = {
  "verified": "success",
  "pending": "neutral",
  "expired": "warning",
  "reported": "warning",
  "blocked": "danger",
  "full": "info",
  "requested": "neutral",
  "confirmed": "success",
  "refused": "danger",
  "cancelled": "neutral",
  "completed": "info",
  "timedOut": "warning"
} as const;

export const statusLabel = {
  "verified": "Vérifié",
  "pending": "En attente",
  "expired": "Expiré",
  "reported": "Signalé",
  "blocked": "Bloqué",
  "full": "Complet",
  "requested": "Demandé",
  "confirmed": "Confirmé",
  "refused": "Refusé",
  "cancelled": "Annulé",
  "completed": "Terminé",
  "timedOut": "Sans réponse"
} as const;

export const lightTheme = {
  "dark": false,
  "bg": "#FFFFFF",
  "surface": "#FFFFFF",
  "text": "#0B1B33",
  "muted": "#5B6B82",
  "border": "#E3E8EF",
  "primary": "#1647C0",
  "onPrimary": "#FFFFFF",
  "danger": "#B42318",
  "warn": "#8A5100",
  "good": "#137A3A",
  "focus": "#1647C0",
  "bgSubtle": "#F5F7FA",
  "surfaceRaised": "#FFFFFF",
  "surfaceMuted": "#E9EEF5",
  "textSecondary": "#33445C",
  "textDisabled": "#8A97AB",
  "borderStrong": "#B8C2D1",
  "borderControl": "#7A8AA0",
  "accentSoft": "#EAF0FF",
  "accentHover": "#113A9F",
  "accentPressed": "#0D2E80",
  "accentWarm": "#B45309",
  "overlay": "rgba(11, 27, 51, 0.42)",
  "status": {
    "success": {
      "text": "#137A3A",
      "bg": "#E6F6EC",
      "source": "#16A34A"
    },
    "warning": {
      "text": "#8A5100",
      "bg": "#FFF4DB",
      "source": "#D97706"
    },
    "danger": {
      "text": "#B42318",
      "bg": "#FEECEA",
      "source": "#DC2626"
    },
    "info": {
      "text": "#1647C0",
      "bg": "#EAF0FF",
      "source": "#1647C0"
    },
    "neutral": {
      "text": "#33445C",
      "bg": "#EEF1F6",
      "source": "#8A97AB"
    }
  }
} as const;

export const fontFamiliesLoaded = {
  "heading": "Inter_600SemiBold",
  "headingBold": "Inter_700Bold",
  "body": "Inter_400Regular",
  "bodyMedium": "Inter_500Medium",
  "bodyBold": "Inter_600SemiBold",
  "reading": "Inter_400Regular"
} as const;
