import {
  Activity, Bell, Car, ClipboardList, Download, FileText, Flag, Gauge, IdCard, LifeBuoy, MapPin, MessageSquareWarning, Repeat2, Route, Settings, ShieldCheck,
  ShieldAlert, Star, UserCog, Users, Wallet, type LucideIcon,
} from 'lucide-react';

/** Icône Lucide (traits fins) de chaque entrée du menu du back-office. */
const ICONS: Record<string, LucideIcon> = {
  '/': Gauge,
  '/drivers': ClipboardList,
  '/users': Users,
  '/identity': IdCard,
  '/vehicles': Car,
  '/trips': Route,
  '/finance': Wallet,
  '/incidents': MessageSquareWarning,
  '/replacements': Repeat2,
  '/reports': Flag,
  '/emergencies': LifeBuoy,
  '/abuse': ShieldAlert,
  '/reviews': Star,
  '/meeting-points': MapPin,
  '/notifications': Bell,
  '/security': ShieldCheck,
  '/exports': Download,
  '/settings': Settings,
  '/roles': UserCog,
  '/audit': FileText,
};

export function NavIcon({ href }: { href: string }) {
  const Icon = ICONS[href] ?? Activity;
  return <Icon size={18} strokeWidth={1.75} aria-hidden="true" />;
}
