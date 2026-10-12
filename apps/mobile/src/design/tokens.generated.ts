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
  "bg": "#FFFCF0",
  "bgSubtle": "#F2EFE4",
  "surface": "#FFFCF0",
  "surfaceRaised": "#FFFFFF",
  "surfaceMuted": "#E5E2D8",
  "surfaceInverse": "#100F0F",
  "text": "#100F0F",
  "textSecondary": "#403E3C",
  "textMuted": "#575653",
  "textDisabled": "#878580",
  "textOnInverse": "#FFFCF0",
  "border": "#D6D3C8",
  "borderStrong": "#A8A59B",
  "borderControl": "#878580",
  "accent": "#205EA6",
  "accentHover": "#17477F",
  "accentPressed": "#12365F",
  "accentSoft": "#E4EFFB",
  "onAccent": "#FFFFFF",
  "accentWarm": "#BC5215",
  "focusRing": "#205EA6",
  "overlay": "rgba(16, 15, 15, 0.42)",
  "status": {
    "success": {
      "text": "#48631F",
      "bg": "#E8EEDC",
      "source": "#879A39"
    },
    "warning": {
      "text": "#805B00",
      "bg": "#FFF0C2",
      "source": "#D0A215"
    },
    "danger": {
      "text": "#A22E27",
      "bg": "#FCE7E3",
      "source": "#D14D41"
    },
    "info": {
      "text": "#205EA6",
      "bg": "#E4EFFB",
      "source": "#205EA6"
    },
    "neutral": {
      "text": "#403E3C",
      "bg": "#F2EFE4",
      "source": "#878580"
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
  "sm": 2,
  "control": 4,
  "md": 6,
  "lg": 8,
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
  "heading": "Geist_600SemiBold",
  "headingBold": "Geist_700Bold",
  "body": "JetBrainsMono_400Regular",
  "bodyMedium": "JetBrainsMono_500Medium",
  "bodyBold": "JetBrainsMono_700Bold",
  "reading": "Geist_400Regular",
  "fallbackHeading": "System",
  "fallbackBody": "monospace",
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
  "roadBorder": "#D6D3C8",
  "arterial": "#E5E2D8",
  "label": "#575653",
  "labelStroke": "#F7F4EA",
  "boundary": "#D6D3C8",
  "poiLabel": "#6B6A63",
  "route": "#205EA6",
  "routeOutline": "#FFFCF0",
  "origin": "#205EA6",
  "destination": "#100F0F",
  "meetingPoint": "#BC5215",
  "selectedHalo": "#E4EFFB"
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
        "color": "#575653"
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
        "color": "#D6D3C8"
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
        "color": "#D6D3C8"
      }
    ]
  },
  {
    "featureType": "road.highway",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#E5E2D8"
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
  "bg": "#FFFCF0",
  "surface": "#FFFCF0",
  "text": "#100F0F",
  "muted": "#575653",
  "border": "#D6D3C8",
  "primary": "#205EA6",
  "onPrimary": "#FFFFFF",
  "danger": "#A22E27",
  "warn": "#805B00",
  "good": "#48631F",
  "focus": "#205EA6",
  "bgSubtle": "#F2EFE4",
  "surfaceRaised": "#FFFFFF",
  "surfaceMuted": "#E5E2D8",
  "textSecondary": "#403E3C",
  "textDisabled": "#878580",
  "borderStrong": "#A8A59B",
  "borderControl": "#878580",
  "accentSoft": "#E4EFFB",
  "accentHover": "#17477F",
  "accentPressed": "#12365F",
  "accentWarm": "#BC5215",
  "overlay": "rgba(16, 15, 15, 0.42)",
  "status": {
    "success": {
      "text": "#48631F",
      "bg": "#E8EEDC",
      "source": "#879A39"
    },
    "warning": {
      "text": "#805B00",
      "bg": "#FFF0C2",
      "source": "#D0A215"
    },
    "danger": {
      "text": "#A22E27",
      "bg": "#FCE7E3",
      "source": "#D14D41"
    },
    "info": {
      "text": "#205EA6",
      "bg": "#E4EFFB",
      "source": "#205EA6"
    },
    "neutral": {
      "text": "#403E3C",
      "bg": "#F2EFE4",
      "source": "#878580"
    }
  }
} as const;

export const fontFamiliesLoaded = {
  "heading": "Geist_600SemiBold",
  "headingBold": "Geist_700Bold",
  "body": "JetBrainsMono_400Regular",
  "bodyMedium": "JetBrainsMono_500Medium",
  "bodyBold": "JetBrainsMono_700Bold",
  "reading": "Geist_400Regular"
} as const;
