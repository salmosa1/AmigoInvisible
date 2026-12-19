const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
const SHOTS = process.env.SHOTS_DIR ?? require('node:os').tmpdir();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const apiBodies = [];
  const apiUrls = [];
  const problems = [];
  ctx.on('request', (r) => {
    if (r.url().includes('/api/')) {
      apiUrls.push(r.method() + ' ' + r.url());
      if (r.postData()) apiBodies.push(r.postData());
    }
  });
  const watch = (p) => {
    p.on('response', (r) => { if (r.status() >= 400) console.log('  HTTP', r.status(), r.url().replace(/#.*/, '')); });
    p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.type() + ': ' + m.text()); });
    p.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  };

  const page = await ctx.newPage();
  watch(page);
  await page.goto(BASE);
  await page.screenshot({ path: SHOTS + '/1-home.png' });
  await page.getByRole('link', { name: 'Crear un sorteo' }).click();
  await page.getByLabel('¿Cómo se llama el sorteo?').fill('Navidad Familia');
  await page.getByLabel('Tu nombre').fill('Ana');
  await page.screenshot({ path: SHOTS + '/2-nuevo.png' });
  await page.getByRole('button', { name: 'Crear sorteo' }).click();
  await page.locator('.code').waitFor();
  const code = (await page.locator('.code').innerText()).trim();
  assert.match(code, /^[2-9A-Z]{4}(-[2-9A-Z]{4}){3}$/);
  await page.screenshot({ path: SHOTS + '/3-codigo.png' });
  assert.equal(await page.getByRole('button', { name: 'Continuar' }).isDisabled(), true);
  await page.getByLabel('Ya lo he guardado').check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByText('¿Quién juega?').waitFor();

  const add = async (n, c = '') => {
    await page.getByPlaceholder('Nombre').fill(n);
    await page.getByPlaceholder('Móvil o correo (opcional)').fill(c);
    await page.getByRole('button', { name: '＋ Añadir', exact: true }).click();
    await page.getByText(n, { exact: true }).first().waitFor();
  };
  await add('Luis', '600 11 22 33');
  await add('Eva', 'eva@correo.com');
  await add('Pepe');
  await add('Marta');
  // error de contacto
  await page.getByPlaceholder('Nombre').fill('Zoe');
  await page.getByPlaceholder('Móvil o correo (opcional)').fill('hola');
  await page.getByRole('button', { name: '＋ Añadir', exact: true }).click();
  await page.getByText('Escribe un móvil o un correo').waitFor();
  await page.getByPlaceholder('Nombre').fill('');
  await page.getByPlaceholder('Móvil o correo (opcional)').fill('');
  await page.screenshot({ path: SHOTS + '/4-participantes.png', fullPage: true });

  // exclusión mutua Ana-Luis
  await page.getByRole('button', { name: '＋ Añadir exclusión' }).click();
  await page.getByLabel('Quién no puede regalar', { exact: true }).selectOption({ label: 'Ana' });
  await page.getByLabel('A quién no puede regalar').selectOption({ label: 'Luis' });
  await page.getByRole('button', { name: 'Añadir exclusión' }).click();
  await page.getByText('Ana ⇄ Luis').waitFor();
  // exclusión de un sentido Eva -> Pepe
  await page.getByRole('button', { name: '＋ Añadir exclusión' }).click();
  await page.getByLabel('Quién no puede regalar', { exact: true }).selectOption({ label: 'Eva' });
  await page.getByLabel('A quién no puede regalar').selectOption({ label: 'Pepe' });
  await page.getByLabel(/tampoco a/).uncheck();
  await page.getByRole('button', { name: 'Añadir exclusión' }).click();
  await page.getByText('Eva → Pepe').waitFor();
  await page.screenshot({ path: SHOTS + '/5-exclusiones.png', fullPage: true });

  await page.getByText('✓ Guardado y cifrado').waitFor();
  await page.getByRole('button', { name: /Sortear/ }).click();
  await page.getByText('¡Sorteo hecho!').waitFor();
  await page.screenshot({ path: SHOTS + '/6-sorteado.png', fullPage: true });

  // recoger enlaces
  const names = ['Ana', 'Luis', 'Eva', 'Pepe', 'Marta'];
  const links = {};
  // envío: el botón Enviar abre los canales; los enlaces llevan el contacto apuntado
  const rowOf = (n) => page.locator('li', { has: page.getByText(n, { exact: true }) });
  await page.getByText('Enviados: 0 de 4').waitFor();
  for (const n of names) {
    if (n === 'Ana') {
      links[n] = await page.getByRole('link', { name: 'Ver el mío' }).getAttribute('href');
      continue;
    }
    const li = rowOf(n);
    await li.getByRole('button', { name: 'Enviar', exact: true }).click();
    if (n === 'Luis') {
      const wa = new URL(await li.getByRole('link', { name: /WhatsApp/ }).getAttribute('href'));
      assert.equal(wa.origin + wa.pathname, 'https://wa.me/34600112233');
      assert.match(wa.searchParams.get('text'), /Hola Luis/);
      const sms = await li.getByRole('link', { name: /SMS/ }).getAttribute('href');
      assert.ok(sms.startsWith('sms:+34600112233?&body='));
      await page.screenshot({ path: SHOTS + '/6b-enviar.png', fullPage: true });
    }
    if (n === 'Eva') {
      const mail = await li.getByRole('link', { name: /Correo/ }).getAttribute('href');
      assert.ok(mail.startsWith('mailto:eva@correo.com?subject='));
    }
    if (n === 'Pepe') {
      await page.getByText('no tiene móvil ni correo apuntado').waitFor();
    }
    await li.getByRole('button', { name: /Copiar mensaje/ }).click();
    const msg = await page.evaluate(() => navigator.clipboard.readText());
    assert.ok(msg.includes('Hola ' + n));
    assert.ok(!msg.includes('Navidad Familia') === false);
    links[n] = msg.match(/https?:\/\/\S+/)[0];
    await li.getByText('enviado', { exact: true }).waitFor();
  }
  await page.getByText('Enviados: 4 de 4').waitFor();
  await page.screenshot({ path: SHOTS + '/6c-enviados.png', fullPage: true });
  for (const [n, l] of Object.entries(links)) {
    assert.match(l, /\/p\/[\w-]{22}#[\w-]{43}$/, n);
    assert.ok(!/Ana|Luis|Eva|Pepe|Marta/.test(l.replace(BASE, '')), 'sin nombres en el enlace');
  }

  // cada participante abre su enlace
  const result = {};
  for (const n of names) {
    const p = await ctx.newPage();
    watch(p);
    await p.goto(links[n].startsWith('http') ? links[n] : BASE + links[n]);
    await p.getByText(`Hola, ${n}`).waitFor();
    if (n === 'Luis') await p.screenshot({ path: SHOTS + '/7-participante.png' });
    await p.getByRole('button', { name: /Descubrir/ }).click();
    await p.getByText('Te toca regalar a…').waitFor();
    result[n] = (await p.locator('.reveal-name').innerText()).trim();
    if (n === 'Luis') await p.screenshot({ path: SHOTS + '/8-revelado.png' });
    await p.close();
  }
  console.log('Resultado:', result);

  // validar el sorteo
  const receivers = Object.values(result);
  assert.equal(new Set(receivers).size, 5, 'cada uno recibe de uno');
  for (const [g, r] of Object.entries(result)) {
    assert.notEqual(g, r, 'nadie a sí mismo');
    assert.ok(names.includes(r));
  }
  assert.notEqual(result.Ana, 'Luis'); assert.notEqual(result.Luis, 'Ana');
  assert.notEqual(result.Eva, 'Pepe');

  // estados "visto" tras recargar
  await page.reload();
  await page.getByText('¡Sorteo hecho!').waitFor();
  const seen = await page.locator('.chip.ok', { hasText: 'visto' }).count();
  console.log('visto:', seen);
  assert.equal(seen, 5);
  await page.screenshot({ path: SHOTS + '/9-vistos.png', fullPage: true });

  // el servidor nunca vio nada en claro
  const all = apiBodies.join('\n') + apiUrls.join('\n');
  for (const secret of ['Ana', 'Luis', 'Eva', 'Pepe', 'Marta', 'Navidad', 'correo.com', '600112233', code.replace(/-/g, ''), code]) {
    assert.ok(!all.includes(secret), 'el servidor recibió en claro: ' + secret);
  }
  console.log('Peticiones a la API:', apiUrls.length, '— ninguna con datos en claro');

  // reabrir desde otro dispositivo con el código
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await ctx2.newPage();
  watch(p2);
  await p2.goto(BASE + '/abrir');
  await p2.getByLabel('Código de organizador').fill('xxxx');
  await p2.getByRole('button', { name: 'Abrir' }).click();
  await p2.getByText('no es válido').waitFor();
  await p2.getByLabel('Código de organizador').fill('2222-2222-2222-2222');
  await p2.getByRole('button', { name: 'Abrir' }).click();
  await p2.getByText('No encontramos ningún sorteo').waitFor();
  await p2.getByLabel('Código de organizador').fill(code.toLowerCase().replace(/-/g, ' '));
  await p2.getByRole('button', { name: 'Abrir' }).click();
  await p2.getByText('Navidad Familia').waitFor();
  await p2.getByText('¡Sorteo hecho!').waitFor();
  console.log('Reabierto desde otro dispositivo con el código ✔');
  await p2.screenshot({ path: SHOTS + '/10-reabierto.png' });

  // volver a sortear invalida los enlaces antiguos
  p2.on('dialog', (d) => d.accept());
  await p2.getByRole('button', { name: /Volver a sortear/ }).click();
  await p2.getByText('¡Sorteo hecho!').waitFor();
  await p2.getByText('✓ Guardado y cifrado').waitFor();
  const old = await ctx2.newPage();
  await old.goto(links.Luis.startsWith('http') ? links.Luis : BASE + links.Luis);
  await old.getByText('ya no sirve').waitFor();
  console.log('Enlace antiguo invalidado tras volver a sortear ✔');

  // enlace incompleto
  await old.goto(links.Eva.split('#')[0]);
  await old.getByText('incompleto').waitFor();

  console.log('Problemas de consola:', problems.length ? problems : 'ninguno');
  await browser.close();
})().catch((e) => { console.error('FALLO:', e); process.exit(1); });
