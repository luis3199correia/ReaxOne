import Image from 'next/image';
import NextLink from 'next/link';
import { getTranslations } from 'next-intl/server';
import { ArrowRight, GraduationCap, Trophy } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { PACK_EQUIPA, PACK_TURMA, packSlug, pricePerBall } from '@/lib/groupOffers';
import { formatEuro } from '@/lib/money';

interface HeroProps {
  locale: string;
  /** URL já localizado da página "Pedir orçamento". */
  quoteHref: string;
}

/** Hero da home: escolas/professores e clubes/treinadores primeiro, atletas individuais depois. */
export default async function Hero({ locale, quoteHref }: HeroProps) {
  const t = await getTranslations('home');

  return (
    <section className="relative overflow-hidden bg-brand-dark md:flex md:items-center md:min-h-[640px] md:h-[90vh]">
      {/*
        Sem caras reconhecíveis: crianças de costas. A bola ReaxOne está junto à margem
        direita (~93% da largura), por isso o recorte fica sempre encostado à direita.
        Mobile: faixa quadrada no topo, centrada no rapaz e na bola; texto por baixo.
        Desktop: imagem de fundo, metade esquerda livre para o texto.
      */}
      <div className="relative w-full aspect-square sm:aspect-[16/10] md:absolute md:inset-0 md:aspect-auto">
        <Image
          src="/images/hero/hero-turma-reacao-parede.jpg"
          alt={t('hero_image_alt')}
          fill
          priority
          sizes="100vw"
          className="object-cover object-right"
        />
        {/* Mobile: funde a foto com o fundo do texto; desktop: escurece da esquerda */}
        <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-brand-dark/10 to-transparent md:bg-gradient-to-r md:from-black/90 md:via-black/50 md:to-black/0" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 w-full -mt-10 pb-10 md:mt-0 md:py-0">
        <div className="grid md:grid-cols-[minmax(0,1fr)_auto] gap-10 items-end">
          <div className="max-w-2xl">
            <div className="mb-5 w-40 md:w-56">
              <Image
                src="/images/identidade/precision-starts-before-the-match.webp"
                alt="Precision starts before the match"
                width={2400}
                height={2415}
                sizes="(max-width: 768px) 160px, 224px"
                className="w-full h-auto"
              />
            </div>

            <p className="text-brand-green font-bold uppercase tracking-widest text-xs md:text-sm mb-3">
              {t('hero_eyebrow')}
            </p>
            <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-black text-white leading-[1.02] mb-5">
              {t('hero_title')}
            </h1>
            <p className="text-base md:text-lg text-gray-200 mb-8 leading-relaxed max-w-xl">
              {t('hero_subtitle')}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-6">
              <Link
                href={{ pathname: '/loja/[slug]', params: { slug: packSlug(PACK_TURMA, locale) } }}
                className="btn-primary inline-flex items-center justify-center gap-2 text-base md:text-lg px-7 py-4 w-full sm:w-auto"
              >
                <GraduationCap className="w-5 h-5 shrink-0" aria-hidden="true" />
                {t('hero_cta_teacher')}
              </Link>
              <Link
                href={{ pathname: '/loja/[slug]', params: { slug: packSlug(PACK_EQUIPA, locale) } }}
                className="btn-green inline-flex items-center justify-center gap-2 text-base md:text-lg px-7 py-4 w-full sm:w-auto"
              >
                <Trophy className="w-5 h-5 shrink-0" aria-hidden="true" />
                {t('hero_cta_coach')}
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 text-sm">
              <Link
                href="/loja"
                className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-brand-green transition-colors"
              >
                {t('hero_cta_self')}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <NextLink
                href={quoteHref}
                className="text-gray-300 underline underline-offset-4 decoration-white/40 hover:text-white hover:decoration-white transition-colors"
              >
                {t('hero_cta_quote')}
              </NextLink>
            </div>
          </div>

          {/* Cartão Pack Turma (só desktop, para não empurrar os CTAs no telemóvel) */}
          <Link
            href={{ pathname: '/loja/[slug]', params: { slug: packSlug(PACK_TURMA, locale) } }}
            className="hidden md:block w-72 rounded-xl border border-white/15 bg-black/55 backdrop-blur-sm p-5 text-white hover:border-brand-green transition-colors mb-2"
          >
            <p className="text-brand-green text-xs font-bold uppercase tracking-widest mb-2">
              {t('hero_card_label')}
            </p>
            <p className="text-xl font-black leading-tight">{t('pack_class_name')}</p>
            <p className="text-sm text-gray-300 mb-4">
              {t('pack_class_contents', { balls: PACK_TURMA.balls })}
            </p>
            <p className="text-3xl font-black">{formatEuro(PACK_TURMA.price, locale)}</p>
            <p className="text-sm text-gray-300">
              {t('pack_per_ball', { price: formatEuro(pricePerBall(PACK_TURMA), locale) })}
            </p>
          </Link>
        </div>
      </div>

      {/* Tubarão decorativo */}
      <div className="absolute bottom-0 right-0 w-48 md:w-80 opacity-10 pointer-events-none select-none">
        <Image src="/images/identidade/tubarao-branco.svg" alt="" width={600} height={450} className="object-contain" />
      </div>
    </section>
  );
}
