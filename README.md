# Amigo Invisible

Aplicación web (pensada para móvil) para sortear el amigo invisible, con
exclusiones, cifrado de extremo a extremo y envío asistido de los resultados por
WhatsApp, Telegram, SMS o correo.

- Alcance del proyecto: [docs/ALCANCE.md](docs/ALCANCE.md)

## Estado

| Fase | Estado |
|---|---|
| 1. Núcleo: sorteo y cifrado | ✅ hecho |
| 2. Web: crear, participantes, exclusiones, sortear, enlaces personales | ✅ hecho |
| 3. Envío con un toque (WhatsApp, Telegram, SMS, correo) y estados | ✅ hecho |
| 4. Año siguiente («no repetir») | ✅ hecho |
| 5. Publicación en Cloudflare | ✅ https://amigoinvisible.morsaapps.workers.dev |
| 5b. Dominio propio (`amigoinvisible.morsaapps.com`) | pendiente de decidir, ver [docs/PUBLICAR.md](docs/PUBLICAR.md) |

## Desarrollo

Requiere Node 22.17 o superior.

```bash
npm install
npm run dev        # http://127.0.0.1:5173 (base de datos D1 local, se crea sola)
npm test           # pruebas del sorteo, el cifrado y la API
npm run typecheck  # compila y comprueba tipos (también de los .svelte)
```

Prueba completa en un navegador (necesita Playwright instalado y `npm run dev` en marcha):

```bash
npm run e2e
```

Publicar: ver [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Cómo está organizado

```
src/lib/core/      lógica pura, se ejecuta en el navegador
  draw.ts          sorteo con exclusiones (siempre encuentra solución si existe)
  crypto.ts        AES-256-GCM, código de organizador, derivación de llaves
  sorteo.ts        edición del sorteo, tarjetas cifradas, mensajes de error
  contact.ts       validación de móvil/correo
  share.ts         mensaje y enlaces de envío por canal
src/lib/server/    API y almacenamiento: solo ven texto cifrado
src/lib/client/    sesión del organizador (guarda cada cambio cifrado) y llamadas a la API
src/routes/        pantallas: inicio, nuevo, abrir, panel, p/[id] (participante), api/
```

Los imports internos usan `#lib/…` (SvelteKit 3 sustituye a `$lib`).

## Seguridad en una línea

Los nombres, móviles, correos y resultados se cifran en el navegador; las
llaves viajan en el código de organizador o tras el `#` del enlace de cada
participante, así que el servidor nunca puede leerlos. Detalle en el §6 del
[documento de alcance](docs/ALCANCE.md).
