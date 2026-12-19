import { describe, expect, it } from 'vitest';
import { type Assignment, draw, forbiddenPairs } from '../src/lib/core/draw';
import { randomInt } from '../src/lib/core/random';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

/** Comprueba todas las propiedades que debe cumplir un sorteo válido. */
function expectValid(ids: string[], forbidden: Assignment[], a: Assignment[]) {
  expect(a).toHaveLength(ids.length);
  expect(a.map((x) => x.giver)).toEqual(ids); // en orden, uno por persona
  expect(new Set(a.map((x) => x.receiver))).toEqual(new Set(ids)); // cada uno recibe 1
  for (const { giver, receiver } of a) {
    expect(giver).not.toBe(receiver);
    expect(forbidden.some((f) => f.giver === giver && f.receiver === receiver)).toBe(false);
  }
}

/** Fuerza bruta: ¿existe alguna permutación válida? */
function bruteForceExists(n: number, banned: boolean[][]): boolean {
  const used = Array<boolean>(n).fill(false);
  const go = (g: number): boolean => {
    if (g === n) return true;
    for (let r = 0; r < n; r++) {
      if (used[r] || r === g || banned[g]![r]) continue;
      used[r] = true;
      if (go(g + 1)) return true;
      used[r] = false;
    }
    return false;
  };
  return go(0);
}

describe('draw', () => {
  it('rechaza menos de 3 participantes', () => {
    expect(draw(['a', 'b'])).toEqual({ ok: false, reason: 'too-few' });
  });

  it('rechaza identificadores repetidos y pares desconocidos', () => {
    expect(() => draw(['a', 'a', 'b'])).toThrow();
    expect(() => draw(['a', 'b', 'c'], [{ giver: 'a', receiver: 'zzz' }])).toThrow();
  });

  it('sin exclusiones: siempre válido, nadie a sí mismo (muchas pruebas)', () => {
    for (let n = 3; n <= 12; n++) {
      const ids = names(n);
      for (let t = 0; t < 200; t++) {
        const r = draw(ids);
        expect(r.ok).toBe(true);
        if (r.ok) expectValid(ids, [], r.assignments);
      }
    }
  });

  it('respeta exclusiones de un sentido y mutuas', () => {
    const ids = names(6);
    const forbidden = forbiddenPairs([
      { giver: 'p0', receiver: 'p1', mutual: true },
      { giver: 'p2', receiver: 'p3' },
      { giver: 'p4', receiver: 'p5', mutual: true },
    ]);
    expect(forbidden).toHaveLength(5);
    for (let t = 0; t < 500; t++) {
      const r = draw(ids, forbidden);
      expect(r.ok).toBe(true);
      if (r.ok) expectValid(ids, forbidden, r.assignments);
    }
  });

  it('no repite el sorteo anterior', () => {
    const ids = names(5);
    let previous: Assignment[] = [];
    for (let year = 0; year < 3; year++) {
      const forbidden = forbiddenPairs([], previous);
      const r = draw(ids, forbidden);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expectValid(ids, forbidden, r.assignments);
      previous = r.assignments;
    }
  });

  it('detecta a quien no puede regalar a nadie', () => {
    const ids = ['a', 'b', 'c'];
    const forbidden = forbiddenPairs([
      { giver: 'a', receiver: 'b' },
      { giver: 'a', receiver: 'c' },
    ]);
    expect(draw(ids, forbidden)).toEqual({ ok: false, reason: 'no-options', blocked: ['a'] });
  });

  it('detecta imposibles aunque cada uno tenga opciones', () => {
    // a y c solo pueden regalar a b → no hay reparto posible
    const ids = ['a', 'b', 'c'];
    const forbidden: Assignment[] = [
      { giver: 'a', receiver: 'c' },
      { giver: 'c', receiver: 'a' },
    ];
    expect(draw(ids, forbidden)).toEqual({ ok: false, reason: 'no-solution' });
  });

  it('con 3 personas una exclusión mutua es imposible; con 4 ya hay solución', () => {
    // Con 3 solo hay dos ciclos (a→b→c→a y a→c→b→a) y ambos usan algún sentido de a⇄b.
    const mutua = forbiddenPairs([{ giver: 'a', receiver: 'b', mutual: true }]);
    expect(draw(['a', 'b', 'c'], mutua)).toEqual({ ok: false, reason: 'no-solution' });
    // En un solo sentido sí se puede.
    const unSentido = forbiddenPairs([{ giver: 'a', receiver: 'b' }]);
    expect(draw(['a', 'b', 'c'], unSentido).ok).toBe(true);
    // Con 4 personas, la mutua ya tiene solución.
    for (let t = 0; t < 100; t++) {
      const r = draw(['a', 'b', 'c', 'd'], mutua);
      expect(r.ok).toBe(true);
      if (r.ok) expectValid(['a', 'b', 'c', 'd'], mutua, r.assignments);
    }
  });

  it('encuentra solución siempre que exista (contraste con fuerza bruta)', () => {
    let feasible = 0;
    let infeasible = 0;
    for (let t = 0; t < 1500; t++) {
      const n = 3 + randomInt(4); // 3..6
      const ids = names(n);
      const banned = ids.map(() => Array<boolean>(n).fill(false));
      const forbidden: Assignment[] = [];
      const density = 0.1 + randomInt(50) / 100;
      for (let g = 0; g < n; g++)
        for (let r = 0; r < n; r++)
          if (g !== r && randomInt(1000) / 1000 < density) {
            banned[g]![r] = true;
            forbidden.push({ giver: ids[g]!, receiver: ids[r]! });
          }
      const expected = bruteForceExists(n, banned);
      const got = draw(ids, forbidden);
      expect(got.ok).toBe(expected);
      if (got.ok) {
        feasible++;
        expectValid(ids, forbidden, got.assignments);
      } else infeasible++;
    }
    // el test es significativo solo si probó ambos casos
    expect(feasible).toBeGreaterThan(100);
    expect(infeasible).toBeGreaterThan(100);
  });

  it('es rápido con grupos grandes y muchas exclusiones', () => {
    const n = 60;
    const ids = names(n);
    const ex = Array.from({ length: n / 2 }, (_, i) => ({
      giver: ids[2 * i]!,
      receiver: ids[2 * i + 1]!,
      mutual: true,
    }));
    const forbidden = forbiddenPairs(ex);
    const t0 = performance.now();
    const r = draw(ids, forbidden);
    expect(r.ok).toBe(true);
    if (r.ok) expectValid(ids, forbidden, r.assignments);
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  it('el reparto no es siempre el mismo (con 3 personas salen los 2 posibles)', () => {
    const seen = new Map<string, number>();
    for (let t = 0; t < 600; t++) {
      const r = draw(['a', 'b', 'c']);
      if (!r.ok) throw new Error('debería haber solución');
      const k = r.assignments.map((x) => x.receiver).join('');
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    expect([...seen.keys()].sort()).toEqual(['bca', 'cab']);
    for (const c of seen.values()) expect(c).toBeGreaterThan(200); // ~50 % cada una
  });
});

describe('randomInt', () => {
  it('queda dentro del rango y cubre todos los valores', () => {
    const hit = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const x = randomInt(7);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(7);
      hit.add(x);
    }
    expect(hit.size).toBe(7);
  });
  it('rechaza rangos inválidos', () => {
    expect(() => randomInt(0)).toThrow();
    expect(() => randomInt(1.5)).toThrow();
  });
});
