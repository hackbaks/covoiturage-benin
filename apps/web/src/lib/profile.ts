export interface ProfileValues {
  firstName: string;
  lastName: string;
  district: string;
}

export type ProfileCheck = { ok: true; body: { firstName: string; lastName?: string; district?: string } } | { ok: false; error: string };

/** Valide et prépare le corps de `PATCH /me` : prénom obligatoire, champs facultatifs vides omis (l'API refuse les chaînes vides). */
export function profileBody(v: ProfileValues): ProfileCheck {
  const firstName = v.firstName.trim();
  if (!firstName) return { ok: false, error: 'Le prénom est obligatoire.' };
  return { ok: true, body: { firstName, lastName: v.lastName.trim() || undefined, district: v.district.trim() || undefined } };
}
