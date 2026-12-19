import { env } from 'cloudflare:workers';
import { type ApiResult, maybePurge } from './api.ts';
import { D1Store, type Store } from './store';

export function getStore(): Store {
  return new D1Store(env.DB);
}

/** Convierte el resultado de la API en una respuesta HTTP sin caché. */
export function respond(r: ApiResult): Response {
  return new Response(r.body === undefined ? null : JSON.stringify(r.body), {
    status: r.status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

/** Lee un cuerpo JSON pequeño; devuelve `undefined` si es inválido o demasiado grande. */
export async function readJson(request: Request, maxBytes = 400_000): Promise<unknown> {
  const text = await request.text();
  if (text.length > maxBytes) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export type LimitKind = 'create' | 'write' | 'read';

/**
 * Límite de peticiones por IP. Devuelve una respuesta 429 si se ha pasado, o `null` si puede seguir.
 * La IP solo se usa como clave del limitador de Cloudflare: no se guarda en ningún sitio.
 */
export async function limited(request: Request, kind: LimitKind): Promise<Response | null> {
  const limiter = { create: env.LIMIT_CREATE, write: env.LIMIT_WRITE, read: env.LIMIT_READ }[kind];
  const key = request.headers.get('cf-connecting-ip') ?? 'local';
  const { success } = await limiter.limit({ key });
  if (success) return null;
  return new Response(JSON.stringify({ error: 'Demasiadas peticiones seguidas. Espera un minuto e inténtalo de nuevo.' }), {
    status: 429,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '60' },
  });
}

export const purgeSometimes = (store: Store) => maybePurge(store, Date.now()).catch(() => 0);
