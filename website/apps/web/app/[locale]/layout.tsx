import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { locales } from '@/i18n/config';
import ConditionalShell from '@/components/layout/ConditionalShell';
import { SettingsProvider } from '@/components/providers/SettingsProvider';
import { fetchPublicSettings } from '@/lib/settings';
import { BASE_URL } from '@/lib/seo';
import { GoogleTagHead, GoogleTagNoScript } from '@/components/analytics/GoogleTag';
import CookieConsent from '@/components/analytics/CookieConsent';
import MetaPixel from '@/components/analytics/MetaPixel';
import '../globals.css';

const inter = Inter({ subsets: ['latin'] });

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isPt = locale === 'pt';

  return {
    metadataBase: new URL(BASE_URL),
    title: {
      default: isPt ? 'ReaxOne — Treino de Reação' : 'ReaxOne — Reaction Training',
      template: '%s | ReaxOne',
    },
    description: isPt
      ? 'Equipamento de treino de reação para atletas de todos os níveis. Bolas de reação, packs de treino e meias. Envio para Portugal e Europa.'
      : 'Reaction training equipment for athletes of all levels. Reaction balls, training packs and socks. Shipping to Portugal and Europe.',
    keywords: [
      'bola de reação', 'treino de reação', 'reaction ball', 'equipamento desportivo',
      'treino funcional', 'desporto portugal', 'reaxone',
    ],
    authors: [{ name: 'ReaxOne', url: BASE_URL }],
    creator: 'ReaxOne',
    // canonical/hreflang definidos em cada página indexável (ver lib/seo.ts)
    openGraph: {
      type: 'website',
      locale: isPt ? 'pt_PT' : 'en_US',
      alternateLocale: isPt ? 'en_US' : 'pt_PT',
      siteName: 'ReaxOne',
      title: isPt ? 'ReaxOne — Treino de Reação' : 'ReaxOne — Reaction Training',
      description: isPt
        ? 'Equipamento de treino de reação para atletas de todos os níveis. Bolas de reação, packs e meias.'
        : 'Reaction training equipment for athletes of all levels. Reaction balls, packs and socks.',
      images: [
        {
          url: '/images/og/reaxone-og.jpg',
          width: 1200,
          height: 630,
          alt: 'ReaxOne',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: isPt ? 'ReaxOne — Treino de Reação' : 'ReaxOne — Reaction Training',
      description: isPt
        ? 'Equipamento de treino de reação para atletas de todos os níveis.'
        : 'Reaction training equipment for athletes of all levels.',
      images: ['/images/og/reaxone-og.jpg'],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
  };
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!locales.includes(locale as any)) notFound();

  const messages = await getMessages();
  const settings = await fetchPublicSettings();

  return (
    <html lang={locale}>
      <head>
        <GoogleTagHead />
      </head>
      <body className={inter.className}>
        <GoogleTagNoScript />
        <NextIntlClientProvider messages={messages}>
          <SettingsProvider value={settings}>
            <ConditionalShell>{children}</ConditionalShell>
            <CookieConsent />
            <MetaPixel />
          </SettingsProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
