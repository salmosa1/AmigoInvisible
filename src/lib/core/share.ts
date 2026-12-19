import type { Contact } from './contact';

/**
 * Textos y enlaces para enviar a cada participante su enlace personal.
 * El mensaje lleva el enlace, nunca el nombre del amigo invisible.
 */
export interface ShareLinks {
  /** Mensaje completo (con el enlace al final). */
  text: string;
  /** Mensaje sin el enlace (para canales que lo piden aparte, como Telegram). */
  intro: string;
  subject: string;
  whatsapp: string;
  telegram: string;
  sms: string;
  correo: string;
}

export function buildShare(
  sorteo: string,
  nombre: string,
  link: string,
  contact: Contact = {},
): ShareLinks {
  const intro = `🎁 ¡Hola ${nombre}! Ya está el sorteo del amigo invisible "${sorteo}". Abre este enlace para ver a quién te toca:`;
  const text = `${intro}\n${link}`;
  const subject = `Amigo invisible: ${sorteo}`;
  const enc = encodeURIComponent;

  // wa.me quiere el número solo con cifras; sin número, WhatsApp deja elegir el chat.
  const wa = contact.movil ? contact.movil.replace(/\D/g, '') : '';
  return {
    text,
    intro,
    subject,
    whatsapp: `https://wa.me/${wa}?text=${enc(text)}`,
    telegram: `https://t.me/share/url?url=${enc(link)}&text=${enc(intro)}`,
    // "?&body=" lo entienden tanto Android como iOS.
    sms: `sms:${contact.movil ?? ''}?&body=${enc(text)}`,
    correo: `mailto:${contact.correo ?? ''}?subject=${enc(subject)}&body=${enc(text)}`,
  };
}
