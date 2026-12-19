<script lang="ts">
  import { goto } from '$app/navigation';
  import CodeCard from '#lib/components/CodeCard.svelte';
  import { Session } from '#lib/client/session.svelte.ts';
  import { clearCurrent, forget, getCurrent, remember, setCurrent } from '#lib/client/storage.ts';
  import { contactLabel, parseContact } from '#lib/core/contact.ts';
  import { formatOrganizerCode, generateOrganizerCode } from '#lib/core/crypto.ts';
  import { MIN_PARTICIPANTS } from '#lib/core/draw.ts';
  import { buildShare } from '#lib/core/share.ts';
  import {
    MAX_NAME,
    addExclusion,
    addParticipant,
    cardLink,
    checkDrawable,
    deriveNext,
    explainFailure,
    failsOnlyBecauseOfPrevious,
    isDrawn,
    performDraw,
    removeExclusion,
    removeParticipant,
    resetDraw,
    suggestNextName,
    updateDetails,
    updateParticipant,
  } from '#lib/core/sorteo.ts';
  import { onMount } from 'svelte';

  let session = $state<Session>();
  let loadError = $state('');

  // formularios
  let nombre = $state('');
  let contacto = $state('');
  let addError = $state('');
  let nameInput = $state<HTMLInputElement>();

  let editingId = $state<string | null>(null);
  let editName = $state('');
  let editContact = $state('');
  let editError = $state('');

  let showExclusionForm = $state(false);
  let exGiver = $state('');
  let exReceiver = $state('');
  let exMutual = $state(true);
  let exError = $state('');

  let showCode = $state(false);
  let copiedId = $state<string | null>(null);
  let sendingId = $state<string | null>(null);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;
  let drawing = $state(false);
  let drawError = $state('');

  // nuevo sorteo a partir de este
  let showNext = $state(false);
  let nextName = $state('');
  let nextNoRepetir = $state(true);
  let nextBusy = $state(false);
  let nextError = $state('');
  let newCode = $state('');
  let pendingSession = $state<Session>();

  let presupuesto = $state('');
  let fecha = $state('');
  let mensaje = $state('');

  const data = $derived(session?.data);
  const drawn = $derived(data ? isDrawn(data) : false);
  const nameOf = (id: string) => data?.participants.find((p) => p.id === id)?.nombre ?? '?';

  const drawable = $derived.by(() => {
    if (!data || data.participants.length < MIN_PARTICIPANTS) return null;
    const r = checkDrawable(data);
    return r.ok ? null : explainFailure(data, r);
  });

  onMount(() => {
    const code = getCurrent();
    if (!code) {
      goto('/');
      return;
    }
    let timer: ReturnType<typeof setInterval>;
    Session.open(code)
      .then((s) => {
        if (!s) {
          forget(code);
          clearCurrent();
          loadError = 'Este sorteo ya no existe (puede que se haya borrado).';
          return;
        }
        adopt(s);
        remember(code, s.data.nombre);
        // refresca los estados "enviado / visto" mientras el panel está abierto
        timer = setInterval(() => {
          if (document.visibilityState === 'visible' && session && isDrawn(session.data)) void session.refreshCards();
        }, 15000);
      })
      .catch((e) => (loadError = e instanceof Error && e.message !== 'decrypt-failed' ? e.message : 'No se pudo abrir el sorteo.'));
    return () => clearInterval(timer);
  });

  function adopt(s: Session) {
    session = s;
    presupuesto = s.data.presupuesto ?? '';
    fecha = s.data.fecha ?? '';
    mensaje = s.data.mensaje ?? '';
    showNext = false;
    drawError = '';
    sendingId = null;
  }

  function openNext() {
    if (!data) return;
    nextName = suggestNextName(data.nombre);
    nextNoRepetir = true;
    nextError = '';
    showNext = true;
  }

  async function createNext(e: SubmitEvent) {
    e.preventDefault();
    if (!data) return;
    if (!nextName.trim()) return void (nextError = 'Ponle un nombre al nuevo sorteo');
    nextBusy = true;
    nextError = '';
    try {
      const code = generateOrganizerCode();
      const created = await Session.create(code, deriveNext(data, { nombre: nextName, noRepetir: nextNoRepetir }));
      remember(created.code, created.data.nombre);
      setCurrent(created.code);
      newCode = code;
      pendingSession = created;
    } catch (err) {
      nextError = err instanceof Error ? err.message : 'No se pudo crear el sorteo';
    } finally {
      nextBusy = false;
    }
  }

  function continueToNext() {
    if (pendingSession) adopt(pendingSession);
    pendingSession = undefined;
    newCode = '';
  }

  /** Permite que alguien repita regalado del sorteo anterior (cuando no hay otra forma de repartir). */
  function allowRepeats() {
    if (!session || !data) return;
    session.update({ ...data, noRepetir: false });
    drawError = '';
  }

  function add(e: SubmitEvent) {
    e.preventDefault();
    if (!session || !data) return;
    addError = '';
    const c = parseContact(contacto);
    if (!c.ok) return void (addError = c.error);
    const r = addParticipant(data, nombre, c.contact);
    if (!r.ok) return void (addError = r.error);
    session.update(r.data);
    nombre = '';
    contacto = '';
    nameInput?.focus();
  }

  function startEdit(id: string) {
    const p = data?.participants.find((x) => x.id === id);
    if (!p) return;
    editingId = id;
    editName = p.nombre;
    editContact = p.correo ?? p.movil ?? '';
    editError = '';
  }

  function saveEdit(e: SubmitEvent) {
    e.preventDefault();
    if (!session || !data || !editingId) return;
    const c = parseContact(editContact);
    if (!c.ok) return void (editError = c.error);
    const current = data.participants.find((p) => p.id === editingId);
    if (drawn && current && current.nombre !== editName.trim() && !confirm('Cambiar el nombre obliga a volver a sortear y los enlaces anteriores dejarán de servir. ¿Seguro?')) return;
    const r = updateParticipant(data, editingId, editName, c.contact);
    if (!r.ok) return void (editError = r.error);
    session.update(r.data);
    editingId = null;
  }

  function remove(id: string) {
    if (!session || !data) return;
    if (drawn && !confirm('Quitar a alguien obliga a volver a sortear y los enlaces anteriores dejarán de servir. ¿Seguro?')) return;
    session.update(removeParticipant(data, id));
  }

  function openExclusionForm() {
    showExclusionForm = true;
    exError = '';
    exGiver = data?.participants[0]?.id ?? '';
    exReceiver = data?.participants[1]?.id ?? '';
    exMutual = true;
  }

  function addEx(e: SubmitEvent) {
    e.preventDefault();
    if (!session || !data) return;
    const r = addExclusion(data, exGiver, exReceiver, exMutual);
    if (!r.ok) return void (exError = r.error);
    session.update(r.data);
    showExclusionForm = false;
  }

  async function sortear() {
    if (!session || !data) return;
    drawError = '';
    drawing = true;
    try {
      const out = await performDraw(data);
      if (!out.ok) return void (drawError = out.message);
      session.update(out.data, out.cards);
    } finally {
      drawing = false;
    }
  }

  function again() {
    if (!session || !data) return;
    if (!confirm('Se hará un sorteo nuevo y los enlaces que ya hayas enviado dejarán de servir. ¿Seguro?')) return;
    session.update(resetDraw(data));
    void sortear();
  }

  function backToEdit() {
    if (!session || !data) return;
    if (!confirm('Para cambiar participantes o exclusiones hay que volver a sortear, y los enlaces que ya hayas enviado dejarán de servir. ¿Seguro?')) return;
    session.update(resetDraw(data));
  }

  function saveDetails() {
    if (!session || !data) return;
    const next = updateDetails(data, { nombre: data.nombre, presupuesto, fecha, mensaje });
    if (JSON.stringify([next.presupuesto, next.fecha, next.mensaje]) === JSON.stringify([data.presupuesto, data.fecha, data.mensaje])) return;
    if (drawn && !confirm('Cambiar estos detalles obliga a volver a sortear y los enlaces anteriores dejarán de servir. ¿Seguro?')) {
      presupuesto = data.presupuesto ?? '';
      fecha = data.fecha ?? '';
      mensaje = data.mensaje ?? '';
      return;
    }
    session.update(next);
  }

  function shareFor(id: string) {
    const p = data?.participants.find((x) => x.id === id);
    const link = p && data && cardLink(location.origin, p);
    return p && data && link ? { p, link, ...buildShare(data.nombre, p.nombre, link, p) } : null;
  }

  /** Lo marca como enviado en cuanto se elige un canal (el navegador no puede saber si de verdad se envía). */
  function markSent(cardId?: string) {
    if (!cardId || !session) return;
    session.markSent(cardId).catch(() => {});
  }

  async function nativeShare(id: string) {
    const sh = shareFor(id);
    if (!sh) return;
    try {
      await navigator.share({ text: sh.text });
      markSent(sh.p.cardId);
      sendingId = null;
    } catch {
      /* cancelado */
    }
  }

  async function copyMessage(id: string) {
    const sh = shareFor(id);
    if (!sh) return;
    try {
      await navigator.clipboard.writeText(sh.text);
      copiedId = id;
      setTimeout(() => (copiedId = null), 2000);
      markSent(sh.p.cardId);
    } catch {
      prompt('Copia este mensaje:', sh.text);
    }
  }

  async function copyLink(id: string) {
    const p = data?.participants.find((x) => x.id === id);
    const link = p && cardLink(location.origin, p);
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      copiedId = id;
      setTimeout(() => (copiedId = null), 2000);
    } catch {
      prompt('Copia este enlace:', link);
    }
  }

  async function copyCode() {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(formatOrganizerCode(session.code));
    } catch {
      /* seleccionable */
    }
  }

  async function deleteAll() {
    if (!session) return;
    if (!confirm('¿Borrar este sorteo para siempre? Los enlaces enviados dejarán de funcionar.')) return;
    await session.remove();
    forget(session.code);
    clearCurrent();
    goto('/');
  }

  const sentCount = $derived(data ? data.participants.filter((p) => !p.esOrganizador && session?.cards.find((c) => c.id === p.cardId)?.sentAt).length : 0);
  const toSend = $derived(data ? data.participants.filter((p) => !p.esOrganizador).length : 0);

  function statusOf(cardId?: string) {
    const c = session?.cards.find((x) => x.id === cardId);
    return { sent: !!c?.sentAt, seen: !!c?.seenAt };
  }
</script>

<svelte:head><title>{data?.nombre ?? 'Sorteo'} · Amigo invisible</title></svelte:head>

<main>
  {#if loadError}
    <div class="notice warn" role="alert">{loadError}</div>
    <a class="btn" href="/">Volver al inicio</a>
  {:else if newCode}
    <h1>¡Nuevo sorteo creado!</h1>
    <p class="muted">Es un sorteo distinto, con su propio código. El anterior sigue guardado en «Mis sorteos».</p>
    <CodeCard code={newCode} nombre={nextName} oncontinue={continueToNext} />
  {:else if !session || !data}
    <p class="center"><span class="spinner"></span> Abriendo el sorteo…</p>
  {:else}
    <h1>{data.nombre}</h1>
    <div class="row wrap">
      <div class="savebar grow" class:err={session.saveState === 'error' || session.saveState === 'conflict'} aria-live="polite">
        {#if session.saveState === 'saving'}<span class="spinner"></span> Guardando…
        {:else if session.saveState === 'saved'}✓ Guardado y cifrado
        {:else if session.saveState === 'conflict'}⚠ {session.saveError}
        {:else}⚠ No se pudo guardar. {session.saveError} <button class="btn small" onclick={() => session?.retry()}>Reintentar</button>{/if}
      </div>
      <button class="btn small plain" onclick={() => (showCode = !showCode)}>🔑 Código</button>
    </div>

    {#if showCode}
      <div class="card">
        <p class="muted">Tu código de organizador. Guárdalo: sirve para abrir este sorteo desde otro dispositivo.</p>
        <div class="code">{formatOrganizerCode(session.code)}</div>
        <button class="btn small" onclick={copyCode}>Copiar</button>
      </div>
    {/if}

    {#if !drawn}
      <!-- 1. Participantes -->
      <section class="card">
        <h2><span class="step">1</span>¿Quién juega? ({data.participants.length})</h2>
        <ul class="list">
          {#each data.participants as p (p.id)}
            <li>
              {#if editingId === p.id}
                <form class="grow stack" onsubmit={saveEdit}>
                  <input type="text" maxlength={MAX_NAME} bind:value={editName} aria-label="Nombre" />
                  <input type="text" inputmode="email" bind:value={editContact} placeholder="Móvil o correo (opcional)" aria-label="Móvil o correo" />
                  {#if editError}<div class="notice warn" role="alert">{editError}</div>{/if}
                  <div class="row"><button class="btn small primary">Guardar</button><button type="button" class="btn small" onclick={() => (editingId = null)}>Cancelar</button></div>
                </form>
              {:else}
                <div class="grow">
                  <span class="name">{p.nombre}</span>
                  {#if p.esOrganizador}<span class="chip me">tú</span>{/if}
                  {#if contactLabel(p)}<div class="muted">{contactLabel(p)}</div>{/if}
                </div>
                <button class="btn small plain" onclick={() => startEdit(p.id)} aria-label={`Editar a ${p.nombre}`}>✏️</button>
                <button class="btn small plain" onclick={() => remove(p.id)} aria-label={`Quitar a ${p.nombre}`}>🗑️</button>
              {/if}
            </li>
          {/each}
        </ul>

        <form class="stack" onsubmit={add}>
          <input bind:this={nameInput} type="text" maxlength={MAX_NAME} placeholder="Nombre" aria-label="Nombre" bind:value={nombre} oninput={() => (addError = '')} autocomplete="off" />
          <input type="text" inputmode="email" placeholder="Móvil o correo (opcional)" aria-label="Móvil o correo" bind:value={contacto} oninput={() => (addError = '')} autocomplete="off" />
          {#if addError}<div class="notice warn" role="alert">{addError}</div>{/if}
          <button class="btn big">＋ Añadir</button>
        </form>
        <p class="muted">El móvil o el correo solo sirve para abrir el chat directamente cuando envíes los resultados.</p>
      </section>

      <!-- 2. Exclusiones -->
      <section class="card">
        <h2><span class="step">2</span>¿Alguien no puede regalar a otra persona?</h2>
        <p class="muted">Por ejemplo, las parejas. Es opcional.</p>
        {#if data.exclusions.length}
          <ul class="list">
            {#each data.exclusions as e, i (e.giver + e.receiver)}
              <li>
                <span class="grow name">{nameOf(e.giver)} {e.mutual ? '⇄' : '→'} {nameOf(e.receiver)}</span>
                <button class="btn small plain" onclick={() => session && data && session.update(removeExclusion(data, i))} aria-label="Quitar exclusión">🗑️</button>
              </li>
            {/each}
          </ul>
        {/if}

        {#if showExclusionForm}
          <form class="stack" onsubmit={addEx}>
            <select bind:value={exGiver} aria-label="Quién no puede regalar">
              {#each data.participants as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
            </select>
            <div class="center muted">no puede regalar a</div>
            <select bind:value={exReceiver} aria-label="A quién no puede regalar">
              {#each data.participants as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
            </select>
            <label class="check">
              <input type="checkbox" bind:checked={exMutual} />
              y {nameOf(exReceiver)} tampoco a {nameOf(exGiver)}
            </label>
            {#if exError}<div class="notice warn" role="alert">{exError}</div>{/if}
            <div class="row"><button class="btn primary grow">Añadir exclusión</button><button type="button" class="btn" onclick={() => (showExclusionForm = false)}>Cancelar</button></div>
          </form>
        {:else}
          <button class="btn big" disabled={data.participants.length < 2} onclick={openExclusionForm}>＋ Añadir exclusión</button>
        {/if}
      </section>

      <details class="card">
        <summary>Detalles opcionales (presupuesto, fecha, mensaje)</summary>
        <label for="pres">Presupuesto (€)</label>
        <input id="pres" type="number" inputmode="decimal" min="0" max="100000" placeholder="20" bind:value={presupuesto} onchange={saveDetails} />
        <label for="fecha">Fecha del intercambio</label>
        <input id="fecha" type="date" bind:value={fecha} onchange={saveDetails} />
        <label for="msg">Mensaje para todos</label>
        <textarea id="msg" rows="3" maxlength="300" placeholder="Nos vemos en casa de la abuela a las 5" bind:value={mensaje} onchange={saveDetails}></textarea>
      </details>

      <!-- 3. Sortear -->
      <section class="card">
        <h2><span class="step">3</span>Sortear</h2>
        {#if data.participants.length < MIN_PARTICIPANTS}
          <p class="muted">Añade al menos {MIN_PARTICIPANTS} personas para poder sortear.</p>
        {/if}
        {#if data.anterior}
          <label class="check">
            <input
              type="checkbox"
              checked={data.noRepetir !== false}
              onchange={(e) => session && data && session.update({ ...data, noRepetir: e.currentTarget.checked })}
            />
            <span>No repetir lo del sorteo anterior<br /><span class="muted">«{data.anterior.nombre}»</span></span>
          </label>
        {/if}
        {#if drawable}
          <div class="notice warn" role="alert">{drawable}</div>
          {#if failsOnlyBecauseOfPrevious(data)}
            <button class="btn big" style="margin-bottom: 0.7rem" onclick={allowRepeats}>Permitir repeticiones</button>
          {/if}
        {/if}
        {#if drawError && drawError !== drawable}<div class="notice warn" role="alert">{drawError}</div>{/if}
        <button class="btn primary big" disabled={drawing || data.participants.length < MIN_PARTICIPANTS || !!drawable} onclick={sortear}>
          {#if drawing}<span class="spinner"></span> Sorteando…{:else}🎲 Sortear{/if}
        </button>
      </section>
    {:else}
      <section class="card">
        <h2>🎉 ¡Sorteo hecho!</h2>
        <p>Envía a cada persona <strong>su enlace personal</strong>. Solo ella podrá ver a quién le toca; tú tampoco lo ves aquí.</p>
        {#if toSend > 0}<p class="muted" aria-live="polite">Enviados: <strong>{sentCount} de {toSend}</strong></p>{/if}
        <ul class="list">
          {#each data.participants as p (p.id)}
            {@const st = statusOf(p.cardId)}
            <li>
              <div class="grow">
                <span class="name">{p.nombre}</span>
                {#if p.esOrganizador}<span class="chip me">tú</span>{/if}
                <div>
                  {#if st.seen}<span class="chip ok">visto</span>{:else if st.sent}<span class="chip">enviado</span>{:else}<span class="chip">pendiente</span>{/if}
                </div>
              </div>
              {#if p.esOrganizador}
                <a class="btn small primary" href={cardLink(location.origin, p) ?? '#'} target="_blank" rel="noopener">Ver el mío</a>
              {:else}
                <button class="btn small primary" aria-expanded={sendingId === p.id} onclick={() => (sendingId = sendingId === p.id ? null : p.id)}>
                  {st.sent ? 'Reenviar' : 'Enviar'}
                </button>
              {/if}
              {#if sendingId === p.id && !p.esOrganizador}
                {@const sh = shareFor(p.id)}
                {#if sh}
                  <div class="sheet" role="group" aria-label={`Enviar a ${p.nombre}`}>
                    <div class="muted">Enviar a <strong>{p.nombre}</strong> por:</div>
                    <div class="channels">
                      {#if canShare}<button class="btn primary" onclick={() => nativeShare(p.id)}>📲 Elegir app…</button>{/if}
                      <a class="btn" href={sh.whatsapp} target="_blank" rel="noopener noreferrer" onclick={() => markSent(p.cardId)}>💬 WhatsApp</a>
                      <a class="btn" href={sh.telegram} target="_blank" rel="noopener noreferrer" onclick={() => markSent(p.cardId)}>✈️ Telegram</a>
                      <a class="btn" href={sh.sms} onclick={() => markSent(p.cardId)}>✉️ SMS</a>
                      <a class="btn" href={sh.correo} onclick={() => markSent(p.cardId)}>📧 Correo</a>
                      <button class="btn" onclick={() => copyMessage(p.id)}>{copiedId === p.id ? '✓ Copiado' : '📋 Copiar mensaje'}</button>
                    </div>
                    {#if !p.movil && !p.correo}<p class="muted">Como no tiene móvil ni correo apuntado, elegirás tú el chat al abrir la app.</p>{/if}
                  </div>
                {/if}
              {/if}
            </li>
          {/each}
        </ul>
        <p class="muted">Pulsa <strong>Enviar</strong>, elige cómo y solo te queda darle a «enviar» en esa app. El mensaje lleva su enlace, no el nombre de su amigo invisible.</p>
      </section>

      {#if data.presupuesto || data.fecha || data.mensaje}
        <div class="card muted">
          {#if data.presupuesto}Presupuesto: {data.presupuesto} € · {/if}
          {#if data.fecha}Fecha: {new Date(data.fecha + 'T00:00').toLocaleDateString('es-ES', { dateStyle: 'long' })} · {/if}
          {#if data.mensaje}«{data.mensaje}»{/if}
        </div>
      {/if}

      <div class="stack">
        <button class="btn big" onclick={again}>🔁 Volver a sortear</button>
        <button class="btn big" onclick={backToEdit}>✏️ Cambiar participantes o exclusiones</button>
      </div>

      <section class="card" style="margin-top: 1.2rem">
        <h2>📅 ¿Otro año?</h2>
        <p class="muted">Crea un sorteo nuevo con la misma gente y exclusiones, y evita que a nadie le vuelva a tocar la misma persona.</p>
        {#if showNext}
          <form class="stack" onsubmit={createNext}>
            <label for="next-name">Nombre del nuevo sorteo</label>
            <input id="next-name" type="text" maxlength="60" bind:value={nextName} />
            <label class="check">
              <input type="checkbox" bind:checked={nextNoRepetir} />
              No repetir lo de este sorteo
            </label>
            {#if nextError}<div class="notice warn" role="alert">{nextError}</div>{/if}
            <div class="row">
              <button class="btn primary grow" disabled={nextBusy}>{#if nextBusy}<span class="spinner"></span> Creando…{:else}Crear nuevo sorteo{/if}</button>
              <button type="button" class="btn" onclick={() => (showNext = false)}>Cancelar</button>
            </div>
          </form>
        {:else}
          <button class="btn big" onclick={openNext}>Nuevo sorteo a partir de este</button>
        {/if}
      </section>
    {/if}

    <p class="center" style="margin-top: 2rem"><button class="btn small danger" onclick={deleteAll}>Borrar este sorteo</button></p>
  {/if}
</main>
