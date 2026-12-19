/**
 * Lógica de la API, independiente de SvelteKit y de dónde se guarden los datos.
 * El servidor nunca descifra nada: valida formas y tamaños y comprueba permisos.
 */
import { hashWriteSecret } from '../core/crypto';
import type { Store } from './store';

export interface ApiResult {
  status: number;
  body?: unknown;
}

const json = (status: number, body?: unknown): ApiResult => ({ status, body });
const bad = (error: string) => json(400, { error });

export const LIMITS = {
  sorteoData: 200_000,
  cardData: 8_000,
  cards: 150,
  /** Un sorteo se borra si pasan 18 meses sin actividad. */
  retentionMs: 548 * 24 * 3600 * 1000,
};

const ID = /^[A-Za-z0-9_-]{22}$/; // 128 bits en base64url
const SECRET_HASH = /^[A-Za-z0-9_-]{43}$/; // 256 bits en base64url
const CIPHER = /^[A-Za-z0-9_-]+$/;

export const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const isCipher = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 16 && v.length <= max && CIPHER.test(v);

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** ¿El secreto de escritura enviado corresponde al hash guardado? */
async function authorized(store: Store, id: string, secret: string | null): Promise<ApiResult | null> {
  if (!isId(id)) return json(404);
  if (!secret || !SECRET_HASH.test(secret)) return json(401, { error: 'No autorizado' });
  const stored = await store.writeHash(id);
  if (stored === null) return json(404);
  const given = await hashWriteSecret(secret);
  return timingSafeEqual(stored, given) ? null : json(401, { error: 'No autorizado' });
}

function parseCards(raw: unknown): { id: string; data: string }[] | string | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length > LIMITS.cards) return 'Tarjetas inválidas';
  const seen = new Set<string>();
  const out: { id: string; data: string }[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') return 'Tarjetas inválidas';
    const { id, data } = c as Record<string, unknown>;
    if (!isId(id) || !isCipher(data, LIMITS.cardData) || seen.has(id)) return 'Tarjetas inválidas';
    seen.add(id);
    out.push({ id, data });
  }
  return out;
}

export async function createSorteo(store: Store, body: unknown, now: number): Promise<ApiResult> {
  const { id, writeHash, data } = (body ?? {}) as Record<string, unknown>;
  if (!isId(id) || typeof writeHash !== 'string' || !SECRET_HASH.test(writeHash)) {
    return bad('Datos inválidos');
  }
  if (!isCipher(data, LIMITS.sorteoData)) return bad('Datos inválidos');
  return (await store.create(id, writeHash, data, now)) ? json(201, { version: 1 }) : json(409, { error: 'Ya existe' });
}

export async function getSorteo(store: Store, id: string): Promise<ApiResult> {
  if (!isId(id)) return json(404);
  const s = await store.get(id);
  return s ? json(200, s) : json(404);
}

export async function updateSorteo(
  store: Store,
  id: string,
  secret: string | null,
  body: unknown,
  now: number,
): Promise<ApiResult> {
  const denied = await authorized(store, id, secret);
  if (denied) return denied;
  const { data, version, cards } = (body ?? {}) as Record<string, unknown>;
  if (!isCipher(data, LIMITS.sorteoData) || !Number.isInteger(version)) return bad('Datos inválidos');
  const parsed = parseCards(cards);
  if (typeof parsed === 'string') return bad(parsed);
  const r = await store.update(id, data, version as number, parsed, now);
  if (r === 'conflict') return json(409, { error: 'El sorteo se modificó desde otro dispositivo' });
  return json(200, { version: (version as number) + 1 });
}

export async function deleteSorteo(store: Store, id: string, secret: string | null): Promise<ApiResult> {
  const denied = await authorized(store, id, secret);
  if (denied) return denied;
  await store.remove(id);
  return json(200, {});
}

export async function markSent(
  store: Store,
  id: string,
  secret: string | null,
  body: unknown,
  now: number,
): Promise<ApiResult> {
  const denied = await authorized(store, id, secret);
  if (denied) return denied;
  const { cardId } = (body ?? {}) as Record<string, unknown>;
  if (!isId(cardId)) return bad('Datos inválidos');
  return (await store.markSent(id, cardId, now)) ? json(200, {}) : json(404);
}

export async function getTarjeta(store: Store, id: string): Promise<ApiResult> {
  if (!isId(id)) return json(404);
  const c = await store.card(id);
  return c ? json(200, c) : json(404);
}

export async function markSeen(store: Store, id: string, now: number): Promise<ApiResult> {
  if (!isId(id)) return json(404);
  await store.markSeen(id, now);
  return json(200, {});
}

/**
 * Borrado automático: de vez en cuando (1 de cada 50 creaciones) elimina los sorteos
 * sin actividad en 18 meses. Evita tener que programar una tarea aparte.
 */
export async function maybePurge(store: Store, now: number, random: () => number = Math.random): Promise<number> {
  if (random() >= 0.02) return 0;
  return store.purge(now - LIMITS.retentionMs);
}
