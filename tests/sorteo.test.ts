import { describe, expect, it } from 'vitest';
import { parseContact } from '../src/lib/core/contact';
import { decryptJson, importCardKey } from '../src/lib/core/crypto';
import {
  type CardPayload,
  type SorteoData,
  activePrevious,
  addExclusion,
  addParticipant,
  cardLink,
  checkDrawable,
  deriveNext,
  explainFailure,
  failsOnlyBecauseOfPrevious,
  isDrawn,
  newSorteo,
  performDraw,
  removeExclusion,
  removeParticipant,
  suggestNextName,
  updateDetails,
  updateParticipant,
} from '../src/lib/core/sorteo';

function build(names: string[], organizer?: string): SorteoData {
  let d = newSorteo('Navidad', organizer ? { nombre: organizer } : undefined);
  for (const n of names) {
    const r = addParticipant(d, n);
    if (!r.ok) throw new Error(r.error);
    d = r.data;
  }
  return d;
}
const id = (d: SorteoData, nombre: string) => d.participants.find((p) => p.nombre === nombre)!.id;

describe('parseContact', () => {
  it('vacío, correo, móvil español y extranjero', () => {
    expect(parseContact('  ')).toEqual({ ok: true, contact: {} });
    expect(parseContact('Ana@Correo.com')).toEqual({ ok: true, contact: { correo: 'ana@correo.com' } });
    expect(parseContact('600 11 22 33')).toEqual({ ok: true, contact: { movil: '+34600112233' } });
    expect(parseContact('+34 600-112-233')).toEqual({ ok: true, contact: { movil: '+34600112233' } });
    expect(parseContact('0034600112233')).toEqual({ ok: true, contact: { movil: '+34600112233' } });
    expect(parseContact('+351 912 345 678')).toEqual({ ok: true, contact: { movil: '+351912345678' } });
  });
  it('rechaza lo que no es ni móvil ni correo', () => {
    for (const bad of ['ana@', 'ana@correo', 'hola', '12345', '5 600 11 22 33', '+34', '600+112233']) {
      expect(parseContact(bad).ok, bad).toBe(false);
    }
  });
});

describe('edición del sorteo', () => {
  it('el organizador entra como participante', () => {
    const d = build(['Luis'], 'Ana');
    expect(d.participants.map((p) => p.nombre)).toEqual(['Ana', 'Luis']);
    expect(d.participants[0]!.esOrganizador).toBe(true);
  });

  it('no admite nombres vacíos, largos ni repetidos (sin distinguir mayúsculas)', () => {
    const d = build(['Ana']);
    expect(addParticipant(d, '  ').ok).toBe(false);
    expect(addParticipant(d, 'ana').ok).toBe(false);
    expect(addParticipant(d, 'x'.repeat(41)).ok).toBe(false);
    expect(addParticipant(d, ' Luis ').ok).toBe(true);
  });

  it('borrar a alguien borra sus exclusiones', () => {
    let d = build(['Ana', 'Luis', 'Eva']);
    const r = addExclusion(d, id(d, 'Ana'), id(d, 'Luis'), true);
    if (!r.ok) throw new Error();
    d = removeParticipant(r.data, id(d, 'Luis'));
    expect(d.exclusions).toEqual([]);
    expect(d.participants).toHaveLength(2);
  });

  it('las exclusiones no se duplican: la nueva sustituye a la anterior de la pareja', () => {
    let d = build(['Ana', 'Luis', 'Eva']);
    const a = id(d, 'Ana');
    const l = id(d, 'Luis');
    for (const [g, r, m] of [[a, l, false], [l, a, false], [a, l, true]] as const) {
      const res = addExclusion(d, g, r, m);
      if (!res.ok) throw new Error();
      d = res.data;
    }
    expect(d.exclusions).toEqual([{ giver: a, receiver: l, mutual: true }]);
    expect(addExclusion(d, a, a, false).ok).toBe(false);
    expect(addExclusion(d, a, 'nadie', false).ok).toBe(false);
    expect(removeExclusion(d, 0).exclusions).toEqual([]);
  });
});

describe('performDraw', () => {
  it('genera una tarjeta cifrada por persona que solo su llave abre', async () => {
    const d = build(['Luis', 'Eva', 'Pepe'], 'Ana');
    const out = await performDraw(d);
    if (!out.ok) throw new Error(out.message);
    expect(isDrawn(out.data)).toBe(true);
    expect(out.cards).toHaveLength(4);

    const seenReceivers = new Set<string>();
    for (const p of out.data.participants) {
      const card = out.cards.find((c) => c.id === p.cardId)!;
      const payload = await decryptJson<CardPayload>(await importCardKey(p.cardKey!), card.data, p.cardId!);
      expect(payload.para).toBe(p.nombre);
      expect(payload.regalaA).not.toBe(p.nombre);
      expect(payload.sorteo).toBe('Navidad');
      seenReceivers.add(payload.regalaA);
      // la llave de otra persona no abre esta tarjeta
      const other = out.data.participants.find((q) => q.id !== p.id)!;
      await expect(
        decryptJson(await importCardKey(other.cardKey!), card.data, p.cardId!),
      ).rejects.toThrow('decrypt-failed');
      // el servidor solo vería esto: ningún nombre en claro
      expect(card.data).not.toMatch(/Ana|Luis|Eva|Pepe|Navidad/);
    }
    expect(seenReceivers.size).toBe(4); // cada uno recibe exactamente de uno
  });

  it('respeta exclusiones y no repetir anterior', async () => {
    let d = build(['Luis', 'Eva', 'Pepe'], 'Ana');
    const r = addExclusion(d, id(d, 'Ana'), id(d, 'Luis'), true);
    if (!r.ok) throw new Error();
    d = r.data;
    let previous = undefined as Awaited<ReturnType<typeof performDraw>> | undefined;
    for (let year = 0; year < 3; year++) {
      const out = await performDraw(d, { previous: previous?.ok ? previous.data.assignments : [] });
      if (!out.ok) throw new Error(out.message);
      for (const a of out.data.assignments!) {
        expect([id(d, 'Ana') + id(d, 'Luis'), id(d, 'Luis') + id(d, 'Ana')]).not.toContain(a.giver + a.receiver);
        const before = previous?.ok ? previous.data.assignments! : [];
        expect(before.some((b) => b.giver === a.giver && b.receiver === a.receiver)).toBe(false);
      }
      previous = out;
    }
  });

  it('explica en español por qué no se puede', async () => {
    let d = build(['Luis', 'Eva']);
    let out = await performDraw(d);
    expect(!out.ok && out.message).toMatch(/al menos 3/);

    d = build(['Luis', 'Eva'], 'Ana');
    const a = id(d, 'Ana');
    d = (addExclusion(d, a, id(d, 'Luis'), true) as { ok: true; data: SorteoData }).data;
    out = await performDraw(d);
    expect(!out.ok && out.message).toMatch(/3 personas.*un solo sentido/);

    d = build(['Luis', 'Eva', 'Pepe'], 'Ana');
    for (const n of ['Luis', 'Eva', 'Pepe']) {
      d = (addExclusion(d, id(d, 'Ana'), id(d, n), false) as { ok: true; data: SorteoData }).data;
    }
    const check = checkDrawable(d);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(explainFailure(d, check)).toMatch(/Ana no podría regalar a nadie/);
  });

  it('editar tras sortear invalida el sorteo y las tarjetas', async () => {
    const d = build(['Luis', 'Eva'], 'Ana');
    const out = await performDraw(d);
    if (!out.ok) throw new Error();
    const drawn = out.data;

    const added = addParticipant(drawn, 'Pepe');
    expect(added.ok && isDrawn(added.data)).toBe(false);
    expect(added.ok && added.data.participants.every((p) => !p.cardId && !p.cardKey)).toBe(true);

    // solo cambiar el contacto no invalida
    const luis = id(drawn, 'Luis');
    const contactOnly = updateParticipant(drawn, luis, 'Luis', { correo: 'l@x.es' });
    expect(contactOnly.ok && isDrawn(contactOnly.data)).toBe(true);
    // renombrar sí
    const renamed = updateParticipant(drawn, luis, 'Luisito', {});
    expect(renamed.ok && isDrawn(renamed.data)).toBe(false);

    expect(isDrawn(removeParticipant(drawn, luis))).toBe(false);
    expect(isDrawn(updateDetails(drawn, { nombre: 'Otro', presupuesto: '20' }))).toBe(false);
  });

  it('enlace personal: la llave va tras # y no hay datos personales', async () => {
    const d = build(['Luis', 'Eva'], 'Ana');
    const out = await performDraw(d);
    if (!out.ok) throw new Error();
    const p = out.data.participants[0]!;
    const link = cardLink('https://amigo.example', p)!;
    expect(link).toMatch(/^https:\/\/amigo\.example\/p\/[\w-]{22}#[\w-]{43}$/);
    expect(link).not.toMatch(/Ana|Luis|Eva/);
    expect(cardLink('https://x', { id: '1', nombre: 'A' })).toBeNull();
  });

  it('con 100 participantes y exclusiones por parejas sortea rápido', async () => {
    const names = Array.from({ length: 99 }, (_, i) => `P${i}`);
    let d = build(names, 'Org');
    for (let i = 0; i < d.participants.length - 1; i += 2) {
      d = (addExclusion(d, d.participants[i]!.id, d.participants[i + 1]!.id, true) as { ok: true; data: SorteoData }).data;
    }
    const t0 = performance.now();
    const out = await performDraw(d);
    expect(out.ok).toBe(true);
    expect(performance.now() - t0).toBeLessThan(5000);
  }, 15000);
});

describe('nuevo sorteo a partir de otro (no repetir)', () => {
  const drawn = async (names: string[], organizer = 'Ana') => {
    const out = await performDraw(build(names, organizer));
    if (!out.ok) throw new Error(out.message);
    return out.data;
  };

  it('sugiere el año siguiente en el nombre', () => {
    expect(suggestNextName('Navidad 2026')).toBe('Navidad 2027');
    expect(suggestNextName('Familia 2099 y 2026')).toBe('Familia 2100 y 2026');
    expect(suggestNextName('Navidad familia')).toBe('Navidad familia');
  });

  it('copia gente y exclusiones, sin enlaces ni fecha, y guarda el sorteo anterior', async () => {
    let d = build(['Luis', 'Eva', 'Pepe'], 'Ana');
    d = (addExclusion(d, id(d, 'Ana'), id(d, 'Luis'), true) as { ok: true; data: SorteoData }).data;
    d = updateDetails(d, { nombre: 'Navidad 2026', presupuesto: '20', fecha: '2026-12-24', mensaje: 'Hola' });
    const out = await performDraw(d);
    if (!out.ok) throw new Error(out.message);
    const next = deriveNext(out.data, { nombre: ' Navidad 2027 ', noRepetir: true });
    expect(next.nombre).toBe('Navidad 2027');
    expect(next.participants.map((p) => p.id)).toEqual(out.data.participants.map((p) => p.id));
    expect(next.participants.every((p) => !p.cardId && !p.cardKey)).toBe(true);
    expect(next.exclusions).toEqual(out.data.exclusions);
    expect(next.presupuesto).toBe('20');
    expect(next.mensaje).toBe('Hola');
    expect(next.fecha).toBeUndefined();
    expect(isDrawn(next)).toBe(false);
    expect(next.anterior?.assignments).toEqual(out.data.assignments);
    expect(next.anterior?.nombre).toBe('Navidad 2026');
  });

  it('el sorteo siguiente nunca repite al anterior, durante varios años', async () => {
    let d = await drawn(['Luis', 'Eva', 'Pepe', 'Marta']);
    for (let year = 0; year < 6; year++) {
      const next = deriveNext(d, { nombre: 'X', noRepetir: true });
      const out = await performDraw(next);
      if (!out.ok) throw new Error(out.message);
      for (const a of out.data.assignments!) {
        expect(d.assignments!.some((b) => b.giver === a.giver && b.receiver === a.receiver)).toBe(false);
      }
      d = out.data;
    }
  });

  it('con noRepetir desactivado sí puede repetir', async () => {
    const d = await drawn(['Luis', 'Eva', 'Pepe']);
    const next = deriveNext(d, { nombre: 'X', noRepetir: false });
    expect(activePrevious(next)).toEqual([]);
    let repeated = false;
    for (let t = 0; t < 60 && !repeated; t++) {
      const out = await performDraw(next);
      if (!out.ok) throw new Error();
      repeated = out.data.assignments!.some((a) => d.assignments!.some((b) => b.giver === a.giver && b.receiver === a.receiver));
    }
    expect(repeated).toBe(true);
  });

  it('quien entra o sale no estorba: solo cuentan los que siguen', async () => {
    const d = await drawn(['Luis', 'Eva', 'Pepe', 'Marta']);
    let next = deriveNext(d, { nombre: 'X', noRepetir: true });
    next = removeParticipant(next, id(next, 'Marta'));
    next = (addParticipant(next, 'Nuevo') as { ok: true; data: SorteoData }).data;
    const prev = activePrevious(next);
    const ids = new Set(next.participants.map((p) => p.id));
    expect(prev.every((a) => ids.has(a.giver) && ids.has(a.receiver))).toBe(true);
    const out = await performDraw(next);
    expect(out.ok).toBe(true);
  });

  it('si no repetir lo hace imposible, lo explica y permite relajarlo', async () => {
    // Con 3 personas y una exclusión de un sentido, solo hay un ciclo posible: el segundo año es imposible sin repetir.
    let d = build(['Luis', 'Eva'], 'Ana');
    d = (addExclusion(d, id(d, 'Ana'), id(d, 'Luis'), false) as { ok: true; data: SorteoData }).data;
    const first = await performDraw(d);
    if (!first.ok) throw new Error(first.message);
    const next = deriveNext(first.data, { nombre: 'X', noRepetir: true });
    const out = await performDraw(next);
    expect(out.ok).toBe(false);
    if (out.ok) return;
    expect(out.canRelax).toBe(true);
    expect(out.message).toMatch(/sin repetir lo del año pasado/);
    expect(failsOnlyBecauseOfPrevious(next)).toBe(true);
    expect(checkDrawable(next).ok).toBe(false);

    const relaxed = { ...next, noRepetir: false };
    expect(failsOnlyBecauseOfPrevious(relaxed)).toBe(false);
    expect((await performDraw(relaxed)).ok).toBe(true);
  });

  it('si falla por otra causa, no ofrece relajar', async () => {
    let d = build(['Luis', 'Eva'], 'Ana');
    d = (addExclusion(d, id(d, 'Ana'), id(d, 'Luis'), true) as { ok: true; data: SorteoData }).data; // imposible con 3
    const next = deriveNext({ ...d, assignments: [{ giver: id(d, 'Ana'), receiver: id(d, 'Eva') }] }, { nombre: 'X', noRepetir: true });
    const out = await performDraw(next);
    expect(!out.ok && out.canRelax).toBe(false);
  });
});
