/**
 * Contrats de composants partagés. Les noms, variantes et états sont communs au Web (DOM) et au mobile (React Native) ;
 * le rendu reste propre à chaque plateforme. Réunit les contrats des trois spécifications.
 */
import type { StatusTone } from './tokens';

/** Variantes de bouton : union des trois spécifications (`tertiary` = `quiet`, `destructive` = `danger`, `icon-only` = `icon`). */
export const buttonVariants = ['primary', 'secondary', 'outline', 'quiet', 'danger', 'icon'] as const;
export type ButtonVariant = (typeof buttonVariants)[number];
export const buttonVariantAliases = { tertiary: 'quiet', destructive: 'danger', 'icon-only': 'icon' } as const satisfies Record<string, ButtonVariant>;
export type ButtonSize = 'sm' | 'md' | 'lg';
export type ButtonState = 'default' | 'hover' | 'pressed' | 'loading' | 'disabled';

export type BadgeTone = StatusTone;
export type BadgeSize = 'sm' | 'md';

export type SurfaceKind = 'default' | 'subtle' | 'raised' | 'outlined';

export type TypographyRole = 'display' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'body' | 'bodySmall' | 'label' | 'caption' | 'mono' | 'numeric';

export const fieldComponents = ['TextField', 'SearchField', 'PhoneField', 'OTPInput', 'DateField', 'TimeField', 'DateTimeField', 'SelectField', 'NumberField', 'PassengerCountStepper', 'LocationAutocomplete', 'TextArea', 'Checkbox', 'RadioGroup', 'Switch'] as const;
export const domainComponents = ['RideCard', 'RouteSummary', 'DriverTrustSummary', 'VehicleSummary', 'SeatAvailability', 'MeetingPoint', 'FareBreakdown', 'MatchingExplanation', 'BookingStatus', 'RecurringSchedule', 'RatingSummary', 'ShareTrip', 'EmergencyAction'] as const;
export const mapComponents = ['MapCanvas', 'OriginMarker', 'DestinationMarker', 'MeetingPointMarker', 'RoutePolyline', 'MapSearchPanel', 'MapListToggle', 'MapStatus'] as const;
export const adminComponents = ['AdminSidebar', 'AdminTopbar', 'AdminPageHeader', 'MetricTile', 'DataTable', 'VerificationQueue', 'ModerationPanel', 'AuditLog'] as const;
export const structureComponents = ['WebHeader', 'MobileTabBar', 'PageHeader', 'Breadcrumbs', 'BottomSheet', 'Dialog', 'Toast', 'InlineAlert', 'SegmentedControl', 'Skeleton', 'Avatar', 'Divider', 'Icon', 'Link'] as const;

/** Règles transversales vérifiées par les revues et les tests de contrat. */
export const rules = {
  /** Un champ a toujours un libellé visible ; le placeholder ne le remplace jamais. */
  fieldLabelVisible: true,
  /** Un état n'est jamais porté par la couleur seule. */
  statusNeverColorOnly: true,
  /** Pas de révélation au défilement sur ces écrans transactionnels. */
  noScrollRevealOn: ['reservation', 'otp', 'participation', 'security', 'administration', 'emergency'] as const,
  /** Numéro de téléphone : indicatif explicite et saisie conservée en cas d'erreur. */
  phonePrefix: '+229',
  timeZone: 'Africa/Porto-Novo',
} as const;
