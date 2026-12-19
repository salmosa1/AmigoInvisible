export interface Contact {
  /** Móvil en formato internacional con "+", p. ej. "+34600111222". */
  movil?: string;
  correo?: string;
}

export type ContactResult = { ok: true; contact: Contact } | { ok: false; error: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Interpreta lo que escribe el usuario en un único campo: vacío, un correo o un móvil.
 * Un móvil de 9 cifras sin prefijo se toma como español (+34).
 */
export function parseContact(input: string): ContactResult {
  const text = input.trim();
  if (!text) return { ok: true, contact: {} };

  if (text.includes('@')) {
    if (!EMAIL.test(text) || text.length > 120) {
      return { ok: false, error: 'Ese correo no parece correcto' };
    }
    return { ok: true, contact: { correo: text.toLowerCase() } };
  }

  if (!/^[+\d\s().-]+$/.test(text)) {
    return { ok: false, error: 'Escribe un móvil o un correo' };
  }
  let digits = text.replace(/[^\d+]/g, '');
  if (digits.startsWith('00')) digits = '+' + digits.slice(2);
  if (digits.includes('+') && !digits.startsWith('+')) {
    return { ok: false, error: 'Ese móvil no parece correcto' };
  }
  if (!digits.startsWith('+')) {
    if (/^[6789]\d{8}$/.test(digits)) digits = '+34' + digits;
    else return { ok: false, error: 'Para móviles de otro país empieza por +, p. ej. +351…' };
  }
  const n = digits.length - 1;
  if (n < 8 || n > 15) return { ok: false, error: 'Ese móvil no parece correcto' };
  return { ok: true, contact: { movil: digits } };
}

/** Texto para mostrar al usuario: "+34 600 11 22 33" → lo deja legible. */
export function contactLabel(c: Contact): string {
  if (c.correo) return c.correo;
  if (c.movil) return c.movil;
  return '';
}
