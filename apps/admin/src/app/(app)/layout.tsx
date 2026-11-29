import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { NavIcon } from '@/components/NavIcon';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { api } from '@/lib/api';
import { displayName } from '@/lib/format';
import { AdminRole, canAccess, itemForPath, navFor, ROLE_LABELS } from '@/lib/roles';

interface Me {
  id: string;
  firstName: string | null;
  lastName: string | null;
  role: AdminRole;
}

async function logout() {
  'use server';
  redirect('/logout');
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await api<Me>('/admin/me');
  if (!me.ok || !me.data) {
    // Une API momentanément indisponible ne doit pas déconnecter : on affiche l'erreur.
    if (me.status !== 403) throw new Error(me.error ?? 'Service indisponible');
    // Connecté mais sans rôle d'administration (ou rôle retiré) : retour à la connexion.
    redirect('/logout');
  }
  const admin = me.data;
  const pathname = (await headers()).get('x-pathname') ?? '/';
  const current = itemForPath(pathname);
  const allowed = !current || canAccess(admin.role, current);

  // Bandeau d'alerte : urgences non traitées, pour les rôles d'astreinte.
  let openEmergencies = 0;
  if (canAccess(admin.role, { roles: ['SUPPORT', 'MODERATION'] })) {
    const e = await api<unknown[]>('/admin/emergencies', { query: { handled: false } });
    openEmergencies = e.data?.length ?? 0;
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#contenu">Aller au contenu</a>
      <aside className="sidebar">
        <div className="brand">YENAWA <span className="brand__sub">Console</span></div>
        <nav className="nav" aria-label="Menu principal">
          {navFor(admin.role).map((item) => (
            <Link key={item.href} href={item.href} prefetch={false} aria-current={item.href === current?.href ? 'page' : undefined}>
              <NavIcon href={item.href} />
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>
        <div className="who">
          <div>{displayName(admin)}</div>
          <div className="muted small">{ROLE_LABELS[admin.role]}</div>
          <form action={logout} style={{ marginTop: '.5rem' }}>
            <SubmitButton pendingText="…">Se déconnecter</SubmitButton>
          </form>
        </div>
      </aside>
      <main className="main" id="contenu">
        {openEmergencies > 0 && (
          <Link href="/emergencies" prefetch={false} className="banner" style={{ display: 'block', textDecoration: 'none' }} role="alert">
            ⚠ {openEmergencies} alerte{openEmergencies > 1 ? 's' : ''} d’urgence non traitée{openEmergencies > 1 ? 's' : ''}
          </Link>
        )}
        <Flash />
        {allowed ? (
          children
        ) : (
          <section className="card">
            <h1>Accès refusé</h1>
            <p className="muted">Votre rôle ({ROLE_LABELS[admin.role]}) ne donne pas accès à cette section.</p>
          </section>
        )}
      </main>
    </div>
  );
}
