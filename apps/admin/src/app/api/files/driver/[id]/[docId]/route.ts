import { NextRequest } from 'next/server';
import { ACCESS_COOKIE } from '@/lib/session';
import { EP } from '@/lib/endpoints';
import { apiFetchJson, relayError, relayFile } from '@/lib/file-relay';
import { isUuid } from '@/lib/file-proxy';

/**
 * Affichage d'une pièce de dossier conducteur (permis, assurance…) : l'API journalise la consultation puis remet un
 * lien très court que ce serveur télécharge pour le relayer. Le navigateur ne voit jamais le lien du stockage.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params;
  if (!isUuid(id) || !isUuid(docId)) return Response.json({ message: 'Identifiant invalide.' }, { status: 400 });
  const { res, data } = await apiFetchJson<{ url: string }>(req, EP.driverDocumentUrl(id, docId));
  if (!data) return relayError(req, res, !!req.cookies.get(ACCESS_COOKIE)?.value);
  return relayFile(data.url);
}
