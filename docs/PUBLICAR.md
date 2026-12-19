# Publicar y actualizar la app

La app vive como un Worker de Cloudflare (web + API) con una base de datos D1.
Dirección actual: **https://amigoinvisible.morsaapps.workers.dev**

## Cómo está publicada ahora

Se publica con `scripts/deploy-embedded.mjs`, que usa `wrangler` y **incrusta los
archivos estáticos dentro del Worker** (unos 330 KB). Se eligió así porque el paso
normal de Cloudflare para subir archivos estáticos no funcionaba desde el entorno
donde se publicó. La configuración (base de datos, límites de peticiones) se lee de
`cloudflare.config.ts`, así que sigue habiendo una sola fuente de verdad.

```bash
# necesita un token de API de Cloudflare con permisos: Workers Scripts (editar) y D1 (editar)
export CLOUDFLARE_API_TOKEN=…        # el token
export CLOUDFLARE_ACCOUNT_ID=…       # id de la cuenta
export D1_DATABASE_ID=72d1b1c7-8c8e-4f5d-b768-dc8d95a1fe0b   # base de datos «amigoinvisible»
node scripts/deploy-embedded.mjs     # construye y publica
```

El id de la base de datos no es un secreto. Las tablas se crean solas en la primera
petición. Cada vez que cambie el código hay que volver a ejecutar el script.

Desde un ordenador con acceso normal a Cloudflare también vale el despliegue
estándar: `npx cf deploy` (sube los estáticos por el cauce habitual).

## Qué hay creado en la cuenta de Cloudflare

- Un Worker llamado `amigoinvisible`.
- Una base de datos D1 llamada `amigoinvisible`.
- La subdirección `morsaapps.workers.dev` de la cuenta.
- Las vistas previas de versión (`preview_urls`) están desactivadas.

## Dominio propio (pendiente de decidir)

Para usar `amigoinvisible.morsaapps.com` hay que pasar el DNS de `morsaapps.com` a
Cloudflare (ver §7 de [ALCANCE.md](ALCANCE.md)). Cuando se decida:

1. Revisar en Cloudflare que se han importado todos los registros actuales del dominio
   (web, correo…), sobre todo los `MX` y `TXT` del correo.
2. Cambiar los servidores de nombres en el panel de IONOS por los que indique Cloudflare.
3. Esperar a que Cloudflare marque el dominio como activo.
4. Añadir `domains: ['amigoinvisible.morsaapps.com']` al Worker en `cloudflare.config.ts`
   y publicar de nuevo.

## Limpieza al terminar

El token de API que se usó para publicar caduca el 26/12/2026. Conviene **borrarlo** en
Cloudflare (Mi perfil → Tokens de API) cuando no haga falta, y quitar la credencial del
entorno.
