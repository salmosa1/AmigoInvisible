/** Generador de enteros en [0, max). Inyectable para poder probar. */
export type Rng = (maxExclusive: number) => number;

/**
 * Entero aleatorio uniforme en [0, max) con aleatoriedad criptográfica
 * (`crypto.getRandomValues`) y muestreo por rechazo, sin sesgo de módulo.
 */
export const randomInt: Rng = (max) => {
  if (!Number.isInteger(max) || max <= 0 || max > 0x1_0000_0000) {
    throw new RangeError(`max inválido: ${max}`);
  }
  const limit = 0x1_0000_0000 - (0x1_0000_0000 % max);
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    const x = buf[0]!;
    if (x < limit) return x % max;
  }
};

/** Baraja Fisher-Yates (devuelve una copia). */
export function shuffle<T>(items: readonly T[], rng: Rng = randomInt): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  crypto.getRandomValues(out);
  return out;
}
