import type { CardStatus } from '#lib/server/store.ts';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(
  method: string,
  path: string,
  opts: { secret?: string; body?: unknown; keepalive?: boolean } = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: {
        ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(opts.secret ? { 'x-write-secret': opts.secret } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      keepalive: opts.keepalive,
    });
  } catch {
    throw new ApiError(0, 'Sin conexión. Comprueba tu internet.');
  }
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) throw new ApiError(res.status, json.error ?? `Error ${res.status}`);
  return json as T;
}

export interface SorteoRemote {
  data: string;
  version: number;
  cards: CardStatus[];
}

export const createSorteoRemote = (id: string, writeHash: string, data: string) =>
  call<{ version: number }>('POST', '/api/sorteos', { body: { id, writeHash, data } });

export const getSorteoRemote = (id: string) => call<SorteoRemote>('GET', `/api/sorteos/${id}`);

export const saveSorteoRemote = (
  id: string,
  secret: string,
  body: { data: string; version: number; cards?: { id: string; data: string }[] },
) => call<{ version: number }>('PUT', `/api/sorteos/${id}`, { secret, body });

export const deleteSorteoRemote = (id: string, secret: string) =>
  call<object>('DELETE', `/api/sorteos/${id}`, { secret });

export const markSentRemote = (id: string, secret: string, cardId: string) =>
  call<object>('POST', `/api/sorteos/${id}/enviado`, { secret, body: { cardId } });

export const getTarjetaRemote = (id: string) => call<{ data: string }>('GET', `/api/tarjetas/${id}`);

/** `keepalive`: el aviso llega aunque la persona cierre la página nada más descubrir su resultado. */
export const markSeenRemote = (id: string) =>
  call<object>('POST', `/api/tarjetas/${id}/visto`, { keepalive: true });
