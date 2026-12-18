const DEFAULT_FRONTEND_URL = 'https://reaxone.com';

/**
 * URL público do site, para links em emails e retornos de pagamento.
 * FRONTEND_URL pode ser uma lista separada por vírgulas (origens CORS, ver main.ts):
 * usa-se sempre o primeiro endereço, sem barra final.
 */
export function frontendBaseUrl(fallback: string = DEFAULT_FRONTEND_URL): string {
  const first = (process.env.FRONTEND_URL ?? '').split(',')[0].trim();
  return (first || fallback).replace(/\/+$/, '');
}
