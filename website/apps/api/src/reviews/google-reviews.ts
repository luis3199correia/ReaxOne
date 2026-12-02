// Reviews do Perfil da Empresa Google (Places API New — Place Details).
// A Google devolve no máximo 5 reviews ("mais relevantes"); mostram-se como vêm,
// com o autor e a ligação para o Google (exigido pelos termos da Places API).

export interface GoogleReview {
  author: string;
  authorUrl: string | null;
  authorPhotoUrl: string | null;
  rating: number;
  text: string;
  relativeTime: string;
  publishTime: string | null;
}

export interface GoogleReviewsSummary {
  rating: number;
  total: number;
  mapsUrl: string | null;
  reviews: GoogleReview[];
}

const MAX_RATING = 5;

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Só ligações https (os dados vêm de fora e acabam num href/src). */
const httpsUrl = (v: unknown): string | null => {
  const s = str(v);
  return s && /^https:\/\//i.test(s) ? s : null;
};

const clampRating = (v: unknown): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return Math.min(MAX_RATING, Math.max(0, n));
};

/** Link curto do Perfil da Empresa para deixar uma avaliação (o mesmo do site: web/lib/googleBusiness.ts). */
export const GOOGLE_REVIEW_URL = 'https://g.page/r/CRwTx6BhuajyEBM/review';

/** Converte a resposta da Place Details no resumo usado pelo site (ignora reviews sem texto). */
export function parseGoogleReviews(data: any): GoogleReviewsSummary {
  const reviews: GoogleReview[] = (Array.isArray(data?.reviews) ? data.reviews : [])
    .map((r: any): GoogleReview | null => {
      const text = str(r?.text?.text) ?? str(r?.originalText?.text);
      const author = str(r?.authorAttribution?.displayName);
      if (!text || !author) return null;
      return {
        author,
        authorUrl:      httpsUrl(r?.authorAttribution?.uri),
        authorPhotoUrl: httpsUrl(r?.authorAttribution?.photoUri),
        rating:         clampRating(r?.rating),
        text,
        relativeTime:   str(r?.relativePublishTimeDescription) ?? '',
        publishTime:    str(r?.publishTime),
      };
    })
    .filter((r: GoogleReview | null): r is GoogleReview => r !== null);

  return {
    rating:         clampRating(data?.rating),
    total:          Number.isInteger(data?.userRatingCount) && data.userRatingCount > 0 ? data.userRatingCount : 0,
    mapsUrl:        httpsUrl(data?.googleMapsUri),
    reviews,
  };
}
