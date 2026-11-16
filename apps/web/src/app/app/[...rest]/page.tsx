import { notFound } from 'next/navigation';

/** Toute adresse inconnue sous /app affiche la page introuvable de l'application (sans l'habillage du site public). */
export default function UnknownAppPath() {
  notFound();
}
