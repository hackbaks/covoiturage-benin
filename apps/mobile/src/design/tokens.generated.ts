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
    "brown": "#683B15",
    "rose": "#FDF8F7",
    "navy": "#004686",
    "brick": "#A14000",
    "brickSoft": "#FFDBCC",
    "brickInk": "#351000",
    "brickVivid": "#FF8445",
    "error": "#BA1A1A",
    "errorSoft": "#FFDAD6",
    "errorInk": "#93000A"
  },
  "bg": "#FDF8F7",
  "bgSubtle": "#F7F2F2",
  "surface": "#F2EDEC",
  "surfaceRaised": "#FFFFFF",
  "surfaceMuted": "#ECE7E6",
  "surfaceInverse": "#313030",
  "text": "#1C1B1B",
  "textSecondary": "#424751",
  "textMuted": "#424751",
  "textDisabled": "#727783",
  "textOnInverse": "#F4EFEF",
  "border": "#C2C6D3",
  "borderStrong": "#A3A7B4",
  "borderControl": "#727783",
  "accent": "#004686",
  "accentHover": "#003A73",
  "accentPressed": "#002A57",
  "accentSoft": "#D8E2FF",
  "onAccent": "#FFFFFF",
  "accentWarm": "#A14000",
  "accentWarmSoft": "#FFDBCC",
  "onAccentWarmSoft": "#351000",
  "accentWarmVivid": "#FF8445",
  "error": "#BA1A1A",
  "errorSoft": "#FFDAD6",
  "onErrorSoft": "#93000A",
  "onError": "#FFFFFF",
  "focusRing": "#004686",
  "overlay": "rgba(28, 27, 27, 0.42)",
  "status": {
    "success": {
      "text": "#1B5E32",
      "bg": "#D7F0DC",
      "source": "#2E7D32"
    },
    "warning": {
      "text": "#7D3200",
      "bg": "#FFDBCC",
      "source": "#A14000"
    },
    "danger": {
      "text": "#93000A",
      "bg": "#FFDAD6",
      "source": "#BA1A1A"
    },
    "info": {
      "text": "#004686",
      "bg": "#D8E2FF",
      "source": "#004686"
    },
    "neutral": {
      "text": "#424751",
      "bg": "#ECE7E6",
      "source": "#727783"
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
  "brown": "#683B15",
  "rose": "#FDF8F7",
  "navy": "#004686",
  "brick": "#A14000",
  "brickSoft": "#FFDBCC",
  "brickInk": "#351000",
  "brickVivid": "#FF8445",
  "error": "#BA1A1A",
  "errorSoft": "#FFDAD6",
  "errorInk": "#93000A"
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
  "body": "SourceSerif4_400Regular",
  "bodyMedium": "SourceSerif4_500Medium",
  "bodyBold": "SourceSerif4_700Bold",
  "reading": "SourceSerif4_400Regular",
  "numeric": "Geist_500Medium",
  "eyebrow": "Geist_600SemiBold",
  "mono": "JetBrainsMono_400Regular",
  "monoMedium": "JetBrainsMono_500Medium",
  "monoBold": "JetBrainsMono_700Bold",
  "fallbackHeading": "System",
  "fallbackBody": "monospace",
  "fallbackSerif": "serif",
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
    "eyebrow": 11,
    "eyebrowMin": 10,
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
  "land": "#F5EFEE",
  "water": "#D8E2FF",
  "park": "#DCEFDF",
  "road": "#FFFFFF",
  "roadBorder": "#C2C6D3",
  "arterial": "#ECE7E6",
  "label": "#424751",
  "labelStroke": "#F5EFEE",
  "boundary": "#C2C6D3",
  "poiLabel": "#5A5F6B",
  "route": "#004686",
  "routeOutline": "#FDF8F7",
  "origin": "#004686",
  "destination": "#1C1B1B",
  "meetingPoint": "#A14000",
  "selectedHalo": "#D8E2FF"
} as const;

export const googleMapsFallbackStyle = [
  {
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#F5EFEE"
      }
    ]
  },
  {
    "elementType": "labels.text.fill",
    "stylers": [
      {
        "color": "#424751"
      }
    ]
  },
  {
    "elementType": "labels.text.stroke",
    "stylers": [
      {
        "color": "#F5EFEE"
      }
    ]
  },
  {
    "featureType": "administrative",
    "elementType": "geometry.stroke",
    "stylers": [
      {
        "color": "#C2C6D3"
      }
    ]
  },
  {
    "featureType": "landscape",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#F5EFEE"
      }
    ]
  },
  {
    "featureType": "poi",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#DCEFDF"
      }
    ]
  },
  {
    "featureType": "poi",
    "elementType": "labels.text.fill",
    "stylers": [
      {
        "color": "#5A5F6B"
      }
    ]
  },
  {
    "featureType": "road",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#FFFFFF"
      }
    ]
  },
  {
    "featureType": "road",
    "elementType": "geometry.stroke",
    "stylers": [
      {
        "color": "#C2C6D3"
      }
    ]
  },
  {
    "featureType": "road.highway",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#ECE7E6"
      }
    ]
  },
  {
    "featureType": "water",
    "elementType": "geometry",
    "stylers": [
      {
        "color": "#D8E2FF"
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
  "bg": "#FDF8F7",
  "surface": "#F2EDEC",
  "text": "#1C1B1B",
  "muted": "#424751",
  "border": "#C2C6D3",
  "primary": "#004686",
  "onPrimary": "#FFFFFF",
  "danger": "#BA1A1A",
  "warn": "#7D3200",
  "good": "#1B5E32",
  "focus": "#004686",
  "bgSubtle": "#F7F2F2",
  "surfaceRaised": "#FFFFFF",
  "surfaceMuted": "#ECE7E6",
  "textSecondary": "#424751",
  "textDisabled": "#727783",
  "borderStrong": "#A3A7B4",
  "borderControl": "#727783",
  "accentSoft": "#D8E2FF",
  "accentHover": "#003A73",
  "accentPressed": "#002A57",
  "accentWarm": "#A14000",
  "accentWarmSoft": "#FFDBCC",
  "onAccentWarmSoft": "#351000",
  "accentWarmVivid": "#FF8445",
  "error": "#BA1A1A",
  "errorSoft": "#FFDAD6",
  "onErrorSoft": "#93000A",
  "onError": "#FFFFFF",
  "surfaceInverse": "#313030",
  "textOnInverse": "#F4EFEF",
  "overlay": "rgba(28, 27, 27, 0.42)",
  "status": {
    "success": {
      "text": "#1B5E32",
      "bg": "#D7F0DC",
      "source": "#2E7D32"
    },
    "warning": {
      "text": "#7D3200",
      "bg": "#FFDBCC",
      "source": "#A14000"
    },
    "danger": {
      "text": "#93000A",
      "bg": "#FFDAD6",
      "source": "#BA1A1A"
    },
    "info": {
      "text": "#004686",
      "bg": "#D8E2FF",
      "source": "#004686"
    },
    "neutral": {
      "text": "#424751",
      "bg": "#ECE7E6",
      "source": "#727783"
    }
  }
} as const;

export const headerShadow = {
  "shadowColor": "#1C1B1B",
  "shadowOffset": {
    "width": 0,
    "height": 1
  },
  "shadowOpacity": 0.06,
  "shadowRadius": 3,
  "elevation": 1
} as const;

export const typographyEyebrow = {
  "size": 11,
  "lineHeight": 1.3,
  "weight": "600",
  "letterSpacing": "0.08em",
  "textTransform": "uppercase"
} as const;

export const fontFamiliesLoaded = {
  "heading": "Geist_600SemiBold",
  "headingBold": "Geist_700Bold",
  "body": "SourceSerif4_400Regular",
  "bodyMedium": "SourceSerif4_500Medium",
  "bodyBold": "SourceSerif4_700Bold",
  "reading": "SourceSerif4_400Regular",
  "numeric": "Geist_500Medium",
  "eyebrow": "Geist_600SemiBold",
  "mono": "JetBrainsMono_400Regular"
} as const;
