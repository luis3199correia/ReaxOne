import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { localeAlternates } from '@/lib/seo';
import QuoteForm, { type QuoteEntityType } from './QuoteForm';

type SearchParams = Promise<{ tipo?: string | string[]; qtd?: string | string[] }>;

const ENTITY_BY_PARAM: Record<string, QuoteEntityType> = {
  escola: 'SCHOOL',
  school: 'SCHOOL',
  clube: 'CLUB',
  club: 'CLUB',
  outro: 'OTHER',
  other: 'OTHER',
};

const MAX_QUANTITY = 10_000;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** `?qtd=` → inteiro entre 1 e 10 000 (ignora valores inválidos). */
function parseQuantity(raw: string | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  return n >= 1 && n <= MAX_QUANTITY ? n : undefined;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'quote' });
  return {
    title: t('meta_title'),
    description: t('meta_description'),
    alternates: localeAlternates(locale, '/pedir-orcamento'),
  };
}

export default async function PedirOrcamentoPage({ searchParams }: { searchParams: SearchParams }) {
  const t = await getTranslations('quote');
  const { tipo, qtd } = await searchParams;
  const initialEntityType = ENTITY_BY_PARAM[firstValue(tipo)?.toLowerCase() ?? ''] ?? 'SCHOOL';
  const initialQuantity = parseQuantity(firstValue(qtd));

  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <div className="bg-brand-dark text-white py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <span className="inline-block bg-brand-green text-brand-dark text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full mb-4">
            {t('badge')}
          </span>
          <h1 className="text-4xl md:text-5xl font-black mb-3">{t('title')}</h1>
          <p className="text-gray-300 text-lg max-w-2xl">{t('intro')}</p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-16">
        <div className="grid md:grid-cols-5 gap-12">
          {/* Preços */}
          <aside className="md:col-span-2 space-y-6">
            <div className="bg-brand-light rounded-xl p-5 text-sm text-gray-700">
              <h2 className="text-base font-bold text-brand-dark mb-3">{t('prices_heading')}</h2>
              <ul className="space-y-2">
                <li>{t('price_tier_1')}</li>
                <li>{t('price_tier_2')}</li>
                <li>{t('price_tier_3')}</li>
              </ul>
            </div>
            <div className="bg-brand-light rounded-xl p-5 text-sm text-gray-700">
              <h2 className="text-base font-bold text-brand-dark mb-3">{t('packs_heading')}</h2>
              <ul className="space-y-2">
                <li>{t('pack_class')}</li>
                <li>{t('pack_team')}</li>
              </ul>
            </div>
            <div className="border border-gray-200 rounded-xl p-5 text-sm text-gray-600">
              <h2 className="text-base font-bold text-brand-dark mb-2">{t('payment_heading')}</h2>
              <p>{t('payment_text')}</p>
            </div>
          </aside>

          {/* Formulário */}
          <div className="md:col-span-3">
            <QuoteForm initialEntityType={initialEntityType} initialQuantity={initialQuantity} />
          </div>
        </div>
      </div>
    </div>
  );
}
