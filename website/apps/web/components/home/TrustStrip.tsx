import { getTranslations } from 'next-intl/server';
import { Clock, FileText, Landmark, Truck, type LucideIcon } from 'lucide-react';

// Prazos: só os que estão garantidos o ano todo ("até 48 h", "2–4 dias úteis").
const ITEMS: { key: string; Icon: LucideIcon }[] = [
  { key: 'trust_invoice', Icon: FileText },
  { key: 'trust_transfer', Icon: Landmark },
  { key: 'trust_proforma', Icon: Clock },
  { key: 'trust_delivery', Icon: Truck },
];

export default async function TrustStrip() {
  const t = await getTranslations('home');

  return (
    <section className="bg-brand-green text-brand-dark py-3 md:py-4">
      <ul className="max-w-7xl mx-auto px-6 grid grid-cols-2 md:flex md:flex-wrap md:justify-center gap-x-6 gap-y-2 md:gap-x-10 text-xs md:text-sm font-bold uppercase tracking-wide">
        {ITEMS.map(({ key, Icon }) => (
          <li key={key} className="flex items-center gap-2">
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t(key)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
