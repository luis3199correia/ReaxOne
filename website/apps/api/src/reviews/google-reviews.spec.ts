import { parseGoogleReviews } from './google-reviews';

const review = (overrides: Record<string, unknown> = {}) => ({
  rating: 5,
  relativePublishTimeDescription: 'há 2 semanas',
  publishTime: '2026-11-10T10:00:00Z',
  text: { text: 'Excelente bola de reação!', languageCode: 'pt' },
  authorAttribution: {
    displayName: 'Cliente Teste',
    uri: 'https://www.google.com/maps/contrib/123',
    photoUri: 'https://lh3.googleusercontent.com/a/photo',
  },
  ...overrides,
});

describe('parseGoogleReviews', () => {
  it('devolve a nota, o total e as reviews com autor e ligações', () => {
    const summary = parseGoogleReviews(
      { rating: 4.9, userRatingCount: 23, googleMapsUri: 'https://maps.google.com/?cid=1', reviews: [review()] },
    );

    expect(summary).toEqual({
      rating: 4.9,
      total: 23,
      mapsUrl: 'https://maps.google.com/?cid=1',
      reviews: [{
        author: 'Cliente Teste',
        authorUrl: 'https://www.google.com/maps/contrib/123',
        authorPhotoUrl: 'https://lh3.googleusercontent.com/a/photo',
        rating: 5,
        text: 'Excelente bola de reação!',
        relativeTime: 'há 2 semanas',
        publishTime: '2026-11-10T10:00:00Z',
      }],
    });
  });

  it('ignora reviews sem texto ou sem autor e usa o texto original quando falta o traduzido', () => {
    const summary = parseGoogleReviews({
      reviews: [
        review({ text: undefined, originalText: { text: 'Original' } }),
        review({ text: { text: '   ' }, originalText: undefined }),
        review({ authorAttribution: {} }),
      ],
    });

    expect(summary.reviews.map((r) => r.text)).toEqual(['Original']);
  });

  it('descarta ligações que não são https e limita a nota a 0–5', () => {
    const summary = parseGoogleReviews({
      rating: 9,
      googleMapsUri: 'javascript:alert(1)',
      reviews: [review({ rating: -1, authorAttribution: { displayName: 'X', uri: 'http://x', photoUri: 'data:x' } })],
    });

    expect(summary.rating).toBe(5);
    expect(summary.mapsUrl).toBeNull();
    expect(summary.reviews[0]).toMatchObject({ rating: 0, authorUrl: null, authorPhotoUrl: null });
  });

  it('aguenta uma resposta vazia', () => {
    expect(parseGoogleReviews(null)).toMatchObject({ rating: 0, total: 0, reviews: [] });
  });
});
