import type { FaqItem } from '@/data/faq';

/** Accordéon sans JavaScript (éléments natifs details/summary), cibles de 44 px. */
export function Faq({ items }: { items: readonly FaqItem[] }) {
  return (
    <div className="faq">
      {items.map((item) => (
        <details key={item.question} className="faq__item">
          <summary>{item.question}</summary>
          <p>{item.answer}</p>
        </details>
      ))}
    </div>
  );
}
