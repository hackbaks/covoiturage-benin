import type { Metadata } from 'next';
import { Card, Field, PageHeader, Table } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { displayName } from '@/lib/format';
import { ROLE_LABELS, type AdminRole } from '@/lib/roles';
import { grantRole, revokeRole } from './actions';

export const metadata: Metadata = { title: 'Administrateurs' };

interface Row {
  userId: string;
  role: AdminRole;
  user: { firstName: string | null; phone: string };
}

export default async function Roles() {
  const rows = await apiOrThrow<Row[]>('/admin/roles');

  return (
    <>
      <PageHeader title="Administrateurs" subtitle="Réservé au super-administrateur. Chaque attribution ou retrait est journalisé." />
      <Table head={['Nom', 'Téléphone', 'Rôle', '']} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.userId}>
            <td>{displayName(r.user)}</td>
            <td>{r.user.phone}</td>
            <td>{ROLE_LABELS[r.role]}</td>
            <td className="right">
              <form action={revokeRole}>
                <input type="hidden" name="userId" value={r.userId} />
                <SubmitButton variant="danger" confirm={`Retirer le rôle de ${displayName(r.user)} ?`}>Retirer</SubmitButton>
              </form>
            </td>
          </tr>
        ))}
      </Table>

      <Card title="Attribuer un rôle">
        <p className="muted small">La personne doit déjà avoir un compte (elle s’est connectée au moins une fois à l’application). Elle devra se connecter par SMS comme tout le monde.</p>
        <form action={grantRole} className="row">
          <Field label="Numéro de téléphone"><input name="phone" type="tel" required placeholder="+22901XXXXXXXX" /></Field>
          <Field label="Rôle">
            <select name="role" defaultValue="SUPPORT">
              {(Object.keys(ROLE_LABELS) as AdminRole[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
          </Field>
          <SubmitButton variant="primary" confirm="Donner l’accès au back-office à cette personne ?">Attribuer</SubmitButton>
        </form>
      </Card>
    </>
  );
}
