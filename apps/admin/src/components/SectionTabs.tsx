import Link from 'next/link';

export interface TabItem {
  href: string;
  label: string;
}

/** Onglets d'une section (liens, pas de script) ; l'onglet courant est annoncé aux lecteurs d'écran. */
export function SectionTabs({ tabs, current, label = 'Sous-sections' }: { tabs: TabItem[]; current: string; label?: string }) {
  return (
    <nav className="tabs" aria-label={label}>
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} prefetch={false} aria-current={t.href === current ? 'page' : undefined}>{t.label}</Link>
      ))}
    </nav>
  );
}

export const FINANCE_TABS: TabItem[] = [
  { href: '/finance', label: 'Tableau de bord' },
  { href: '/finance/payments', label: 'Paiements' },
  { href: '/finance/payouts', label: 'Reversements' },
  { href: '/finance/disputes', label: 'Litiges' },
  { href: '/finance/settings', label: 'Commission et annulation' },
  { href: '/finance/audit', label: 'Journal comptable' },
];
