import Link from 'next/link';
import { label, STATUS_LABELS } from '@/lib/format';

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <div className="muted">{subtitle}</div>}
      </div>
      {children}
    </div>
  );
}

export function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

const TONES: Record<string, 'ok' | 'warn' | 'bad' | 'neutral'> = {
  VERIFIED: 'ok', ACTIVE: 'ok', COMPLETED: 'ok', ACCEPTED: 'ok', RESOLVED: 'ok',
  SUBMITTED: 'warn', UNDER_REVIEW: 'warn', TO_COMPLETE: 'warn', PENDING: 'warn', OPEN: 'warn', IN_REVIEW: 'warn', SCHEDULED: 'warn', IN_PROGRESS: 'warn',
  REJECTED: 'bad', SUSPENDED: 'bad', DELETED: 'bad', CANCELLED: 'bad', EXPIRED: 'bad',
  DISMISSED: 'neutral', ACTIONED: 'neutral',
  RELEASED: 'ok', DONE: 'ok', PAID: 'ok', HELD: 'warn', REFUNDED: 'neutral', PARTIALLY_REFUNDED: 'neutral',
  FAILED: 'bad', DISPUTED: 'bad', FROZEN: 'bad', DRAFT: 'neutral', ARCHIVED: 'neutral', FULL: 'warn',
  RECEIVED: 'warn', AWAITING_DETAILS: 'warn', INVESTIGATING: 'warn', WAITING_DETAILS: 'warn', OFFERED: 'warn', DECLINED: 'neutral', NONE: 'neutral',
  CRITICAL: 'bad', MEDIUM: 'warn', LOW: 'neutral', SENT: 'ok', QUEUED: 'warn',
};

/** Pastille de statut. La couleur est doublée d'un texte : l'information ne repose jamais sur la couleur seule. */
export function StatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span className="muted">—</span>;
  return <span className={`badge ${TONES[status] ?? 'neutral'}`}>{label(STATUS_LABELS, status)}</span>;
}

export function Empty({ children = 'Rien à afficher.' }: { children?: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: boolean }) {
  if (empty) return <Empty />;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function KeyValue({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="kv">
      {items.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Field({ label: text, children }: { label: string; children: React.ReactNode }) {
  return (
    <label>
      {text}
      {children}
    </label>
  );
}

/** Pagination par `take` / `skip` en conservant les autres filtres de l'URL. */
export function Pager({ path, query, take, skip, count }: { path: string; query: Record<string, string | undefined>; take: number; skip: number; count: number }) {
  const href = (s: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v) qs.set(k, v);
    qs.set('skip', String(Math.max(s, 0)));
    return `${path}?${qs}`;
  };
  return (
    <nav className="pager" aria-label="Pagination">
      {skip > 0 && <Link className="btn" prefetch={false} href={href(skip - take)}>← Précédent</Link>}
      {count === take && <Link className="btn" prefetch={false} href={href(skip + take)}>Suivant →</Link>}
    </nav>
  );
}

/** Lit un paramètre d'URL numérique en le bornant (une valeur illisible redonne la valeur par défaut, jamais une erreur). */
export function intParam(v: string | string[] | undefined, def: number, min: number, max: number): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), min), max) : def;
}

export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Valeur d'URL restreinte à une liste connue ; toute autre valeur est ignorée (jamais d'erreur serveur sur un filtre saisi à la main). */
export function oneOf<T extends string>(v: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  const value = one(v);
  return allowed.find((a) => a === value);
}
