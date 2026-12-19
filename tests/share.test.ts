import { describe, expect, it } from 'vitest';
import { buildShare } from '../src/lib/core/share';

const LINK = 'https://amigo.example/p/AAAAAAAAAAAAAAAAAAAAAA#BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';

describe('buildShare', () => {
  const s = buildShare('Navidad "Familia"', 'Luis', LINK, { movil: '+34600112233', correo: 'l@x.es' });

  it('el mensaje lleva el enlace y no revela a nadie más', () => {
    expect(s.text).toContain('Luis');
    expect(s.text).toContain('Navidad "Familia"');
    expect(s.text.endsWith(LINK)).toBe(true);
    expect(s.intro).not.toContain(LINK);
  });

  it('WhatsApp: número solo con cifras y texto codificado', () => {
    const u = new URL(s.whatsapp);
    expect(u.origin + u.pathname).toBe('https://wa.me/34600112233');
    expect(u.searchParams.get('text')).toBe(s.text);
  });

  it('sin móvil, WhatsApp deja elegir el chat', () => {
    const u = new URL(buildShare('N', 'Eva', LINK, { correo: 'e@x.es' }).whatsapp);
    expect(u.origin + u.pathname).toBe('https://wa.me/');
    expect(u.searchParams.get('text')).toContain(LINK);
  });

  it('Telegram: enlace y texto por separado', () => {
    const u = new URL(s.telegram);
    expect(u.origin + u.pathname).toBe('https://t.me/share/url');
    expect(u.searchParams.get('url')).toBe(LINK);
    expect(u.searchParams.get('text')).toBe(s.intro);
  });

  it('SMS: número y cuerpo; sin número queda para elegir', () => {
    expect(s.sms.startsWith('sms:+34600112233?&body=')).toBe(true);
    expect(decodeURIComponent(s.sms.split('body=')[1]!)).toBe(s.text);
    expect(buildShare('N', 'Eva', LINK).sms.startsWith('sms:?&body=')).toBe(true);
  });

  it('correo: destinatario, asunto y cuerpo', () => {
    const u = new URL(s.correo);
    expect(u.protocol).toBe('mailto:');
    expect(decodeURIComponent(u.pathname)).toBe('l@x.es');
    expect(u.searchParams.get('subject')).toBe('Amigo invisible: Navidad "Familia"');
    expect(u.searchParams.get('body')).toBe(s.text);
    expect(buildShare('N', 'Eva', LINK).correo.startsWith('mailto:?subject=')).toBe(true);
  });

  it('los caracteres especiales no rompen los enlaces', () => {
    const t = buildShare('Fiesta & amigos #1', 'Nuño ¿?', LINK, { movil: '+34600112233' });
    expect(new URL(t.whatsapp).searchParams.get('text')).toBe(t.text);
    expect(new URL(t.telegram).searchParams.get('text')).toBe(t.intro);
  });
});
