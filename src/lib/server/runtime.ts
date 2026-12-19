import { env } from 'cloudflare:workers';
import type { ApiResult } from './api';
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
