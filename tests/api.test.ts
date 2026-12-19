import { beforeEach, describe, expect, it } from 'vitest';
import { deriveOrganizerKeys, encryptJson, hashWriteSecret, randomId } from '../src/lib/core/crypto';
import {
  LIMITS,
  createSorteo,
  deleteSorteo,
  getSorteo,
  getTarjeta,
  markSeen,
  maybePurge,
  markSent,
  updateSorteo,
} from '../src/lib/server/api';
import { MemoryStore } from '../src/lib/server/store';

const FAST = 1000;
const NOW = 1_700_000_000_000;
const CODE = 'K7P2-9XQM-4HTR-W8NC';

let store: MemoryStore;
let keys: Awaited<ReturnType<typeof deriveOrganizerKeys>>;
let cipher: (v: unknown) => Promise<string>;

beforeEach(async () => {
  store = new MemoryStore();
  keys = await deriveOrganizerKeys(CODE, FAST);
  cipher = (v) => encryptJson(keys.encryptionKey, v, keys.sorteoId);
});

async function create(extra: Record<string, unknown> = {}) {
  return createSorteo(
    store,
    {
      id: keys.sorteoId,
      writeHash: await hashWriteSecret(keys.writeSecret),
      data: await cipher({ nombre: 'Navidad' }),
      ...extra,
    },
    NOW,
  );
}

describe('crear y leer', () => {
  it('crea y devuelve lo mismo que se guardó, sin interpretarlo', async () => {
    expect((await create()).status).toBe(201);
    const r = await getSorteo(store, keys.sorteoId);
    expect(r.status).toBe(200);
    expect((r.body as { version: number; cards: unknown[] }).version).toBe(1);
  });

  it('no deja crear dos veces el mismo id', async () => {
    await create();
    expect((await create()).status).toBe(409);
  });

  it('rechaza entradas mal formadas', async () => {
    for (const extra of [
      { id: 'corto' },
      { id: undefined },
      { writeHash: 'x' },
      { data: '' },
      { data: 'contiene espacios y ñ' },
      { data: 'a'.repeat(LIMITS.sorteoData + 1) },
    ]) {
      expect((await create(extra)).status, JSON.stringify(extra).slice(0, 40)).toBe(400);
    }
    expect((await createSorteo(store, null, NOW)).status).toBe(400);
    expect((await createSorteo(store, 'texto', NOW)).status).toBe(400);
  });

  it('un sorteo inexistente o con id inválido da 404', async () => {
    expect((await getSorteo(store, randomId())).status).toBe(404);
    expect((await getSorteo(store, '../../etc/passwd')).status).toBe(404);
  });
});

describe('permisos de escritura', () => {
  beforeEach(async () => {
    await create();
  });
  const body = async (version = 1, extra: object = {}) => ({ data: await cipher({ v: 2 }), version, ...extra });

  it('solo con el secreto correcto', async () => {
    expect((await updateSorteo(store, keys.sorteoId, null, await body(), NOW)).status).toBe(401);
    expect((await updateSorteo(store, keys.sorteoId, 'x', await body(), NOW)).status).toBe(401);
    const other = await deriveOrganizerKeys('K7P2-9XQM-4HTR-W8ND', FAST);
    expect((await updateSorteo(store, keys.sorteoId, other.writeSecret, await body(), NOW)).status).toBe(401);
    expect((await updateSorteo(store, keys.sorteoId, keys.writeSecret, await body(), NOW)).status).toBe(200);
  });

  it('el servidor guarda el hash, nunca el secreto', async () => {
    const stored = await store.writeHash(keys.sorteoId);
    expect(stored).not.toBe(keys.writeSecret);
    expect(stored).toBe(await hashWriteSecret(keys.writeSecret));
  });

  it('sorteo inexistente: 404 aunque el secreto sea válido', async () => {
    expect((await updateSorteo(store, randomId(), keys.writeSecret, await body(), NOW)).status).toBe(404);
  });

  it('detecta ediciones simultáneas (409) y sube la versión', async () => {
    expect((await updateSorteo(store, keys.sorteoId, keys.writeSecret, await body(1), NOW)).body).toEqual({ version: 2 });
    expect((await updateSorteo(store, keys.sorteoId, keys.writeSecret, await body(1), NOW)).status).toBe(409);
    expect((await updateSorteo(store, keys.sorteoId, keys.writeSecret, await body(2), NOW)).status).toBe(200);
  });

  it('valida versión y datos', async () => {
    const ok = await body();
    for (const bad of [{ ...ok, version: 'uno' }, { ...ok, version: 1.5 }, { ...ok, data: '' }, null]) {
      expect((await updateSorteo(store, keys.sorteoId, keys.writeSecret, bad, NOW)).status).toBe(400);
    }
  });

  it('borrar exige el secreto y elimina también las tarjetas', async () => {
    const card = { id: randomId(), data: await cipher('tarjeta') };
    await updateSorteo(store, keys.sorteoId, keys.writeSecret, await body(1, { cards: [card] }), NOW);
    expect((await deleteSorteo(store, keys.sorteoId, 'x')).status).toBe(401);
    expect((await getTarjeta(store, card.id)).status).toBe(200);
    expect((await deleteSorteo(store, keys.sorteoId, keys.writeSecret)).status).toBe(200);
    expect((await getSorteo(store, keys.sorteoId)).status).toBe(404);
    expect((await getTarjeta(store, card.id)).status).toBe(404);
  });
});

describe('tarjetas', () => {
  const mk = async (n: number) =>
    Promise.all(Array.from({ length: n }, async () => ({ id: randomId(), data: await cipher('x'.repeat(50)) })));

  beforeEach(async () => {
    await create();
  });

  it('se guardan junto al sorteo y se sustituyen al volver a sortear', async () => {
    const first = await mk(3);
    await updateSorteo(store, keys.sorteoId, keys.writeSecret, { data: await cipher(1), version: 1, cards: first }, NOW);
    const second = await mk(3);
    await updateSorteo(store, keys.sorteoId, keys.writeSecret, { data: await cipher(2), version: 2, cards: second }, NOW);
    expect((await getTarjeta(store, first[0]!.id)).status).toBe(404);
    expect((await getTarjeta(store, second[0]!.id)).status).toBe(200);
    const s = (await getSorteo(store, keys.sorteoId)).body as { cards: { id: string }[] };
    expect(s.cards.map((c) => c.id).sort()).toEqual(second.map((c) => c.id).sort());
  });

  it('sin `cards` no se tocan las existentes', async () => {
    const cards = await mk(2);
    await updateSorteo(store, keys.sorteoId, keys.writeSecret, { data: await cipher(1), version: 1, cards }, NOW);
    await updateSorteo(store, keys.sorteoId, keys.writeSecret, { data: await cipher(2), version: 2 }, NOW);
    expect((await getTarjeta(store, cards[0]!.id)).status).toBe(200);
  });

  it('rechaza tarjetas inválidas, repetidas, demasiado grandes o demasiadas', async () => {
    const [c] = await mk(1);
    const attempts: unknown[] = [
      'no-es-lista',
      [{ id: 'x', data: c!.data }],
      [c, c],
      [{ id: randomId(), data: 'a'.repeat(LIMITS.cardData + 1) }],
      [{ id: randomId() }],
      [null],
      await mk(LIMITS.cards + 1),
    ];
    for (const cards of attempts) {
      const r = await updateSorteo(store, keys.sorteoId, keys.writeSecret, { data: await cipher(1), version: 1, cards }, NOW);
      expect(r.status).toBe(400);
    }
  });

  it('"visto" se marca una sola vez y sin autenticación; "enviado" exige permiso', async () => {
    const [c] = await mk(1);
    await updateSorteo(store, keys.sorteoId, keys.writeSecret, { data: await cipher(1), version: 1, cards: [c] }, NOW);
    await markSeen(store, c!.id, 111);
    await markSeen(store, c!.id, 222);
    expect((await markSeen(store, 'nope', 5)).status).toBe(404);
    expect((await markSent(store, keys.sorteoId, null, { cardId: c!.id }, 333)).status).toBe(401);
    expect((await markSent(store, keys.sorteoId, keys.writeSecret, { cardId: c!.id }, 333)).status).toBe(200);
    expect((await markSent(store, keys.sorteoId, keys.writeSecret, { cardId: randomId() }, 333)).status).toBe(404);
    expect((await markSent(store, keys.sorteoId, keys.writeSecret, {}, 333)).status).toBe(400);
    const s = (await getSorteo(store, keys.sorteoId)).body as { cards: { seenAt: number; sentAt: number }[] };
    expect(s.cards[0]).toMatchObject({ seenAt: 111, sentAt: 333 });
  });
});

describe('borrado automático', () => {
  it('elimina los sorteos sin actividad en 18 meses y conserva los demás', async () => {
    await create();
    expect(await store.purge(NOW - 1)).toBe(0);
    const later = NOW + LIMITS.retentionMs + 1;
    expect(await store.purge(later - LIMITS.retentionMs)).toBe(1);
    expect((await getSorteo(store, keys.sorteoId)).status).toBe(404);
  });
});

describe('borrado oportunista', () => {
  it('solo actúa con probabilidad 1/50 y borra lo caducado', async () => {
    await create();
    const later = NOW + LIMITS.retentionMs + 1;
    expect(await maybePurge(store, later, () => 0.5)).toBe(0); // no toca
    expect((await getSorteo(store, keys.sorteoId)).status).toBe(200);
    expect(await maybePurge(store, later, () => 0.01)).toBe(1); // toca
    expect((await getSorteo(store, keys.sorteoId)).status).toBe(404);
  });
  it('no borra sorteos con actividad reciente', async () => {
    await create();
    expect(await maybePurge(store, NOW + 1000, () => 0)).toBe(0);
    expect((await getSorteo(store, keys.sorteoId)).status).toBe(200);
  });
});
