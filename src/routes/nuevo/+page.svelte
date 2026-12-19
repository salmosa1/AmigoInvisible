<script lang="ts">
  import { goto } from '$app/navigation';
  import CodeCard from '#lib/components/CodeCard.svelte';
  import { Session } from '#lib/client/session.svelte.ts';
  import { remember, setCurrent } from '#lib/client/storage.ts';
  import { generateOrganizerCode } from '#lib/core/crypto.ts';
  import { MAX_NAME, newSorteo, validateName } from '#lib/core/sorteo.ts';

  let nombre = $state('');
  let miNombre = $state('');
  let participo = $state(true);
  let busy = $state(false);
  let error = $state('');

  let code = $state('');

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    error = '';
    if (!nombre.trim()) return void (error = 'Ponle un nombre al sorteo');
    if (participo) {
      const err = validateName(miNombre, []);
      if (err) return void (error = `Tu nombre: ${err.toLowerCase()}`);
    }
    busy = true;
    try {
      const c = generateOrganizerCode();
      const data = newSorteo(nombre, participo ? { nombre: miNombre } : undefined);
      const s = await Session.create(c, data);
      remember(s.code, data.nombre);
      setCurrent(s.code);
      code = c;
    } catch (err) {
      error = err instanceof Error ? err.message : 'No se pudo crear el sorteo';
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>Nuevo sorteo · Amigo invisible</title></svelte:head>

<main>
  {#if !code}
    <h1>Nuevo sorteo</h1>
    <form class="card" onsubmit={submit}>
      <label for="nombre">¿Cómo se llama el sorteo?</label>
      <input id="nombre" type="text" maxlength="60" placeholder="Navidad con la familia" bind:value={nombre} />

      <label class="check">
        <input type="checkbox" bind:checked={participo} />
        Yo también participo
      </label>

      {#if participo}
        <label for="mi">Tu nombre</label>
        <input id="mi" type="text" maxlength={MAX_NAME} autocomplete="given-name" placeholder="Ana" bind:value={miNombre} />
      {/if}

      {#if error}<div class="notice warn" role="alert">{error}</div>{/if}
      <div style="margin-top: 1rem">
        <button class="btn primary big" disabled={busy}>
          {#if busy}<span class="spinner"></span> Creando…{:else}Crear sorteo{/if}
        </button>
      </div>
    </form>
  {:else}
    <h1>¡Sorteo creado!</h1>
    <CodeCard {code} {nombre} oncontinue={() => goto('/panel')} />
  {/if}
</main>
