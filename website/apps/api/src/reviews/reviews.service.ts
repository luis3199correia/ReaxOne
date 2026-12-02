import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import { GoogleReviewsSummary, parseGoogleReviews } from './google-reviews';

const PLACES_URL = 'https://places.googleapis.com/v1/places';
const FIELD_MASK = 'rating,userRatingCount,googleMapsUri,reviews';
const CACHE_MS = 24 * 60 * 60_000;  // reviews atualizadas uma vez por dia (poucos pedidos pagos à Google)
const RETRY_AFTER_ERROR_MS = 10 * 60_000;
const TIMEOUT_MS = 8_000;
const LANGUAGES = ['pt', 'en'] as const;
export type ReviewsLanguage = (typeof LANGUAGES)[number];

/** Reviews do Perfil da Empresa Google, com cache em memória por língua. */
@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);
  private readonly cache = new Map<ReviewsLanguage, { at: number; ttl: number; value: GoogleReviewsSummary | null }>();

  static language(raw: unknown): ReviewsLanguage {
    return LANGUAGES.includes(raw as ReviewsLanguage) ? (raw as ReviewsLanguage) : 'pt';
  }

  /** null quando não está configurado ou a Google falha (o site esconde a secção). */
  async getGoogleReviews(lang: ReviewsLanguage): Promise<GoogleReviewsSummary | null> {
    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    const placeId = process.env.GOOGLE_PLACE_ID;
    if (!apiKey || !placeId) return null;

    const cached = this.cache.get(lang);
    if (cached && Date.now() - cached.at < cached.ttl) return cached.value;

    try {
      const { data } = await axios.get(`${PLACES_URL}/${encodeURIComponent(placeId)}`, {
        params:  { languageCode: lang },
        headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': FIELD_MASK },
        timeout: TIMEOUT_MS,
      });
      const value = parseGoogleReviews(data);
      this.cache.set(lang, { at: Date.now(), ttl: CACHE_MS, value });
      return value;
    } catch (err: any) {
      const detail = err?.response?.data?.error?.message ?? err?.message;
      this.logger.error(`[Google Reviews] Falha ao obter as reviews (${lang}): ${detail}`);
      // Mantém as últimas reviews boas; tenta de novo daqui a pouco
      const value = cached?.value ?? null;
      this.cache.set(lang, { at: Date.now(), ttl: RETRY_AFTER_ERROR_MS, value });
      return value;
    }
  }
}
