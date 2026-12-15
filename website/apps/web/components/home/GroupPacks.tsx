import NextLink from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Check, GraduationCap, Trophy, Users, type LucideIcon } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import {
  PACK_EQUIPA,
  PACK_TURMA,
  QUOTE_MIN_BALLS,
  UNIT_BALL_PRICE,
  packSlug,
  pricePerBall,
  type PackOffer,
} from '@/lib/groupOffers';
import { formatEuro } from '@/lib/money';

interface GroupPacksProps {
  locale: string;
  /** URL já localizado da página "Pedir orçamento" (sem query). */
  quoteHref: string;
}

interface PackCardProps {
  pack: PackOffer;
  locale: string;
  name: string;
  contents: string;
  audience: string;
  perBall: string;
  savings: string;
  cta: string;
  Icon: LucideIcon;
}

function PackCard({ pack, locale, name, contents, audience, perBall, savings, cta, Icon }: PackCardProps) {
  return (
    <div className="flex flex-col rounded-2xl bg-white border border-black/5 shadow-sm p-6 md:p-7">
      <Icon className="w-8 h-8 text-brand-primary mb-4" aria-hidden="true" />
      <p className="text-xs font-bold uppercase tracking-widest text-brand-muted mb-1">{audience}</p>
      <h3 className="text-2xl font-black text-brand-dark mb-1">{name}</h3>
      <p className="text-sm text-brand-muted mb-6">{contents}</p>
      <div className="mt-auto">
        <p className="text-4xl font-black text-brand-dark">{formatEuro(pack.price, locale)}</p>
        <p className="text-sm text-brand-muted mb-3">{perBall}</p>
        <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-green/15 text-brand-dark text-sm font-semibold px-3 py-1 mb-6">
          <Check className="w-4 h-4" aria-hidden="true" />
          {savings}
        </p>
        <Link
          href={{ pathname: '/loja/[slug]', params: { slug: packSlug(pack, locale) } }}
          className="btn-primary block text-center w-full"
        >
          {cta}
        </Link>
      </div>
    </div>
  );
}

/** Packs para escolas, clubes e agrupamentos — logo a seguir ao strip de confiança. */
export default async function GroupPacks({ locale, quoteHref }: GroupPacksProps) {
  const t = await getTranslations('home');
  const quoteWithQty = `${quoteHref}?qtd=${QUOTE_MIN_BALLS}`;

  return (
    <section className="bg-brand-light py-16 md:py-20 px-6">
      <div className="max-w-7xl mx-auto">
        <div className="max-w-2xl mb-10 md:mb-12">
          <p className="text-brand-primary font-bold uppercase tracking-widest text-sm mb-2">{t('packs_label')}</p>
          <h2 className="text-3xl md:text-4xl font-black text-brand-dark mb-3">{t('packs_title')}</h2>
          <p className="text-brand-muted leading-relaxed">{t('packs_subtitle')}</p>
        </div>

        <div className="grid md:grid-cols-3 gap-5 md:gap-6">
          <PackCard
            pack={PACK_TURMA}
            locale={locale}
            Icon={GraduationCap}
            audience={t('pack_class_audience')}
            name={t('pack_class_name')}
            contents={t('pack_class_contents', { balls: PACK_TURMA.balls })}
            perBall={t('pack_per_ball', { price: formatEuro(pricePerBall(PACK_TURMA), locale) })}
            savings={t('pack_savings', { amount: formatEuro(PACK_TURMA.savings, locale) })}
            cta={t('pack_view')}
          />
          <PackCard
            pack={PACK_EQUIPA}
            locale={locale}
            Icon={Trophy}
            audience={t('pack_team_audience')}
            name={t('pack_team_name')}
            contents={t('pack_team_contents', { balls: PACK_EQUIPA.balls })}
            perBall={t('pack_per_ball', { price: formatEuro(pricePerBall(PACK_EQUIPA), locale) })}
            savings={t('pack_savings', { amount: formatEuro(PACK_EQUIPA.savings, locale) })}
            cta={t('pack_view')}
          />

          <div className="flex flex-col rounded-2xl bg-brand-dark text-white p-6 md:p-7">
            <Users className="w-8 h-8 text-brand-green mb-4" aria-hidden="true" />
            <p className="text-xs font-bold uppercase tracking-widest text-gray-400 mb-1">{t('pack_club_audience')}</p>
            <h3 className="text-2xl font-black mb-1">{t('pack_club_name')}</h3>
            <p className="text-sm text-gray-400 mb-6">{t('pack_club_contents', { balls: QUOTE_MIN_BALLS })}</p>
            <div className="mt-auto">
              <p className="text-3xl font-black mb-1">{t('pack_quote_price')}</p>
              <p className="text-sm text-gray-400 mb-6">{t('pack_club_note')}</p>
              <NextLink href={quoteWithQty} className="btn-green block text-center w-full">
                {t('pack_quote_cta')}
              </NextLink>
            </div>
          </div>
        </div>

        <p className="mt-8 text-sm text-brand-muted">
          {t('packs_unit_note', { price: formatEuro(UNIT_BALL_PRICE, locale) })}{' '}
          <Link href="/loja" className="font-semibold text-brand-primary hover:underline">
            {t('packs_unit_link')}
          </Link>
        </p>
      </div>
    </section>
  );
}
