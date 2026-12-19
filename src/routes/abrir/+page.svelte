<script lang="ts">
  import { goto } from '$app/navigation';
  import { Session } from '#lib/client/session.svelte.ts';
  import { remember, setCurrent } from '#lib/client/storage.ts';
  import { formatOrganizerCode, normalizeOrganizerCode } from '#lib/core/crypto.ts';

  let input = $state('');
  let busy = $state(false);
  let error = $state('');

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    error = '';
    const code = normalizeOrganizerCode(input);
    if (!code) {
      error = 'Ese código no es válido. Tiene 16 letras y números, por ejemplo K7P2-9XQM-4HTR-W8NC.';
      return;
    }
    busy = true;
    try {
      const s = await Session.open(code);
      if (!s) {
        error = 'No encontramos ningún sorteo con ese código. Revisa que esté bien escrito.';
        return;
      }
      remember(code, s.data.nombre);
      setCurrent(code);
      await goto('/panel');
    } catch (err) {
      error = err instanceof Error && err.message !== 'decrypt-failed' ? err.message : 'No se pudo abrir el sorteo.';
    } finally {
      busy = false;
    }
  }
</script>

<svelte:head><title>Abrir un sorteo · Amigo invisible</title></svelte:head>

<main>
  <h1>Abrir un sorteo</h1>
  <p class="muted">Escribe el código de organizador que te dimos al crearlo.</p>

  <form class="card" onsubmit={submit}>
    <label for="code">Código de organizador</label>
    <input
      id="code"
      type="text"
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
      placeholder="XXXX-XXXX-XXXX-XXXX"
      bind:value={input}
      oninput={() => {
        const n = normalizeOrganizerCode(input);
        if (n) input = formatOrganizerCode(n);
      }}
    />
    {#if error}<div class="notice warn" role="alert">{error}</div>{/if}
    <div style="margin-top: 1rem">
      <button class="btn primary big" disabled={busy || !input.trim()}>
        {#if busy}<span class="spinner"></span> Abriendo…{:else}Abrir{/if}
      </button>
    </div>
  </form>
</main>
