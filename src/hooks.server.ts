import type { Handle } from '@sveltejs/kit/hooks';

/** Cabeceras de seguridad para todas las respuestas (la CSP la añade SvelteKit). */
export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  const h = response.headers;
  h.set('referrer-policy', 'no-referrer');
  h.set('x-content-type-options', 'nosniff');
  h.set('x-frame-options', 'DENY');
  h.set('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  h.set('cross-origin-opener-policy', 'same-origin');
  h.set('cross-origin-resource-policy', 'same-origin');
  h.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  // Las páginas de participante llevan la llave en la URL: que nada las guarde en cachés compartidas.
  if (event.url.pathname.startsWith('/p/')) h.set('cache-control', 'no-store');
  return response;
};
