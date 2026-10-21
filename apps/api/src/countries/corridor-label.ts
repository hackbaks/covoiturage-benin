/** Libellé lisible d'un corridor (« Cotonou → Parakou ») : une seule écriture pour tous les écrans d'administration. */
export const corridorLabel = (c: { originCity: { name: string }; destinationCity: { name: string } }): string => `${c.originCity.name} → ${c.destinationCity.name}`;

export const CORRIDOR_LABEL_SELECT = { id: true, originCity: { select: { name: true } }, destinationCity: { select: { name: true } } } as const;

export const corridorRef = (c: { id: string; originCity: { name: string }; destinationCity: { name: string } } | null): { id: string; label: string } | null =>
  c ? { id: c.id, label: corridorLabel(c) } : null;
