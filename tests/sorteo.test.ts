import { describe, expect, it } from 'vitest';
import { parseContact } from '../src/lib/core/contact';
import { decryptJson, importCardKey } from '../src/lib/core/crypto';
import {
  type CardPayload,
  type SorteoData,
  addExclusion,
  addParticipant,
  cardLink,
  checkDrawable,
  explainFailure,
  isDrawn,
  newSorteo,
  performDraw,
  removeExclusion,
  removeParticipant,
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
