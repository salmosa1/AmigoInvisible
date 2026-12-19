<script lang="ts">
  /** Pantalla "guarda tu código de organizador" (al crear un sorteo, nuevo o derivado de otro). */
  let { code, nombre, oncontinue }: { code: string; nombre: string; oncontinue: () => void } = $props();

  let saved = $state(false);
  let copied = $state(false);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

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

<div class="card">
  <h2>🔑 Guarda tu código de organizador</h2>
  <p>
    Es la única forma de volver a abrir el sorteo desde otro móvil u ordenador. Nadie puede recuperarlo por ti,
    así que apúntalo, hazle una captura o envíatelo.
  </p>
  <div class="code" aria-label="Código de organizador">{code}</div>
  <div class="row wrap">
    <button class="btn" onclick={copy}>{copied ? '✓ Copiado' : 'Copiar'}</button>
    {#if canShare}<button class="btn" onclick={share}>Enviármelo</button>{/if}
  </div>
  <p class="muted">No lo compartas: quien lo tenga puede ver y cambiar el sorteo.</p>
  <label class="check">
    <input type="checkbox" bind:checked={saved} />
    Ya lo he guardado
  </label>
  <button class="btn primary big" disabled={!saved} onclick={oncontinue}>Continuar</button>
</div>
