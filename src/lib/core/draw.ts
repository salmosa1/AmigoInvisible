import { type Rng, randomInt, shuffle } from './random';

/** "giver regala a receiver". */
export interface Assignment {
  giver: string;
  receiver: string;
}

/**
 * Exclusión tal y como la ve el usuario: "giver no puede regalar a receiver",
 * y si `mutual` es true (valor por defecto en la interfaz), también al revés.
 */
export interface Exclusion {
  giver: string;
  receiver: string;
  mutual?: boolean;
}

export const MIN_PARTICIPANTS = 3;

export type DrawResult =
  | { ok: true; assignments: Assignment[] }
  | { ok: false; reason: 'too-few' }
  /** Hay participantes que no pueden regalar a nadie (ids en `blocked`). */
  | { ok: false; reason: 'no-options'; blocked: string[] }
  /** Cada uno tiene opciones, pero no hay forma de repartir a todos a la vez. */
  | { ok: false; reason: 'no-solution' };

/**
 * Convierte las exclusiones del usuario (y, opcionalmente, las asignaciones
 * del sorteo anterior) en pares prohibidos "giver→receiver" de un solo sentido.
 */
export function forbiddenPairs(
  exclusions: readonly Exclusion[],
  previous: readonly Assignment[] = [],
): Assignment[] {
  const out: Assignment[] = [];
  for (const e of exclusions) {
    out.push({ giver: e.giver, receiver: e.receiver });
    if (e.mutual) out.push({ giver: e.receiver, receiver: e.giver });
  }
  for (const p of previous) out.push({ giver: p.giver, receiver: p.receiver });
  return out;
}

/**
 * Sortea el amigo invisible.
 *
 * - Nadie se regala a sí mismo ni a nadie de sus pares prohibidos.
 * - Cada persona regala a una y recibe de una (es una permutación).
 * - Si existe alguna solución, la encuentra siempre: se comprueba con un
 *   emparejamiento máximo (Kuhn) tras cada elección, así que nunca hay
 *   callejones sin salida ni tiempos exponenciales.
 *
 * @param ids        identificadores únicos de los participantes
 * @param forbidden  pares prohibidos (ver `forbiddenPairs`)
 * @param rng        generador aleatorio (criptográfico por defecto)
 */
export function draw(
  ids: readonly string[],
  forbidden: readonly Assignment[] = [],
  rng: Rng = randomInt,
): DrawResult {
  if (new Set(ids).size !== ids.length) throw new Error('Identificadores repetidos');
  if (ids.length < MIN_PARTICIPANTS) return { ok: false, reason: 'too-few' };

  const n = ids.length;
  const index = new Map(ids.map((id, i) => [id, i]));
  const ban: Set<number>[] = ids.map(() => new Set<number>());
  for (const { giver, receiver } of forbidden) {
    const g = index.get(giver);
    const r = index.get(receiver);
    if (g === undefined || r === undefined) {
      throw new Error(`Par prohibido con participante desconocido: ${giver}→${receiver}`);
    }
    ban[g]!.add(r);
  }

  // allowed[g] = receptores posibles de g
  const allowed: number[][] = ids.map((_, g) => {
    const list: number[] = [];
    for (let r = 0; r < n; r++) if (r !== g && !ban[g]!.has(r)) list.push(r);
    return list;
  });

  const blocked = ids.filter((_, g) => allowed[g]!.length === 0);
  if (blocked.length > 0) return { ok: false, reason: 'no-options', blocked };

  /** ¿Pueden los `givers` repartirse entre los receptores libres? (Kuhn) */
  const canComplete = (givers: readonly number[], taken: ReadonlySet<number>): boolean => {
    const matchOfReceiver = new Map<number, number>();
    const tryAugment = (g: number, seen: Set<number>): boolean => {
      for (const r of allowed[g]!) {
        if (taken.has(r) || seen.has(r)) continue;
        seen.add(r);
        const other = matchOfReceiver.get(r);
        if (other === undefined || tryAugment(other, seen)) {
          matchOfReceiver.set(r, g);
          return true;
        }
      }
      return false;
    };
    for (const g of givers) if (!tryAugment(g, new Set())) return false;
    return true;
  };

  const order = shuffle(
    ids.map((_, i) => i),
    rng,
  );
  if (!canComplete(order, new Set())) return { ok: false, reason: 'no-solution' };

  const taken = new Set<number>();
  const result: Assignment[] = [];
  for (let k = 0; k < order.length; k++) {
    const g = order[k]!;
    const rest = order.slice(k + 1);
    let chosen = -1;
    for (const r of shuffle(allowed[g]!, rng)) {
      if (taken.has(r)) continue;
      taken.add(r);
      if (canComplete(rest, taken)) {
        chosen = r;
        break;
      }
      taken.delete(r);
    }
    // Como había solución antes de elegir, siempre habrá algún candidato válido.
    if (chosen < 0) throw new Error('Invariante rota: no se encontró receptor');
    result.push({ giver: ids[g]!, receiver: ids[chosen]! });
  }

  // Devolver en el orden original de los participantes.
  result.sort((a, b) => index.get(a.giver)! - index.get(b.giver)!);
  return { ok: true, assignments: result };
}
