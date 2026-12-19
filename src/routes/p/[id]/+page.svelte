<script lang="ts">
  import { page } from '$app/state';
  import { getTarjetaRemote, markSeenRemote } from '#lib/client/api.ts';
  import { decryptJson, importCardKey } from '#lib/core/crypto.ts';
  import type { CardPayload } from '#lib/core/sorteo.ts';
  import { onMount } from 'svelte';

  let view = $state<'loading' | 'ready' | 'revealed' | 'broken' | 'missing' | 'busy'>('loading');
  let card = $state<CardPayload>();

  onMount(async () => {
    const id = page.params.id!;
    const keyText = location.hash.slice(1);
    if (!keyText) return void (view = 'broken');
    try {
      const key = await importCardKey(keyText);
      const remote = await getTarjetaRemote(id);
      card = await decryptJson<CardPayload>(key, remote.data, id);
      view = 'ready';
    } catch (e) {
      const status = e instanceof Error && 'status' in e ? (e as { status: number }).status : 0;
      view = status === 404 ? 'missing' : status === 429 ? 'busy' : 'broken';
    }
  });

  function reveal() {
    view = 'revealed';
    void markSeenRemote(page.params.id!).catch(() => {});
  }
</script>

<svelte:head><title>Tu amigo invisible</title></svelte:head>

<main>
  {#if view === 'loading'}
    <p class="center"><span class="spinner"></span> Abriendo…</p>
  {:else if view === 'broken'}
    <div class="notice warn" role="alert">
      Este enlace está incompleto o no es válido. Pídele a quien te lo envió que lo copie entero.
    </div>
  {:else if view === 'busy'}
    <div class="notice warn" role="alert">Hay demasiadas visitas seguidas. Espera un minuto y recarga la página.</div>
  {:else if view === 'missing'}
    <div class="notice warn" role="alert">
      Este enlace ya no sirve: el sorteo se ha repetido o se ha borrado. Pídele a quien lo organiza uno nuevo.
    </div>
  {:else if card}
    <div class="hero">
      <div class="gift">🎁</div>
      <p class="muted">{card.sorteo}</p>
      <h1>Hola, {card.para}</h1>
    </div>

    {#if view === 'ready'}
      <p class="center">Asegúrate de que nadie mira tu pantalla.</p>
      <button class="btn primary big" onclick={reveal}>🎁 Descubrir a quién te toca</button>
    {:else}
      <p class="center">Te toca regalar a…</p>
      <div class="reveal-name" aria-live="polite">{card.regalaA}</div>

      {#if card.presupuesto || card.fecha || card.mensaje}
        <div class="card">
          {#if card.presupuesto}<p>💶 Presupuesto: <strong>{card.presupuesto} €</strong></p>{/if}
          {#if card.fecha}<p>📅 Fecha: <strong>{new Date(card.fecha + 'T00:00').toLocaleDateString('es-ES', { dateStyle: 'long' })}</strong></p>{/if}
          {#if card.mensaje}<p>💬 {card.mensaje}</p>{/if}
        </div>
      {/if}
      <p class="muted center">Guarda este enlace para volver a verlo. Es solo para ti: no lo compartas.</p>
    {/if}
  {/if}
</main>
