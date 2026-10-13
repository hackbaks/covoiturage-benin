import { NextRequest } from 'next/server';
import { ACCESS_COOKIE } from '@/lib/session';
import { EP } from '@/lib/endpoints';
import { apiFetchJson, relayError, relayFile } from '@/lib/file-relay';
import { isUuid } from '@/lib/file-proxy';

/**
 * Affichage d'une pièce d'identité : l'API journalise la consultation (IDENTITY_DOCUMENT_VIEWED) puis remet un lien
 * très court, que ce serveur télécharge pour le relayer. Le navigateur ne voit jamais le lien du stockage.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return Response.json({ message: 'Identifiant invalide.' }, { status: 400 });
  const { res, data } = await apiFetchJson<{ url: string }>(req, EP.identityDocument(id));
  if (!data) return relayError(req, res, !!req.cookies.get(ACCESS_COOKIE)?.value);
  return relayFile(data.url);
}
