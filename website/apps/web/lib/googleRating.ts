'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

/** Classificação do Perfil da Empresa no Google (a API guarda em cache a resposta da Places API). */
export interface GoogleRating {
  rating: number;
  total: number;
  mapsUrl: string | null;
}

export function useGoogleRating(locale: string): GoogleRating | null {
  const [rating, setRating] = useState<GoogleRating | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.get<{ reviews: GoogleRating | null }>(`/reviews/google?lang=${locale === 'en' ? 'en' : 'pt'}`)
      .then(({ data }) => {
        const r = data.reviews;
        if (!cancelled && r && r.total > 0 && r.rating > 0) {
          setRating({ rating: r.rating, total: r.total, mapsUrl: r.mapsUrl ?? null });
        }
      })
      .catch(() => {
        // Sem avaliações disponíveis: a linha simplesmente não aparece
      });
    return () => { cancelled = true; };
  }, [locale]);

  return rating;
}
