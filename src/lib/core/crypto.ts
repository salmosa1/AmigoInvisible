/**
 * Cifrado de extremo a extremo con Web Crypto (navegador y Node ≥ 20).
 * El servidor solo ve texto cifrado e identificadores aleatorios.
 */
import { type Rng, randomBytes, randomInt } from './random';

const te = new TextEncoder();
const td = new TextDecoder();

// ---------- base64url ----------

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('base64url inválido');
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Identificador aleatorio de 128 bits. */
export function randomId(): string {
  return toBase64Url(randomBytes(16));
}

// ---------- AES-256-GCM ----------

const IV_BYTES = 12;

/** Cifra un valor JSON. `aad` ata el texto cifrado a su contexto (p. ej. su id). */
export async function encryptJson(key: CryptoKey, value: unknown, aad = ''): Promise<string> {
  const iv = randomBytes(IV_BYTES);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as BufferSource, additionalData: te.encode(aad) as BufferSource },
      key,
      te.encode(JSON.stringify(value)) as BufferSource,
    ),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return toBase64Url(out);
}

/** Descifra; lanza `Error('decrypt-failed')` si la llave, el contexto o los datos no cuadran. */
export async function decryptJson<T = unknown>(
  key: CryptoKey,
  token: string,
  aad = '',
): Promise<T> {
  try {
    const data = fromBase64Url(token);
    if (data.length <= IV_BYTES) throw new Error('corto');
    const pt = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: data.slice(0, IV_BYTES) as BufferSource,
        additionalData: te.encode(aad) as BufferSource,
      },
      key,
      data.slice(IV_BYTES) as BufferSource,
    );
    return JSON.parse(td.decode(pt)) as T;
  } catch {
    throw new Error('decrypt-failed');
  }
}

// ---------- Llaves de tarjeta (una por participante) ----------

/** Llave aleatoria de 256 bits. `keyText` es lo que va tras el `#` del enlace. */
export async function createCardKey(): Promise<{ key: CryptoKey; keyText: string }> {
  const raw = randomBytes(32);
  return { key: await importCardKey(toBase64Url(raw)), keyText: toBase64Url(raw) };
}

export async function importCardKey(keyText: string): Promise<CryptoKey> {
  const raw = fromBase64Url(keyText);
  if (raw.length !== 32) throw new Error('Llave de tarjeta inválida');
  return crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

// ---------- Código de organizador ----------

/** 31 caracteres sin confusiones: sin 0, 1, I, L ni O. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CODE_LENGTH = 16;
export const PBKDF2_ITERATIONS = 600_000;

/** Genera un código nuevo (≈79 bits de azar), con aleatoriedad criptográfica. */
export function generateOrganizerCode(rng: Rng = randomInt): string {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[rng(CODE_ALPHABET.length)];
  return formatOrganizerCode(code);
}

/** `K7P29XQM4HTRW8NC` → `K7P2-9XQM-4HTR-W8NC`. */
export function formatOrganizerCode(normalized: string): string {
  return normalized.match(/.{1,4}/g)!.join('-');
}

/**
 * Limpia lo que escribe el usuario (mayúsculas/minúsculas, espacios, guiones)
 * y devuelve el código normalizado, o `null` si no es válido.
 */
export function normalizeOrganizerCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

export interface OrganizerKeys {
  /** Identificador público del sorteo (lo único que se usa para buscarlo). */
  sorteoId: string;
  /** Secreto que prueba que se conoce el código al escribir. NO se guarda en el servidor. */
  writeSecret: string;
  /** Llave que cifra todo el sorteo. */
  encryptionKey: CryptoKey;
}

const SALT = te.encode('amigoinvisible/v1/organizer-code');

async function hkdf(master: CryptoKey, info: string, bytes: number): Promise<Uint8Array> {
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new Uint8Array(0) as BufferSource,
      info: te.encode(info) as BufferSource,
    },
    master,
    bytes * 8,
  );
  return new Uint8Array(bits);
}

/**
 * Deriva, solo a partir del código, el id del sorteo, el secreto de escritura
 * y la llave de cifrado. El código nunca sale del navegador.
 * PBKDF2 lento para encarecer cualquier intento de adivinar el código.
 */
export async function deriveOrganizerKeys(
  code: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<OrganizerKeys> {
  const normalized = normalizeOrganizerCode(code);
  if (!normalized) throw new Error('Código de organizador inválido');

  const pw = await crypto.subtle.importKey('raw', te.encode(normalized) as BufferSource, 'PBKDF2', false, [
    'deriveBits',
  ]);
  const masterBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: SALT as BufferSource, iterations },
    pw,
    256,
  );
  const master = await crypto.subtle.importKey('raw', masterBits, 'HKDF', false, ['deriveBits']);

  const [id, write, enc] = await Promise.all([
    hkdf(master, 'sorteo-id', 16),
    hkdf(master, 'write-secret', 32),
    hkdf(master, 'encryption-key', 32),
  ]);
  return {
    sorteoId: toBase64Url(id),
    writeSecret: toBase64Url(write),
    encryptionKey: await crypto.subtle.importKey('raw', enc as BufferSource, 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ]),
  };
}

/** Lo que guarda el servidor para validar escrituras: SHA-256 del secreto. */
export async function hashWriteSecret(writeSecret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', fromBase64Url(writeSecret) as BufferSource);
  return toBase64Url(new Uint8Array(digest));
}
