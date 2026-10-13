import { NextRequest } from 'next/server';
import { ACCESS_COOKIE } from '@/lib/session';
import { EP } from '@/lib/endpoints';
import { apiFetchJson, relayError, relayFile } from '@/lib/file-relay';
import { isUuid, pickVehicleFileUrl, type VehicleFiles } from '@/lib/file-proxy';

/** Affichage d'une photo ou d'un justificatif de véhicule (consultation journalisée par l'API : VEHICLE_DOCUMENTS_VIEWED). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  const { id, fileId } = await params;
  if (!isUuid(id) || !isUuid(fileId)) return Response.json({ message: 'Identifiant invalide.' }, { status: 400 });
  const { res, data } = await apiFetchJson<VehicleFiles>(req, EP.vehicle(id));
  if (!data) return relayError(req, res, !!req.cookies.get(ACCESS_COOKIE)?.value);
  return relayFile(pickVehicleFileUrl(data, fileId));
}
