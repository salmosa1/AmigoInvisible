/**
 * Almacenamiento del servidor. Solo guarda texto cifrado, identificadores
 * aleatorios, fechas y estados: nada legible.
 */
export interface CardRow {
  id: string;
  data: string;
}

export interface CardStatus {
  id: string;
  sentAt: number | null;
  seenAt: number | null;
}

export interface SorteoRecord {
  data: string;
  version: number;
  cards: CardStatus[];
}

export interface Store {
  /** `false` si ya existe un sorteo con ese id. */
  create(id: string, writeHash: string, data: string, now: number): Promise<boolean>;
  get(id: string): Promise<SorteoRecord | null>;
  writeHash(id: string): Promise<string | null>;
  /** Si se pasan `cards`, sustituyen a todas las anteriores (misma operación). */
  update(
    id: string,
    data: string,
    expectedVersion: number,
    cards: CardRow[] | undefined,
    now: number,
  ): Promise<'ok' | 'conflict'>;
  remove(id: string): Promise<void>;
  card(id: string): Promise<{ data: string } | null>;
  markSeen(cardId: string, now: number): Promise<void>;
  markSent(sorteoId: string, cardId: string, now: number): Promise<boolean>;
  /** Borra los sorteos sin actividad desde `olderThan`. Devuelve cuántos. */
  purge(olderThan: number): Promise<number>;
}

// ---------------------------------------------------------------- memoria (tests)

interface MemSorteo {
  writeHash: string;
  data: string;
  version: number;
  lastActivity: number;
}
interface MemCard extends CardStatus {
  sorteoId: string;
  data: string;
}

export class MemoryStore implements Store {
  sorteos = new Map<string, MemSorteo>();
  cards = new Map<string, MemCard>();

  async create(id: string, writeHash: string, data: string, now: number) {
    if (this.sorteos.has(id)) return false;
    this.sorteos.set(id, { writeHash, data, version: 1, lastActivity: now });
    return true;
  }
  async get(id: string) {
    const s = this.sorteos.get(id);
    if (!s) return null;
    const cards = [...this.cards.values()]
      .filter((c) => c.sorteoId === id)
      .map(({ id, sentAt, seenAt }) => ({ id, sentAt, seenAt }));
    return { data: s.data, version: s.version, cards };
  }
  async writeHash(id: string) {
    return this.sorteos.get(id)?.writeHash ?? null;
  }
  async update(id: string, data: string, expectedVersion: number, cards: CardRow[] | undefined, now: number) {
    const s = this.sorteos.get(id);
    if (!s || s.version !== expectedVersion) return 'conflict' as const;
    if (cards) {
      for (const [cid, c] of this.cards) if (c.sorteoId === id) this.cards.delete(cid);
      for (const c of cards) {
        this.cards.set(c.id, { id: c.id, sorteoId: id, data: c.data, sentAt: null, seenAt: null });
      }
    }
    s.data = data;
    s.version++;
    s.lastActivity = now;
    return 'ok' as const;
  }
  async remove(id: string) {
    this.sorteos.delete(id);
    for (const [cid, c] of this.cards) if (c.sorteoId === id) this.cards.delete(cid);
  }
  async card(id: string) {
    const c = this.cards.get(id);
    return c ? { data: c.data } : null;
  }
  async markSeen(cardId: string, now: number) {
    const c = this.cards.get(cardId);
    if (c && c.seenAt === null) c.seenAt = now;
  }
  async markSent(sorteoId: string, cardId: string, now: number) {
    const c = this.cards.get(cardId);
    if (!c || c.sorteoId !== sorteoId) return false;
    c.sentAt = now;
    return true;
  }
  async purge(olderThan: number) {
    let n = 0;
    for (const [id, s] of this.sorteos) {
      if (s.lastActivity < olderThan) {
        await this.remove(id);
        n++;
      }
    }
    return n;
  }
}

// ---------------------------------------------------------------- Cloudflare D1

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS sorteo (
     id TEXT PRIMARY KEY,
     write_hash TEXT NOT NULL,
     data TEXT NOT NULL,
     version INTEGER NOT NULL DEFAULT 1,
     created_at INTEGER NOT NULL,
     last_activity INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS tarjeta (
     id TEXT PRIMARY KEY,
     sorteo_id TEXT NOT NULL,
     data TEXT NOT NULL,
     sent_at INTEGER,
     seen_at INTEGER
   )`,
  `CREATE INDEX IF NOT EXISTS idx_tarjeta_sorteo ON tarjeta(sorteo_id)`,
  `CREATE INDEX IF NOT EXISTS idx_sorteo_actividad ON sorteo(last_activity)`,
];

const ready = new WeakMap<D1Database, Promise<unknown>>();

export class D1Store implements Store {
  constructor(private db: D1Database) {}

  /** Crea las tablas la primera vez: no hay que ejecutar migraciones a mano. */
  private async init() {
    const existing = ready.get(this.db);
    if (existing) return void (await existing);
    const p = this.db.batch(SCHEMA.map((sql) => this.db.prepare(sql)));
    ready.set(this.db, p);
    p.catch(() => ready.delete(this.db));
    await p;
  }

  async create(id: string, writeHash: string, data: string, now: number) {
    await this.init();
    const r = await this.db
      .prepare(
        `INSERT OR IGNORE INTO sorteo (id, write_hash, data, version, created_at, last_activity)
         VALUES (?1, ?2, ?3, 1, ?4, ?4)`,
      )
      .bind(id, writeHash, data, now)
      .run();
    return r.meta.changes === 1;
  }

  async get(id: string) {
    await this.init();
    const s = await this.db
      .prepare('SELECT data, version FROM sorteo WHERE id = ?1')
      .bind(id)
      .first<{ data: string; version: number }>();
    if (!s) return null;
    const rows = await this.db
      .prepare('SELECT id, sent_at, seen_at FROM tarjeta WHERE sorteo_id = ?1')
      .bind(id)
      .all<{ id: string; sent_at: number | null; seen_at: number | null }>();
    const cards = rows.results.map((r) => ({ id: r.id, sentAt: r.sent_at, seenAt: r.seen_at }));
    return { data: s.data, version: s.version, cards };
  }

  async writeHash(id: string) {
    await this.init();
    const r = await this.db
      .prepare('SELECT write_hash FROM sorteo WHERE id = ?1')
      .bind(id)
      .first<{ write_hash: string }>();
    return r?.write_hash ?? null;
  }

  async update(id: string, data: string, expectedVersion: number, cards: CardRow[] | undefined, now: number) {
    await this.init();
    const db = this.db;
    // Todo en una transacción (batch). Cada paso solo actúa si la versión sigue siendo la esperada.
    const stmts: D1PreparedStatement[] = [];
    if (cards) {
      stmts.push(
        db
          .prepare(
            `DELETE FROM tarjeta WHERE sorteo_id = ?1
               AND EXISTS (SELECT 1 FROM sorteo WHERE id = ?1 AND version = ?2)`,
          )
          .bind(id, expectedVersion),
      );
      for (const c of cards) {
        stmts.push(
          db
            .prepare(
              `INSERT INTO tarjeta (id, sorteo_id, data)
               SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM sorteo WHERE id = ?2 AND version = ?4)`,
            )
            .bind(c.id, id, c.data, expectedVersion),
        );
      }
    }
    stmts.push(
      db
        .prepare(
          `UPDATE sorteo SET data = ?1, version = version + 1, last_activity = ?2
           WHERE id = ?3 AND version = ?4`,
        )
        .bind(data, now, id, expectedVersion),
    );
    const results = await db.batch(stmts);
    return results[results.length - 1]!.meta.changes === 1 ? ('ok' as const) : ('conflict' as const);
  }

  async remove(id: string) {
    await this.init();
    await this.db.batch([
      this.db.prepare('DELETE FROM tarjeta WHERE sorteo_id = ?1').bind(id),
      this.db.prepare('DELETE FROM sorteo WHERE id = ?1').bind(id),
    ]);
  }

  async card(id: string) {
    await this.init();
    return this.db.prepare('SELECT data FROM tarjeta WHERE id = ?1').bind(id).first<{ data: string }>();
  }

  async markSeen(cardId: string, now: number) {
    await this.init();
    await this.db
      .prepare('UPDATE tarjeta SET seen_at = ?1 WHERE id = ?2 AND seen_at IS NULL')
      .bind(now, cardId)
      .run();
  }

  async markSent(sorteoId: string, cardId: string, now: number) {
    await this.init();
    const r = await this.db
      .prepare('UPDATE tarjeta SET sent_at = ?1 WHERE id = ?2 AND sorteo_id = ?3')
      .bind(now, cardId, sorteoId)
      .run();
    return r.meta.changes === 1;
  }

  async purge(olderThan: number) {
    await this.init();
    const old = `(SELECT id FROM sorteo WHERE last_activity < ?1)`;
    const res = await this.db.batch([
      this.db.prepare(`DELETE FROM tarjeta WHERE sorteo_id IN ${old}`).bind(olderThan),
      this.db.prepare('DELETE FROM sorteo WHERE last_activity < ?1').bind(olderThan),
    ]);
    return res[1]!.meta.changes;
  }
}
