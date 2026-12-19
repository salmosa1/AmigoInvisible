import { describe, expect, it } from 'vitest';
import {
  CODE_ALPHABET,
  createCardKey,
  decryptJson,
  deriveOrganizerKeys,
  encryptJson,
  fromBase64Url,
  generateOrganizerCode,
  hashWriteSecret,
  importCardKey,
  normalizeOrganizerCode,
  randomId,
  toBase64Url,
  PBKDF2_ITERATIONS,
} from '../src/lib/core/crypto';

const FAST = 1000; // iteraciones reducidas para no alargar los tests

describe('base64url', () => {
  it('ida y vuelta, sin caracteres problemáticos', () => {
    for (let n = 0; n < 40; n++) {
      const bytes = crypto.getRandomValues(new Uint8Array(n));
      const text = toBase64Url(bytes);
      expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
      expect(fromBase64Url(text)).toEqual(bytes);
    }
    expect(() => fromBase64Url('a+b/')).toThrow();
  });
  it('randomId: 128 bits y distintos', () => {
    const a = randomId();
    expect(fromBase64Url(a)).toHaveLength(16);
    expect(randomId()).not.toBe(a);
  });
});

describe('cifrado AES-GCM', () => {
  it('descifra lo cifrado y el texto cifrado no contiene el original', async () => {
    const { key } = await createCardKey();
    const secret = { nombre: 'Ana', regalaA: 'Luis', movil: '+34600111222' };
    const token = await encryptJson(key, secret, 'card-1');
    expect(await decryptJson(key, token, 'card-1')).toEqual(secret);
    const raw = new TextDecoder().decode(fromBase64Url(token));
    expect(raw).not.toContain('Luis');
    expect(token).not.toContain('Luis');
    expect(token).not.toContain('600111222');
  });

  it('cada cifrado usa un IV distinto', async () => {
    const { key } = await createCardKey();
    expect(await encryptJson(key, 'x')).not.toBe(await encryptJson(key, 'x'));
  });

  it('falla con llave incorrecta, contexto distinto o datos manipulados', async () => {
    const a = await createCardKey();
    const b = await createCardKey();
    const token = await encryptJson(a.key, { v: 1 }, 'ctx');
    await expect(decryptJson(b.key, token, 'ctx')).rejects.toThrow('decrypt-failed');
    await expect(decryptJson(a.key, token, 'otro')).rejects.toThrow('decrypt-failed');
    const bytes = fromBase64Url(token);
    bytes[bytes.length - 1]! ^= 1;
    await expect(decryptJson(a.key, toBase64Url(bytes), 'ctx')).rejects.toThrow('decrypt-failed');
    await expect(decryptJson(a.key, 'basura!!', 'ctx')).rejects.toThrow('decrypt-failed');
    await expect(decryptJson(a.key, '', 'ctx')).rejects.toThrow('decrypt-failed');
  });

  it('la llave de tarjeta viaja como texto de 256 bits y se reimporta', async () => {
    const { key, keyText } = await createCardKey();
    expect(fromBase64Url(keyText)).toHaveLength(32);
    const token = await encryptJson(key, 'hola');
    expect(await decryptJson(await importCardKey(keyText), token)).toBe('hola');
    await expect(importCardKey(toBase64Url(new Uint8Array(16)))).rejects.toThrow();
  });
});

describe('código de organizador', () => {
  it('formato XXXX-XXXX-XXXX-XXXX con el alfabeto sin confusiones', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateOrganizerCode();
      expect(code).toMatch(/^[2-9A-Z]{4}(-[2-9A-Z]{4}){3}$/);
      expect(code).not.toMatch(/[01ILO]/);
      expect(normalizeOrganizerCode(code)).toBe(code.replaceAll('-', ''));
    }
    expect(CODE_ALPHABET).toHaveLength(31);
    expect(new Set(CODE_ALPHABET).size).toBe(31);
  });

  it('los códigos generados son distintos', () => {
    const set = new Set(Array.from({ length: 500 }, () => generateOrganizerCode()));
    expect(set.size).toBe(500);
  });

  it('normaliza minúsculas, espacios y guiones; rechaza lo inválido', () => {
    expect(normalizeOrganizerCode(' k7p2 9xqm-4htr w8nc ')).toBe('K7P29XQM4HTRW8NC');
    expect(normalizeOrganizerCode('K7P2-9XQM-4HTR')).toBeNull(); // corto
    expect(normalizeOrganizerCode('K7P2-9XQM-4HTR-W8NO')).toBeNull(); // O no existe
    expect(normalizeOrganizerCode('')).toBeNull();
  });

  it('deriva siempre lo mismo del mismo código (con cualquier formato)', async () => {
    const a = await deriveOrganizerKeys('K7P2-9XQM-4HTR-W8NC', FAST);
    const b = await deriveOrganizerKeys('k7p2 9xqm 4htr w8nc', FAST);
    expect(a.sorteoId).toBe(b.sorteoId);
    expect(a.writeSecret).toBe(b.writeSecret);
    const token = await encryptJson(a.encryptionKey, { sorteo: 'Navidad' }, a.sorteoId);
    expect(await decryptJson(b.encryptionKey, token, b.sorteoId)).toEqual({ sorteo: 'Navidad' });
  });

  it('códigos distintos → todo distinto; id, secreto y llave son independientes', async () => {
    const a = await deriveOrganizerKeys('K7P2-9XQM-4HTR-W8NC', FAST);
    const b = await deriveOrganizerKeys('K7P2-9XQM-4HTR-W8ND', FAST);
    expect(a.sorteoId).not.toBe(b.sorteoId);
    expect(a.writeSecret).not.toBe(b.writeSecret);
    expect(a.sorteoId).not.toBe(a.writeSecret);
    const token = await encryptJson(a.encryptionKey, 'x');
    await expect(decryptJson(b.encryptionKey, token)).rejects.toThrow('decrypt-failed');
    expect(fromBase64Url(a.sorteoId)).toHaveLength(16);
    expect(fromBase64Url(a.writeSecret)).toHaveLength(32);
  });

  it('el hash de escritura es estable y no revela el secreto', async () => {
    const k = await deriveOrganizerKeys('K7P2-9XQM-4HTR-W8NC', FAST);
    const h = await hashWriteSecret(k.writeSecret);
    expect(h).toBe(await hashWriteSecret(k.writeSecret));
    expect(h).not.toBe(k.writeSecret);
    expect(fromBase64Url(h)).toHaveLength(32);
  });

  it('rechaza códigos inválidos', async () => {
    await expect(deriveOrganizerKeys('nope', FAST)).rejects.toThrow();
  });

  it('con las iteraciones reales (600.000) funciona y tarda lo razonable', async () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
    const t0 = performance.now();
    const k = await deriveOrganizerKeys('K7P2-9XQM-4HTR-W8NC');
    const ms = performance.now() - t0;
    expect(k.sorteoId).toHaveLength(22);
    expect(ms).toBeLessThan(5000);
  }, 15000);
});
