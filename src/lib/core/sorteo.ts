import { type Assignment, type Exclusion, MIN_PARTICIPANTS, draw, forbiddenPairs } from './draw';
import type { DrawResult } from './draw';
import type { Contact } from './contact';
import { createCardKey, encryptJson, randomId } from './crypto';
import { type Rng } from './random';

export const MAX_PARTICIPANTS = 100;
export const MAX_NAME = 40;

export interface Participant extends Contact {
  id: string;
  nombre: string;
  /** El organizador, si participa. */
  esOrganizador?: boolean;
  /** Tras sortear: id público de su tarjeta y la llave que la abre. */
  cardId?: string;
  cardKey?: string;
}

/** Todo lo que se guarda (cifrado) en el servidor para un sorteo. */
export interface SorteoData {
  v: 1;
  nombre: string;
  presupuesto?: string;
  fecha?: string;
  mensaje?: string;
  participants: Participant[];
  exclusions: Exclusion[];
  /** Presente solo si ya se ha sorteado. */
  assignments?: Assignment[];
  createdAt: number;
  /** Sorteo del que viene este (otro año): sus asignaciones no se repiten si `noRepetir`. */
  anterior?: { nombre: string; assignments: Assignment[] };
  noRepetir?: boolean;
}

/** Lo que ve cada participante al abrir su enlace. */
export interface CardPayload {
  v: 1;
  sorteo: string;
  para: string;
  regalaA: string;
  presupuesto?: string;
  fecha?: string;
  mensaje?: string;
}

export const isDrawn = (d: SorteoData): boolean => d.assignments !== undefined;

export function newSorteo(
  nombre: string,
  organizer?: { nombre: string },
  now = Date.now(),
): SorteoData {
  const data: SorteoData = { v: 1, nombre: nombre.trim(), participants: [], exclusions: [], createdAt: now };
  if (organizer) {
    data.participants.push({ id: randomId(), nombre: organizer.nombre.trim(), esOrganizador: true });
  }
  return data;
}

/** Quita el sorteo hecho (y sus enlaces): hay que volver a sortear. */
export function resetDraw(d: SorteoData): SorteoData {
  return {
    ...d,
    assignments: undefined,
    participants: d.participants.map(({ cardId: _c, cardKey: _k, ...rest }) => rest),
  };
}

export type EditResult = { ok: true; data: SorteoData } | { ok: false; error: string };

const sameName = (a: string, b: string) =>
  a.trim().toLocaleLowerCase('es') === b.trim().toLocaleLowerCase('es');

export function validateName(nombre: string, others: readonly string[]): string | null {
  const n = nombre.trim();
  if (!n) return 'Escribe un nombre';
  if (n.length > MAX_NAME) return `Máximo ${MAX_NAME} letras`;
  if (others.some((o) => sameName(o, n))) return `Ya hay alguien que se llama ${n}`;
  return null;
}

export function addParticipant(d: SorteoData, nombre: string, contact: Contact = {}): EditResult {
  if (d.participants.length >= MAX_PARTICIPANTS) {
    return { ok: false, error: `Máximo ${MAX_PARTICIPANTS} participantes` };
  }
  const error = validateName(nombre, d.participants.map((p) => p.nombre));
  if (error) return { ok: false, error };
  const base = isDrawn(d) ? resetDraw(d) : d;
  const p: Participant = { id: randomId(), nombre: nombre.trim(), ...contact };
  return { ok: true, data: { ...base, participants: [...base.participants, p] } };
}

export function updateParticipant(
  d: SorteoData,
  id: string,
  nombre: string,
  contact: Contact,
): EditResult {
  const me = d.participants.find((p) => p.id === id);
  if (!me) return { ok: false, error: 'No existe esa persona' };
  const error = validateName(nombre, d.participants.filter((p) => p.id !== id).map((p) => p.nombre));
  if (error) return { ok: false, error };
  const renamed = me.nombre !== nombre.trim();
  // Cambiar solo el contacto no invalida el sorteo; cambiar el nombre sí (va dentro de las tarjetas).
  const base = isDrawn(d) && renamed ? resetDraw(d) : d;
  const participants = base.participants.map((p) =>
    p.id === id ? { ...p, nombre: nombre.trim(), movil: contact.movil, correo: contact.correo } : p,
  );
  return { ok: true, data: { ...base, participants } };
}

export function removeParticipant(d: SorteoData, id: string): SorteoData {
  const base = isDrawn(d) ? resetDraw(d) : d;
  return {
    ...base,
    participants: base.participants.filter((p) => p.id !== id),
    exclusions: base.exclusions.filter((e) => e.giver !== id && e.receiver !== id),
  };
}

export function addExclusion(
  d: SorteoData,
  giver: string,
  receiver: string,
  mutual: boolean,
): EditResult {
  if (giver === receiver) return { ok: false, error: 'Elige dos personas distintas' };
  const known = new Set(d.participants.map((p) => p.id));
  if (!known.has(giver) || !known.has(receiver)) return { ok: false, error: 'No existe esa persona' };
  const base = isDrawn(d) ? resetDraw(d) : d;
  // Una regla nueva sustituye a las que ya cubría para esa pareja, sin duplicados.
  const rest = base.exclusions.filter(
    (e) =>
      !(
        (e.giver === giver && e.receiver === receiver) ||
        (e.giver === receiver && e.receiver === giver)
      ),
  );
  const exclusion: Exclusion = mutual ? { giver, receiver, mutual: true } : { giver, receiver };
  return { ok: true, data: { ...base, exclusions: [...rest, exclusion] } };
}

export function removeExclusion(d: SorteoData, index: number): SorteoData {
  const base = isDrawn(d) ? resetDraw(d) : d;
  return { ...base, exclusions: base.exclusions.filter((_, i) => i !== index) };
}

export function updateDetails(
  d: SorteoData,
  details: { nombre: string; presupuesto?: string; fecha?: string; mensaje?: string },
): SorteoData {
  // Cambiar los detalles invalida las tarjetas ya hechas (llevan una copia).
  const base = isDrawn(d) ? resetDraw(d) : d;
  return {
    ...base,
    nombre: details.nombre.trim() || base.nombre,
    presupuesto: details.presupuesto?.trim() || undefined,
    fecha: details.fecha?.trim() || undefined,
    mensaje: details.mensaje?.trim() || undefined,
  };
}

/**
 * Asignaciones del sorteo anterior que hay que evitar: solo las de personas que
 * siguen en este sorteo (quien entra o sale no cuenta).
 */
export function activePrevious(d: SorteoData): Assignment[] {
  if (!d.anterior || d.noRepetir === false) return [];
  const ids = new Set(d.participants.map((p) => p.id));
  return d.anterior.assignments.filter((a) => ids.has(a.giver) && ids.has(a.receiver));
}

/** ¿Se puede sortear con lo que hay? Mismo cálculo que el sorteo real, sin aleatoriedad visible. */
export function checkDrawable(d: SorteoData, previous: readonly Assignment[] = activePrevious(d)): DrawResult {
  return draw(
    d.participants.map((p) => p.id),
    forbiddenPairs(d.exclusions, previous),
  );
}

/** ¿Falla solo por no repetir lo del año pasado? (permitir repeticiones lo arreglaría) */
export function failsOnlyBecauseOfPrevious(d: SorteoData): boolean {
  return activePrevious(d).length > 0 && !checkDrawable(d).ok && checkDrawable(d, []).ok;
}

/** Mensaje claro, en español, para cada motivo por el que no se puede sortear. */
export function explainFailure(d: SorteoData, r: Exclude<DrawResult, { ok: true }>): string {
  const name = (id: string) => d.participants.find((p) => p.id === id)?.nombre ?? '?';
  if (r.reason !== 'too-few' && failsOnlyBecauseOfPrevious(d)) {
    return 'Con estas exclusiones y sin repetir lo del año pasado no hay forma de repartir a todos. Puedes permitir repeticiones o quitar alguna exclusión.';
  }
  switch (r.reason) {
    case 'too-few':
      return `Hacen falta al menos ${MIN_PARTICIPANTS} personas para sortear.`;
    case 'no-options':
      return `${r.blocked.map(name).join(' y ')} no podría regalar a nadie con estas exclusiones. Quita alguna.`;
    case 'no-solution':
      return d.participants.length === MIN_PARTICIPANTS && d.exclusions.some((e) => e.mutual)
        ? 'Con solo 3 personas no se puede excluir a nadie en los dos sentidos. Deja la exclusión en un solo sentido o añade más gente.'
        : 'Con estas exclusiones no hay forma de repartir a todos. Quita alguna o añade más gente.';
  }
}

export type DrawOutcome =
  | { ok: true; data: SorteoData; cards: { id: string; data: string }[] }
  | {
      ok: false;
      failure: Exclude<DrawResult, { ok: true }>;
      message: string;
      /** Permitir repeticiones del año pasado haría posible el sorteo. */
      canRelax: boolean;
    };

/**
 * Sortea y prepara las tarjetas cifradas (una por participante, cada una con su llave).
 * Por defecto evita repetir las asignaciones del sorteo anterior (si lo hay y `noRepetir` no está desactivado).
 */
export async function performDraw(
  d: SorteoData,
  options: { previous?: readonly Assignment[]; rng?: Rng } = {},
): Promise<DrawOutcome> {
  const ids = d.participants.map((p) => p.id);
  const previous = options.previous ?? activePrevious(d);
  const result = draw(ids, forbiddenPairs(d.exclusions, previous), options.rng);
  if (!result.ok) {
    return {
      ok: false,
      failure: result,
      message: explainFailure(d, result),
      canRelax: failsOnlyBecauseOfPrevious(d),
    };
  }

  const nameOf = new Map(d.participants.map((p) => [p.id, p.nombre]));
  const cards: { id: string; data: string }[] = [];
  const participants: Participant[] = [];
  for (const p of d.participants) {
    const a = result.assignments.find((x) => x.giver === p.id)!;
    const cardId = randomId();
    const { key, keyText } = await createCardKey();
    const payload: CardPayload = {
      v: 1,
      sorteo: d.nombre,
      para: p.nombre,
      regalaA: nameOf.get(a.receiver)!,
      presupuesto: d.presupuesto,
      fecha: d.fecha,
      mensaje: d.mensaje,
    };
    cards.push({ id: cardId, data: await encryptJson(key, payload, cardId) });
    participants.push({ ...p, cardId, cardKey: keyText });
  }
  return { ok: true, data: { ...d, participants, assignments: result.assignments }, cards };
}

/** Enlace personal (la llave va tras el `#`: el navegador no la envía al servidor). */
export function cardLink(origin: string, p: Participant): string | null {
  return p.cardId && p.cardKey ? `${origin}/p/${p.cardId}#${p.cardKey}` : null;
}

/** "Navidad 2026" → "Navidad 2027"; sin año, deja el mismo nombre. */
export function suggestNextName(nombre: string): string {
  return nombre.replace(/\b(20\d{2})\b/, (y) => String(Number(y) + 1));
}

/**
 * Sorteo nuevo (otro año) con la misma gente y exclusiones. Conserva los ids de los
 * participantes para poder saber quién regaló a quién el sorteo anterior.
 * Los enlaces y la fecha no se copian.
 */
export function deriveNext(
  d: SorteoData,
  options: { nombre: string; noRepetir: boolean },
  now = Date.now(),
): SorteoData {
  return {
    v: 1,
    nombre: options.nombre.trim() || d.nombre,
    presupuesto: d.presupuesto,
    mensaje: d.mensaje,
    participants: d.participants.map(({ cardId: _c, cardKey: _k, ...rest }) => ({ ...rest })),
    exclusions: d.exclusions.map((e) => ({ ...e })),
    createdAt: now,
    anterior: d.assignments ? { nombre: d.nombre, assignments: d.assignments.map((a) => ({ ...a })) } : undefined,
    noRepetir: options.noRepetir,
  };
}
