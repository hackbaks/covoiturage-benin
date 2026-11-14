'use client';

import type { ReactNode } from 'react';
import { demoMode } from '@/lib/demo';
import { Banner, Body } from './kit';

/** Bandeau de démonstration : rappelle qu'aucun argent réel ne circule. */
export function DemoBanner() {
  if (!demoMode(process.env)) return null;
  return <Banner tone="warn">Mode démonstration : aucun argent réel n’est débité.</Banner>;
}

/** Ligne « libellé : valeur » alignée (montants, détails). */
export function KeyValue({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className="ui-kv">
      <span className="ui-kv__label">{label}</span>
      <span className={strong ? 'ui-kv__value ui-kv__value--strong' : 'ui-kv__value'}>{value}</span>
    </div>
  );
}

/** Interrupteur (filtre, préférence) : bouton `role="switch"` de 48 px, état annoncé et écrit (« Oui » / « Non »), jamais la couleur seule. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={value} className="ui-toggle" onClick={() => onChange(!value)}>
      <span className={value ? 'ui-toggle__track ui-toggle__track--on' : 'ui-toggle__track'} aria-hidden="true">
        <span className="ui-toggle__thumb" />
      </span>
      <Body>{label}</Body>
      <span className="ui-toggle__state">{value ? 'Oui' : 'Non'}</span>
    </button>
  );
}

/** Vignette de véhicule (carrée, bordure fine). Sans photo : initiales de la marque. */
export function VehicleThumb({ uri, brand, size = 64 }: { uri?: string; brand: string; size?: number }) {
  const style = { width: size, height: size };
  if (!uri) {
    return (
      <span className="ui-thumb" style={style} role="img" aria-label="Aucune photo du véhicule">
        {brand.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  // Photos servies par URL signée du stockage privé (domaine variable, courte durée) : <img> et non next/image.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="ui-thumb" style={style} src={uri} alt={`Photo du véhicule ${brand}`} loading="lazy" />;
}

/** Galerie horizontale de photos. */
export function PhotoGallery({ photos, label }: { photos: string[]; label: string }) {
  if (photos.length === 0) return null;
  return (
    <div className="ui-gallery" role="group" aria-label={label}>
      {photos.map((uri, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={uri} className="ui-gallery__photo" src={uri} alt={`${label}, photo ${i + 1} sur ${photos.length}`} loading="lazy" />
      ))}
    </div>
  );
}
