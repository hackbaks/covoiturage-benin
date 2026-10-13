'use client';

import { useState } from 'react';

export interface ViewerFile {
  /** Adresse du relais same-origin (jamais le lien signé du stockage). */
  src: string;
  label: string;
}

export const VIEWER_WARNING =
  'Pièce confidentielle. Chaque affichage est enregistré dans le journal d’audit (qui, quand). Ne la copiez pas, ne la partagez pas.';

/**
 * Visionneuse de pièce : rien n'est chargé tant que l'administrateur n'a pas cliqué (la consultation est journalisée
 * par l'API à chaque téléchargement). Format non affichable en image (PDF) : lien d'ouverture dans un nouvel onglet.
 */
export function FileViewer({ files }: { files: ViewerFile[] }) {
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  if (files.length === 0) return <p className="muted">Aucun fichier.</p>;
  return (
    <div className="stack">
      <p className="notice" role="note">{VIEWER_WARNING}</p>
      <div className="viewer-grid">
        {files.map((f) => (
          <figure key={f.src} className="viewer">
            <figcaption>{f.label}</figcaption>
            {shown[f.src] && !broken[f.src] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={f.src} alt={f.label} referrerPolicy="no-referrer" onError={() => setBroken((b) => ({ ...b, [f.src]: true }))} />
            ) : (
              <div className="viewer-empty muted">{broken[f.src] ? 'Aperçu impossible (PDF ?). Ouvrez le fichier dans un onglet.' : 'Non affichée'}</div>
            )}
            <div className="row">
              {!shown[f.src] && <button type="button" className="btn" onClick={() => setShown((s) => ({ ...s, [f.src]: true }))}>Afficher</button>}
              <a className="btn" href={f.src} target="_blank" rel="noopener noreferrer">Ouvrir dans un onglet</a>
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}
