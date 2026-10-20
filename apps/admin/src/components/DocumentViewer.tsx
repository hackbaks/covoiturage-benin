'use client';

import { useState } from 'react';
import { VIEWER_WARNING } from '@/components/FileViewer';

export const ZOOM_STEPS = [0.5, 0.75, 1, 1.5, 2, 3] as const;

/**
 * Visionneuse de pièce de A10 : zoom, rotation, téléchargement. Rien n'est chargé avant le clic (chaque affichage est
 * journalisé par l'API). Un fichier non affichable en image (PDF) s'ouvre dans un onglet.
 */
export function DocumentViewer({ src, label }: { src: string; label: string }) {
  const [shown, setShown] = useState(false);
  const [broken, setBroken] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(2);
  const [turns, setTurns] = useState(0);
  const zoom = ZOOM_STEPS[zoomIndex];

  return (
    <figure className="viewer" aria-label={label}>
      <figcaption>{label}</figcaption>
      <p className="notice" role="note">{VIEWER_WARNING}</p>
      <div className="row" role="toolbar" aria-label="Outils de la visionneuse">
        {!shown && <button type="button" className="btn primary" onClick={() => setShown(true)}>Afficher la pièce</button>}
        <button type="button" className="btn" onClick={() => setZoomIndex((i) => Math.max(i - 1, 0))} disabled={!shown || zoomIndex === 0} aria-label="Réduire">−</button>
        <span className="small" aria-live="polite">{Math.round(zoom * 100)} %</span>
        <button type="button" className="btn" onClick={() => setZoomIndex((i) => Math.min(i + 1, ZOOM_STEPS.length - 1))} disabled={!shown || zoomIndex === ZOOM_STEPS.length - 1} aria-label="Agrandir">+</button>
        <button type="button" className="btn" onClick={() => setTurns((t) => (t + 1) % 4)} disabled={!shown}>Pivoter de 90°</button>
        <a className="btn" href={src} target="_blank" rel="noopener noreferrer" download>Télécharger</a>
      </div>
      <div style={{ overflow: 'auto', maxHeight: '70vh', border: 'var(--border-width) solid var(--border)', background: 'var(--color-bg-subtle)' }}>
        {shown && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt={label}
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            style={{ width: `${zoom * 100}%`, maxWidth: 'none', display: 'block', transform: `rotate(${turns * 90}deg)`, transformOrigin: 'center' }}
          />
        ) : (
          <div className="viewer-empty muted">{broken ? 'Aperçu impossible (PDF ?). Ouvrez le fichier dans un onglet.' : 'Non affichée'}</div>
        )}
      </div>
    </figure>
  );
}
