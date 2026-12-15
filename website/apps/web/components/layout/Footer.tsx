import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import Image from 'next/image';
import NextLink from 'next/link';
import { Instagram, Star } from 'lucide-react';
import { OPEN_CONSENT_EVENT } from '@/lib/analytics';
import { GOOGLE_REVIEW_URL } from '@/lib/googleBusiness';
import { localizePath } from '@/i18n/routing';
import type { Locale } from '@/i18n/config';

// Métodos aceites (texto simples, sem logótipos). Manter alinhado com o checkout (lib/payments.ts).
const PAYMENT_METHOD_KEYS = ['pay_mbway', 'pay_multibanco', 'pay_card', 'pay_transfer'] as const;


export default function Footer() {
  const locale = useLocale();
  const t = useTranslations('footer');
  const quoteHref = localizePath(locale as Locale, '/pedir-orcamento');

  return (
    <footer className="bg-brand-dark text-gray-400">
      <div className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 mb-12">
          <div className="col-span-2 md:col-span-1">
            <Image
              src="/images/identidade/reaxone-logo-completo-branco.svg"
              alt="ReaxOne"
              width={150}
              height={112}
              className="object-contain mb-3"
            />
            <p className="text-sm leading-relaxed mb-4">
              {t('tagline')}
            </p>
            <a
              href="https://www.instagram.com/reax.one/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-gray-400 hover:text-brand-green transition-colors text-sm"
            >
              <Instagram className="w-4 h-4" />
              @reax.one
            </a>
            <a
              href={GOOGLE_REVIEW_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white hover:border-brand-green hover:text-brand-green transition-colors"
            >
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              {t('review_us')}
            </a>
          </div>

          <div>
            <h3 className="text-white text-sm font-semibold mb-4 uppercase tracking-wider">{t('shop_heading')}</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/loja" className="hover:text-brand-green transition-colors">{t('all_products')}</Link></li>
              <li><Link href={{ pathname: '/loja', query: { categoria: 'material-desportivo' } }} className="hover:text-brand-green transition-colors">{t('equipment')}</Link></li>
              <li><Link href={{ pathname: '/loja', query: { categoria: 'ebooks' } }} className="hover:text-brand-green transition-colors">{t('ebooks')}</Link></li>
              <li><NextLink href={quoteHref} className="hover:text-brand-green transition-colors">{t('request_quote')}</NextLink></li>
            </ul>
          </div>

          <div>
            <h3 className="text-white text-sm font-semibold mb-4 uppercase tracking-wider">{t('company_heading')}</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/sobre" className="hover:text-brand-green transition-colors">{t('about')}</Link></li>
              <li><Link href="/contacto" className="hover:text-brand-green transition-colors">{t('contact')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-white text-sm font-semibold mb-4 uppercase tracking-wider">{t('support_heading')}</h3>
            <ul className="space-y-2 text-sm">
              <li><Link href="/envios" className="hover:text-brand-green transition-colors">{t('shipping_returns')}</Link></li>
              <li><Link href="/privacidade" className="hover:text-brand-green transition-colors">{t('privacy')}</Link></li>
              <li><Link href="/termos" className="hover:text-brand-green transition-colors">{t('terms')}</Link></li>
              <li>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}
                  className="hover:text-brand-green transition-colors"
                >
                  {t('cookie_settings')}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-6 mb-6 flex flex-col md:flex-row md:items-center gap-3 md:gap-6 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-white font-semibold uppercase tracking-wider text-xs mr-1">{t('payments_heading')}</span>
            {PAYMENT_METHOD_KEYS.map((key) => (
              <span key={key} className="rounded border border-white/15 px-2 py-0.5 text-xs text-gray-300">
                {t(key)}
              </span>
            ))}
          </div>
          <span className="text-xs text-gray-300">{t('invoice_nif')}</span>
        </div>

        <div className="border-t border-white/10 pt-6 mb-6 space-y-1 text-xs leading-relaxed text-gray-500">
          <p>{t('legal_brand')}</p>
          <p>
            {t('registered_office')}: Rua Gago Coutinho e Sacadura Cabral, n.º 16, 1.º Esq., 2745-112 Queluz
            {' · '}{t('company_id')}: 519180976
            {' · '}{t('share_capital')}: 500 €
          </p>
          <p>
            {t('contact')}:{' '}
            <a href="mailto:contact@reaxone.com" className="hover:text-brand-green transition-colors">contact@reaxone.com</a>
            {' · '}
            <a href="tel:+351928456870" className="hover:text-brand-green transition-colors">+351 928 456 870</a>
          </p>
          <p>
            {t('complaints_book')}:{' '}
            <a href="https://www.livroreclamacoes.pt" target="_blank" rel="noopener noreferrer" className="hover:text-brand-green transition-colors">www.livroreclamacoes.pt</a>
          </p>
          <p>
            {t('dispute_resolution')}: CNIACC –{' '}
            <a href="https://www.cniacc.pt" target="_blank" rel="noopener noreferrer" className="hover:text-brand-green transition-colors">www.cniacc.pt</a>
          </p>
        </div>

        <div className="border-t border-white/10 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-gray-600">
          <p>© {new Date().getFullYear()} ReaxOne®. {t('rights')}</p>
          <p>🇵🇹 {t('made_in')}</p>
        </div>
      </div>
    </footer>
  );
}
