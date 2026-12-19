<script lang="ts">
  import { goto } from '$app/navigation';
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
  let saved = $state(false);
  let copied = $state(false);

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

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      /* el código está seleccionable */
    }
  }

  async function share() {
    try {
      await navigator.share({ title: 'Código de organizador', text: `Código de organizador del amigo invisible "${nombre.trim()}": ${code}` });
    } catch {
      /* cancelado */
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
    <div class="card">
      <h2>🔑 Guarda tu código de organizador</h2>
      <p>
        Es la única forma de volver a abrir el sorteo desde otro móvil u ordenador. Nadie puede recuperarlo por ti,
        así que apúntalo, hazle una captura o envíatelo.
      </p>
      <div class="code" aria-label="Código de organizador">{code}</div>
      <div class="row wrap">
        <button class="btn" onclick={copy}>{copied ? '✓ Copiado' : 'Copiar'}</button>
        {#if typeof navigator !== 'undefined' && 'share' in navigator}
          <button class="btn" onclick={share}>Enviármelo</button>
        {/if}
      </div>
      <p class="muted">No lo compartas: quien lo tenga puede ver y cambiar el sorteo.</p>
      <label class="check">
        <input type="checkbox" bind:checked={saved} />
        Ya lo he guardado
      </label>
      <button class="btn primary big" disabled={!saved} onclick={() => goto('/panel')}>Continuar</button>
    </div>
  {/if}
</main>
