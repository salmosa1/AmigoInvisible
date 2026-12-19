# Amigo Invisible — Documento de alcance

> Versión 1.0 · 19/12/2026 · Estado: **aprobado, listo para desarrollar**
>
> Historial: 0.1 propuesta inicial · 0.2 todo gratis y envío asistido ·
> 0.3 exclusiones en uno o dos sentidos y "no repetir" · **1.0 alojamiento en
> Cloudflare (servidor gratuito)**.

## 1. Objetivo

Una aplicación web muy sencilla e intuitiva, cómoda de usar desde el móvil,
para organizar el sorteo de un amigo invisible:

1. El organizador apunta a los participantes.
2. Marca quién no puede regalar a quién.
3. Pulsa "Sortear".
4. Con un par de toques, envía a cada uno su enlace personal por WhatsApp,
   Telegram, SMS o correo.
5. Cada participante abre el enlace y ve, en grande, a quién le regala.

**Principios:** gratis, sin registros, sin instalar nada, y que cualquiera de
la familia lo entienda sin explicaciones.

## 2. Usuarios

| Rol | Qué hace |
|---|---|
| **Organizador** | Crea el sorteo, apunta participantes y exclusiones, sortea y envía los enlaces. Por defecto también participa (se puede desactivar). Entra con su **enlace de organizador** secreto, desde cualquier móvil u ordenador; no hay usuario ni contraseña. |
| **Participante** | Recibe un mensaje con un enlace, lo abre y ve a quién le regala. Nada más. |

## 3. Funcionalidades

### 3.1 Dentro del alcance

**Crear el sorteo**
- Nombre del sorteo (p. ej. "Navidad familia 2026").
- Opcional: presupuesto, fecha del intercambio y un mensaje libre. Se muestran
  al participante junto a su resultado.
- Al crearlo, la app muestra el **enlace de organizador** con botones para
  copiarlo y enviárselo a uno mismo (p. ej. por WhatsApp), y avisa de que
  no hay que compartirlo. En el dispositivo donde se creó, la app lo recuerda
  y lo muestra en la portada ("Mis sorteos").

**Participantes**
- Añadir, editar y eliminar con un formulario mínimo: **nombre** y,
  opcionalmente, **móvil o correo** (sirve para que el botón de envío abra
  directamente la conversación con esa persona).
- Mínimo 3 participantes.
- El organizador aparece en la lista con el interruptor
  **"Yo también participo"**, activado por defecto.

**Exclusiones**
- Una sola acción: **"Ana no puede regalar a Luis"**, eligiendo las dos
  personas, con la casilla **"y Luis tampoco a Ana"** marcada por defecto.
  Si se desmarca, la exclusión vale solo en un sentido.
- En la lista se ve de forma clara: `Ana ⇄ Luis` (los dos sentidos) o
  `Ana → Luis` (solo uno).
- Si las exclusiones hacen imposible el sorteo, la app lo dice con un mensaje
  claro ("Con estas exclusiones no hay forma de repartir, quita alguna").

**Sorteo**
- Asignación aleatoria donde nadie se regala a sí mismo y se respetan las
  exclusiones.
- Se hace en el servidor con aleatoriedad criptográfica.
- Si existe una solución, la encuentra siempre.
- Botón "Volver a sortear" mientras no se haya enviado ningún enlace.
- Una vez enviado algún enlace, editar participantes o exclusiones exige
  volver a sortear, y la app avisa de que los enlaces ya enviados dejarán de
  servir.

**No repetir el sorteo anterior**
- En un sorteo ya hecho, botón **"Nuevo sorteo a partir de este"** (p. ej. el
  año siguiente): copia participantes y exclusiones, y se pueden añadir o
  quitar personas.
- Opción **"No repetir lo del año pasado"**, activada por defecto: si Ana
  regaló a Luis, este año no le puede volver a tocar Luis.
- Si con esa restricción no hay forma de repartir, la app lo avisa y ofrece
  sortear permitiendo repeticiones.

**Envío asistido (gratis)**
- Tras sortear, se ve la lista de participantes y junto a cada uno un botón
  **"Enviar"**. Al pulsarlo:
  - En el móvil se abre el menú de compartir del teléfono (el mismo que
    usas para mandar una foto) con el mensaje ya escrito. Eliges WhatsApp,
    Telegram, SMS, correo… y la persona.
  - Si tiene móvil apuntado, hay además un acceso directo a WhatsApp con su
    chat ya abierto; si tiene correo, uno a correo.
- El mensaje lleva el enlace personal, **no el nombre del amigo invisible**:
  > 🎁 ¡Hola Ana! Ya está el sorteo del amigo invisible "Navidad familia 2026".
  > Abre este enlace para ver a quién te toca: https://…
- Estado de cada participante en la lista: **pendiente → enviado → visto**.
  "Visto" se marca solo cuando la persona abre su enlace y pulsa
  "Descubrir".
- El organizador puede volver a enviar a cualquiera cuando quiera.

**Página del participante**
- Al abrir su enlace ve una pantalla limpia:
  *"Ana, te toca regalar a… **LUIS** 🎁"*, con presupuesto, fecha y mensaje
  si se pusieron.
- Para que nadie lo vea de reojo, el nombre aparece al pulsar "Descubrir".

**Privacidad**
- El organizador **no ve** las asignaciones de los demás en su panel, solo
  los estados de envío.
- Los enlaces llevan códigos largos y aleatorios imposibles de adivinar.
- Borrado automático: un sorteo y sus datos se eliminan si pasan **18 meses**
  sin usarse (da margen para usarlo como base del año siguiente).
- Botón "Borrar sorteo" para eliminarlo en cualquier momento.

**Interfaz**
- En español, letra grande, pocos botones, pensada primero para el móvil.
- Se puede añadir a la pantalla de inicio como si fuera una app.

### 3.2 Fuera del alcance (por ahora)

- Cuentas de usuario y login.
- Envío automático (correo, SMS o WhatsApp sin que nadie pulse "enviar").
- Ver el resultado completo del sorteo desde el panel del organizador.
- App nativa, listas de deseos, chat anónimo, varios idiomas.

## 4. Flujo de uso

```
Organizador                                   Participante
───────────                                   ────────────
1. "Nuevo sorteo" → nombre
   → guarda su enlace de organizador
2. Añade participantes (nombre + móvil/correo)
   [x] Yo también participo
3. "Ana no puede regalar a Luis" [x] y al revés (opcional)
4. "Sortear"
5. Pulsa "Enviar" junto a cada nombre
   → elige WhatsApp / Telegram / SMS / correo ──► recibe mensaje con enlace
6. Ve el estado de cada uno:                      abre enlace → "Descubrir"
   pendiente / enviado / visto ◄──────────────────  "Te toca regalar a LUIS 🎁"

Al año siguiente: "Nuevo sorteo a partir de este" → [x] No repetir lo del año pasado
```

## 5. Arquitectura

Web con un pequeño servidor y base de datos, alojados en el **plan gratuito
de Cloudflare**. Los límites gratuitos (5 millones de lecturas y 100.000
escrituras al día, 500 MB por base de datos) quedan muy lejos del uso de un
amigo invisible.

| Pieza | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript | Un solo lenguaje en web y servidor. |
| Framework | SvelteKit | Web y servidor en un mismo proyecto; ligero y rápido en móviles. |
| Alojamiento | Cloudflare Pages (con funciones de servidor) | Gratis; se publica solo al subir cambios a GitHub. |
| Base de datos | Cloudflare D1 (SQLite) | Gratis e integrada con lo anterior. |
| Envío | Menú de compartir del móvil (Web Share API), enlaces `wa.me` y `mailto:` | Gratis, todos los canales. |
| Tests | Vitest | Sobre todo para el algoritmo de sorteo. |

### Modelo de datos

- **sorteo**: id, nombre, presupuesto, fecha, mensaje, token_organizador,
  sorteo_anterior_id, no_repetir_anterior, estado (borrador / sorteado),
  creado, última_actividad.
- **participante**: id, sorteo_id, nombre, móvil, correo, es_organizador,
  token_personal, enviado_en, visto_en.
- **exclusión**: sorteo_id, regala_id, no_puede_regalar_a_id (una fila por
  sentido; "en los dos sentidos" son dos filas).
- **asignación**: sorteo_id, regala_id, recibe_id.

Para "no repetir", al crear un sorteo a partir de otro se recuerda qué
participante nuevo corresponde a cada uno del anterior, y las asignaciones
anteriores se aplican como exclusiones de un solo sentido.

## 6. Dominio de 1&1 (IONOS) y publicación

El dominio de IONOS se queda en IONOS; solo se usa para dar a la app una
dirección bonita, por ejemplo `amigo.tudominio.es`. No se toca nada de lo que
ya tengas (web, correo).

Pasos (te guiaré en cada uno cuando lleguemos):

1. **Crear una cuenta gratuita en Cloudflare** (correo y contraseña; no pide
   tarjeta). Esto lo tienes que hacer tú.
2. En Cloudflare, conectar el repositorio de GitHub. A partir de ahí, cada
   cambio que suba se publica solo.
3. Crear la base de datos D1 y enlazarla (unos clics; te diré cuáles).
4. Mientras tanto la app ya funciona en una dirección gratuita del tipo
   `amigoinvisible.pages.dev`.
5. Para usar tu dominio: en Cloudflare añadir `amigo.tudominio.es` como
   dominio personalizado, y en el panel de IONOS → Dominios → DNS añadir
   **un** registro `CNAME`: nombre `amigo`, valor `amigoinvisible.pages.dev`.
   El candado HTTPS se activa solo.

## 7. Requisitos no funcionales

- **Intuitiva:** cualquier persona debe poder crear y enviar un sorteo sin
  instrucciones. Pantallas con una sola acción principal.
- **Móvil primero:** utilizable con una mano en una pantalla de 360 px.
- **Fiabilidad del sorteo:** tests que comprueban que nunca hay
  autoasignaciones ni exclusiones incumplidas, y que se detectan los casos
  imposibles.
- **Coste:** cero euros.

## 8. Plan por fases

1. **Núcleo:** algoritmo de sorteo con exclusiones y "no repetir" + tests.
2. **Web:** crear sorteo, participantes, exclusiones, sortear, página del
   participante, base de datos (en local).
3. **Envío y estados:** botón "Enviar", WhatsApp y correo directos,
   estados pendiente / enviado / visto.
4. **Año siguiente:** "Nuevo sorteo a partir de este" con "No repetir".
5. **Publicación:** Cloudflare (cuenta, base de datos, despliegue) y
   subdominio en IONOS.

## 9. Pendiente

- Subdominio que quieres usar (p. ej. `amigo.tudominio.es`). Solo hace falta
  en la fase 5.
