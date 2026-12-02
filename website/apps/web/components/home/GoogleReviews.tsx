import { getTranslations } from 'next-intl/server';
import { Star } from 'lucide-react';
import { serverApiUrl } from '@/lib/serverApi';
import { GOOGLE_REVIEW_URL } from '@/lib/googleBusiness';

// Reviews do Perfil da Empresa Google (a API chama a Places API e guarda em cache).
// Sem chave configurada ou sem reviews, a secção não aparece.

interface GoogleReview {
  author: string;
  authorUrl: string | null;
  authorPhotoUrl: string | null;
  rating: number;
  text: string;
  relativeTime: string;
}

interface GoogleReviewsSummary {
  rating: number;
  total: number;
  mapsUrl: string | null;
  reviews: GoogleReview[];
}

const REVALIDATE_SECONDS = 3600;
const STAR_COUNT = 5;

async function fetchGoogleReviews(locale: string): Promise<GoogleReviewsSummary | null> {
  try {
    const res = await fetch(`${serverApiUrl()}/reviews/google?lang=${locale === 'en' ? 'en' : 'pt'}`, {
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return null;
    const body: { reviews: GoogleReviewsSummary | null } = await res.json();
    return body.reviews;
  } catch {
    return null; // API indisponível — secção escondida
  }
}

function Stars({ rating, size = 'w-4 h-4' }: { rating: number; size?: string }) {
  const filled = Math.round(rating);
  return (
    <span className="inline-flex gap-0.5" aria-hidden="true">
      {Array.from({ length: STAR_COUNT }, (_, i) => (
        <Star key={i} className={`${size} ${i < filled ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`} />
      ))}
    </span>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="w-5 h-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
      <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.2-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

function ReviewCard({ review }: { review: GoogleReview }) {
  const author = (
    <span className="font-semibold text-sm text-brand-dark">{review.author}</span>
  );
  return (
    <article className="card p-6 flex flex-col gap-3 snap-start shrink-0 w-[85%] sm:w-[calc(50%-0.75rem)] lg:w-[calc(33.333%-1rem)]">
      <div className="flex items-center gap-3">
        {review.authorPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto do autor servida pela Google
          <img
            src={review.authorPhotoUrl}
            alt=""
            width={40}
            height={40}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-10 h-10 rounded-full object-cover"
          />
        ) : (
          <span className="w-10 h-10 rounded-full bg-brand-primary/10 text-brand-primary font-bold flex items-center justify-center">
            {review.author.charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          {review.authorUrl
            ? <a href={review.authorUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">{author}</a>
            : author}
          <p className="text-xs text-gray-500">{review.relativeTime}</p>
        </div>
      </div>
      <Stars rating={review.rating} />
      <p className="text-sm text-gray-700 leading-relaxed line-clamp-6 whitespace-pre-line">{review.text}</p>
    </article>
  );
}

export default async function GoogleReviews({ locale }: { locale: string }) {
  const summary = await fetchGoogleReviews(locale);
  if (!summary || summary.reviews.length === 0) return null;

  const t = await getTranslations('home');
  const ratingLabel = summary.rating.toLocaleString(locale === 'en' ? 'en-GB' : 'pt-PT', {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  });

  return (
    <section className="py-20 px-6 max-w-7xl mx-auto" aria-labelledby="google-reviews-title">
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
        <div>
          <p className="text-brand-primary font-bold uppercase tracking-widest text-sm mb-2">
            {t('reviews_label')}
          </p>
          <h2 id="google-reviews-title" className="text-4xl font-black text-brand-dark">
            {t('reviews_title')}
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <GoogleLogo />
          <span className="text-3xl font-black text-brand-dark">{ratingLabel}</span>
          <div>
            <Stars rating={summary.rating} size="w-5 h-5" />
            <p className="text-xs text-gray-500">{t('reviews_count', { count: summary.total })}</p>
          </div>
        </div>
      </div>

      <div className="flex gap-6 overflow-x-auto snap-x snap-mandatory pb-4 -mx-6 px-6">
        {summary.reviews.map((review, i) => (
          <ReviewCard key={`${review.author}-${i}`} review={review} />
        ))}
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2 mt-6 text-sm font-semibold">
        {summary.mapsUrl && (
          <a href={summary.mapsUrl} target="_blank" rel="noopener noreferrer" className="text-brand-primary hover:underline">
            {t('reviews_see_all')}
          </a>
        )}
        <a href={GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer" className="text-brand-primary hover:underline">
          {t('reviews_write')}
        </a>
      </div>
    </section>
  );
}
