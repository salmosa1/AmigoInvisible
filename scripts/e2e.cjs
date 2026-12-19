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
    const seenReq = p.waitForResponse((r) => r.url().includes('/visto'));
    await p.getByRole('button', { name: /Descubrir/ }).click();
    await p.getByText('Te toca regalar a…').waitFor();
    await seenReq;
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
  // Las letras sueltas pueden aparecer por azar dentro de texto cifrado (base64url). Una fuga real
  // aparecería como palabra independiente, así que se busca delimitada por caracteres que no son base64url.
  const leaked = (text, secret) =>
    new RegExp('(^|[^A-Za-z0-9_-])' + secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9_-]|$)').exec(text);
  for (const secret of ['Ana', 'Luis', 'Eva', 'Pepe', 'Marta', 'Navidad', 'correo.com', '600112233', code.replace(/-/g, ''), code]) {
    const m = leaked(all, secret);
    assert.ok(!m, 'el servidor recibió en claro: ' + secret + ' → ' + (m && all.slice(Math.max(0, m.index - 30), m.index + 40)));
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


  // ---------- Otro año: nuevo sorteo a partir de este ----------
  async function newSorteo(pg, nombre, yo, otros) {
    await pg.goto(BASE + '/nuevo');
    await pg.getByLabel('¿Cómo se llama el sorteo?').fill(nombre);
    await pg.getByLabel('Tu nombre').fill(yo);
    await pg.getByRole('button', { name: 'Crear sorteo' }).click();
    await pg.locator('.code').waitFor();
    await pg.getByLabel('Ya lo he guardado').check();
    await pg.getByRole('button', { name: 'Continuar' }).click();
    await pg.getByText('¿Quién juega?').waitFor();
    for (const n of otros) {
      await pg.getByPlaceholder('Nombre').fill(n);
      await pg.getByRole('button', { name: '＋ Añadir', exact: true }).click();
      await pg.getByText(n, { exact: true }).first().waitFor();
    }
  }
  // Devuelve { quién: a quién regala } abriendo el enlace de cada uno
  async function collect(pg, nombres, yo) {
    await pg.getByText('¡Sorteo hecho!').waitFor();
    await pg.getByText('✓ Guardado y cifrado').waitFor();
    const out = {};
    for (const n of nombres) {
      let link;
      if (n === yo) link = await pg.getByRole('link', { name: 'Ver el mío' }).getAttribute('href');
      else {
        const li = pg.locator('li', { has: pg.getByText(n, { exact: true }) });
        await li.getByRole('button', { name: /^(Enviar|Reenviar)$/ }).click();
        await li.getByRole('button', { name: /Copiar mensaje/ }).click();
        link = (await pg.evaluate(() => navigator.clipboard.readText())).match(/https?:\/\/\S+/)[0];
        await li.getByRole('button', { name: /^(Enviar|Reenviar)$/ }).click(); // plegar
      }
      const c = await ctx.newPage();
      await c.goto(link.startsWith('http') ? link : BASE + link);
      await c.getByRole('button', { name: /Descubrir/ }).click();
      await c.getByText('Te toca regalar a…').waitFor();
      out[n] = (await c.locator('.reveal-name').innerText()).trim();
      await c.close();
    }
    return out;
  }

  const team = ['Ana', 'Luis', 'Eva', 'Pepe'];
  const pa = await ctx.newPage();
  watch(pa);
  await newSorteo(pa, 'Navidad 2026', 'Ana', ['Luis', 'Eva', 'Pepe']);
  await pa.getByRole('button', { name: /Sortear/ }).click();
  let previous = await collect(pa, team, 'Ana');
  const history = [previous];
  for (const year of [2027, 2028, 2029]) {
    pa.once('dialog', (d) => d.accept());
    await pa.getByRole('button', { name: 'Nuevo sorteo a partir de este' }).click();
    const nameField = pa.getByLabel('Nombre del nuevo sorteo');
    if (year === 2027) assert.equal(await nameField.inputValue(), 'Navidad 2027');
    await nameField.fill(`Navidad ${year}`);
    await pa.getByRole('button', { name: 'Crear nuevo sorteo' }).click();
    await pa.getByText('¡Nuevo sorteo creado!').waitFor();
    const newCode = (await pa.locator('.code').innerText()).trim();
    assert.match(newCode, /^[2-9A-Z]{4}(-[2-9A-Z]{4}){3}$/);
    await pa.getByLabel('Ya lo he guardado').check();
    await pa.getByRole('button', { name: 'Continuar' }).click();
    await pa.getByRole('heading', { name: `Navidad ${year}` }).waitFor();
    assert.equal(await pa.locator('li .name', { hasText: /^(Ana|Luis|Eva|Pepe)$/ }).count(), 4, 'misma gente');
    assert.equal(await pa.getByLabel(/No repetir lo del sorteo anterior/).isChecked(), true);
    await pa.getByRole('button', { name: /Sortear/ }).click();
    const now = await collect(pa, team, 'Ana');
    for (const n of team) assert.notEqual(now[n], previous[n], `${year}: ${n} repite con ${now[n]}`);
    for (const n of team) assert.notEqual(now[n], n);
    history.push(now);
    previous = now;
  }
  console.log('4 años seguidos sin repetir ✔', history.map((h) => Object.values(h).join(',')));
  await pa.screenshot({ path: SHOTS + '/11-otro-anio.png', fullPage: true });

  // Caso en que repetir es inevitable: 3 personas y una exclusión de un solo sentido
  const pb = await ctx.newPage();
  watch(pb);
  await newSorteo(pb, 'Tres 2026', 'Ana', ['Luis', 'Eva']);
  await pb.getByRole('button', { name: '＋ Añadir exclusión' }).click();
  await pb.getByLabel('Quién no puede regalar', { exact: true }).selectOption({ label: 'Ana' });
  await pb.getByLabel('A quién no puede regalar').selectOption({ label: 'Luis' });
  await pb.getByLabel(/tampoco a/).uncheck();
  await pb.getByRole('button', { name: 'Añadir exclusión' }).click();
  await pb.getByText('Ana → Luis').waitFor();
  await pb.getByRole('button', { name: /Sortear/ }).click();
  await pb.getByText('¡Sorteo hecho!').waitFor();
  await pb.getByRole('button', { name: 'Nuevo sorteo a partir de este' }).click();
  await pb.getByRole('button', { name: 'Crear nuevo sorteo' }).click();
  await pb.getByLabel('Ya lo he guardado').check();
  await pb.getByRole('button', { name: 'Continuar' }).click();
  await pb.getByText('sin repetir lo del año pasado').waitFor();
  assert.equal(await pb.getByRole('button', { name: /Sortear/ }).isDisabled(), true);
  await pb.screenshot({ path: SHOTS + '/12-imposible-sin-repetir.png', fullPage: true });
  await pb.getByRole('button', { name: 'Permitir repeticiones' }).click();
  await pb.getByText('sin repetir lo del año pasado').waitFor({ state: 'detached' });
  await pb.getByRole('button', { name: /Sortear/ }).click();
  await pb.getByText('¡Sorteo hecho!').waitFor();
  console.log('Repetir inevitable: avisa y permite relajarlo ✔');

  console.log('Problemas de consola:', problems.length ? problems : 'ninguno');
  await browser.close();
})().catch((e) => { console.error('FALLO:', e); process.exit(1); });
