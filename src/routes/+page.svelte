<script lang="ts">
  import { goto } from '$app/navigation';
  import { listSaved, setCurrent, type SavedSorteo } from '#lib/client/storage.ts';
  import { formatOrganizerCode } from '#lib/core/crypto.ts';
  import { onMount } from 'svelte';

  let saved = $state<SavedSorteo[]>([]);
  onMount(() => (saved = listSaved()));

  function open(s: SavedSorteo) {
    setCurrent(s.code);
    goto('/panel');
  }
</script>

<svelte:head><title>Amigo invisible</title></svelte:head>

<main>
  <div class="hero">
    <div class="gift">🎁</div>
    <h1>Amigo invisible</h1>
    <p class="muted">Organiza el sorteo en un minuto.<br />Gratis, sin registrarte y con los datos cifrados.</p>
  </div>

  <a class="btn primary big" href="/nuevo">Crear un sorteo</a>

  {#if saved.length}
    <div class="card">
      <h2>Mis sorteos</h2>
      <ul class="list">
        {#each saved as s (s.code)}
          <li>
            <span class="grow name">{s.nombre}</span>
            <button class="btn small" onclick={() => open(s)} aria-label={`Abrir ${s.nombre}`}>Abrir</button>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  <p class="center"><a href="/abrir">Ya tengo un código de organizador</a></p>

  <p class="muted center">
    Los nombres, móviles y resultados se cifran en tu móvil. Ni siquiera el servidor puede leerlos.
  </p>
</main>
