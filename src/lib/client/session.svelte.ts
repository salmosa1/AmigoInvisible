import {
  type OrganizerKeys,
  decryptJson,
  deriveOrganizerKeys,
  encryptJson,
  hashWriteSecret,
  normalizeOrganizerCode,
} from '#lib/core/crypto.ts';
import { type SorteoData, isDrawn } from '#lib/core/sorteo.ts';
import {
  ApiError,
  createSorteoRemote,
  deleteSorteoRemote,
  getSorteoRemote,
  markSentRemote,
  saveSorteoRemote,
} from './api.ts';
import type { CardStatus } from '#lib/server/store.ts';

export type SaveState = 'saved' | 'saving' | 'error' | 'conflict';

/**
 * Sorteo abierto por el organizador. Guarda cada cambio cifrado en el servidor
 * (en segundo plano, sin hacer esperar a la pantalla).
 */
export class Session {
  data = $state<SorteoData>() as SorteoData;
  cards = $state<CardStatus[]>([]);
  saveState = $state<SaveState>('saved');
  saveError = $state('');

  private version = 1;
  private dirty = false;
  private flushing = false;
  private pendingCards: { id: string; data: string }[] | undefined;

  private constructor(
    readonly code: string,
    private keys: OrganizerKeys,
    data: SorteoData,
  ) {
    this.data = data;
  }

  /** Crea un sorteo nuevo en el servidor. */
  static async create(code: string, data: SorteoData): Promise<Session> {
    const keys = await deriveOrganizerKeys(code);
    const cipher = await encryptJson(keys.encryptionKey, data, keys.sorteoId);
    await createSorteoRemote(keys.sorteoId, await hashWriteSecret(keys.writeSecret), cipher);
    return new Session(normalizeOrganizerCode(code)!, keys, data);
  }

  /** Abre un sorteo existente con su código. `null` si no existe. */
  static async open(code: string): Promise<Session | null> {
    const normalized = normalizeOrganizerCode(code);
    if (!normalized) throw new Error('Código inválido');
    const keys = await deriveOrganizerKeys(normalized);
    let remote;
    try {
      remote = await getSorteoRemote(keys.sorteoId);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
    const data = await decryptJson<SorteoData>(keys.encryptionKey, remote.data, keys.sorteoId);
    const s = new Session(normalized, keys, data);
    s.version = remote.version;
    s.cards = remote.cards;
    return s;
  }

  /** Aplica un cambio al momento y lo guarda en segundo plano. */
  update(next: SorteoData, cards?: { id: string; data: string }[]) {
    // Si se deshace un sorteo, sus enlaces dejan de funcionar también en el servidor.
    if (cards === undefined && isDrawn(this.data) && !isDrawn(next)) cards = [];
    this.data = next;
    if (cards) this.pendingCards = cards;
    this.dirty = true;
    void this.flush();
  }

  retry() {
    this.dirty = true;
    void this.flush();
  }

  private async flush() {
    if (this.flushing) return;
    this.flushing = true;
    this.saveState = 'saving';
    try {
      while (this.dirty) {
        this.dirty = false;
        const cards = this.pendingCards;
        this.pendingCards = undefined;
        try {
          const cipher = await encryptJson(
            this.keys.encryptionKey,
            $state.snapshot(this.data),
            this.keys.sorteoId,
          );
          const r = await saveSorteoRemote(this.keys.sorteoId, this.keys.writeSecret, {
            data: cipher,
            version: this.version,
            cards,
          });
          this.version = r.version;
          if (cards) await this.refreshCards();
        } catch (e) {
          this.dirty = true;
          if (cards && !this.pendingCards) this.pendingCards = cards;
          throw e;
        }
      }
      this.saveState = 'saved';
      this.saveError = '';
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        this.dirty = false;
        this.saveState = 'conflict';
        this.saveError = 'Este sorteo se ha modificado desde otro dispositivo. Recarga la página.';
      } else {
        this.saveState = 'error';
        this.saveError = e instanceof Error ? e.message : 'No se pudo guardar';
      }
    } finally {
      this.flushing = false;
    }
  }

  /** Actualiza los estados (enviado / visto) desde el servidor. */
  async refreshCards() {
    try {
      const remote = await getSorteoRemote(this.keys.sorteoId);
      this.cards = remote.cards;
    } catch {
      /* se reintenta en la siguiente actualización */
    }
  }

  async markSent(cardId: string) {
    await markSentRemote(this.keys.sorteoId, this.keys.writeSecret, cardId);
    await this.refreshCards();
  }

  async remove() {
    await deleteSorteoRemote(this.keys.sorteoId, this.keys.writeSecret);
  }
}
