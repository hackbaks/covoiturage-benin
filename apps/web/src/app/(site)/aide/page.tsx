import type { Metadata } from 'next';
import Link from 'next/link';
import { Faq } from '@/components/Faq';
import { PageHero, Section } from '@/components/layout';
import { FAQ } from '@/data/faq';

export const metadata: Metadata = { title: 'Aide et questions fréquentes' };

/** W07 : FAQ en accordéons. La recherche est un formulaire GET natif (filtre côté serveur, sans JavaScript). */
export default async function HelpPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 80).trim() ?? '';
  const needle = q.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const items = needle ? FAQ.filter((i) => strip(`${i.question} ${i.answer}`).includes(needle)) : FAQ;

  return (
    <>
      <PageHero eyebrow="Aide" title="Aide et questions fréquentes" lead="Trouvez une réponse, ou écrivez-nous si elle n’y figure pas.">
        <form action="/aide" method="get" className="form-stack" role="search" aria-label="Rechercher dans l’aide">
          <div className="field">
            <label htmlFor="aide-q">Rechercher dans l’aide</label>
            <input id="aide-q" name="q" type="search" defaultValue={q} />
          </div>
          <div>
            <button type="submit" className="btn btn--primary">
              Rechercher
            </button>
          </div>
        </form>
      </PageHero>
      <Section titleId="faq" tone="subtle" width="editorial">
        <h2 id="faq">{q ? `Résultats pour « ${q} »` : 'Toutes les questions'}</h2>
        {items.length > 0 ? (
          <Faq items={items} />
        ) : (
          <p>
            Aucune réponse ne correspond. <Link href="/aide">Voir toutes les questions</Link> ou <Link href="/contact">écrivez-nous</Link>.
          </p>
        )}
      </Section>
      <Section titleId="contact-aide" width="editorial">
        <h2 id="contact-aide">Besoin d’une réponse personnelle ?</h2>
        <p>
          Passez par la page <Link href="/contact">Contact</Link>. En cas de danger immédiat, n’attendez pas de réponse : appelez les secours.
        </p>
      </Section>
    </>
  );
}
