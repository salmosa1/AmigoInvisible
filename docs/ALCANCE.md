# Amigo Invisible — Documento de alcance

> Versión 0.3 · 19/12/2026 · Estado: **borrador para revisar**
>
> Cambios respecto a la 0.2: exclusiones en un sentido o en los dos, y no
> repetir el resultado del sorteo anterior (entra en el alcance). El
> alojamiento queda pendiente de decidir (§5).
>
> Cambios respecto a la 0.1: todo gratis, envío asistido por todos los canales,
> exclusiones simplificadas (siempre en los dos sentidos), el organizador
> participa por defecto, propuesta de app sin servidor y uso del dominio propio.

## 1. Objetivo

Una aplicación web, muy sencilla e intuitiva, usable cómodamente desde el móvil,
para organizar el sorteo de un amigo invisible:

1. El organizador apunta a los participantes.
2. Marca las parejas que no pueden tocarse.
3. Pulsa "Sortear".
4. Envía a cada uno su enlace personal por WhatsApp, Telegram, SMS o correo
   con un par de toques.
5. Cada participante abre el enlace y ve, en grande, a quién le regala.

**Principios:** gratis, sin registros, sin instalar nada, y que cualquiera de
la familia lo entienda sin explicaciones.

## 2. Usuarios

| Rol | Qué hace |
|---|---|
| **Organizador** | Crea el sorteo en su móvil, apunta participantes y exclusiones, sortea y envía los enlaces. Por defecto también participa (se puede desactivar). |
| **Participante** | Recibe un mensaje con un enlace, lo abre y ve a quién le regala. Nada más. |

## 3. Funcionalidades

### 3.1 Dentro del alcance

**Crear el sorteo**
- Nombre del sorteo (p. ej. "Navidad familia 2026").
- Opcional: presupuesto, fecha del intercambio y un mensaje libre. Se muestran
  al participante junto a su resultado.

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
- Aleatoriedad criptográfica del navegador (no `Math.random`).
- Si existe una solución, la encuentra siempre.
- Botón "Volver a sortear" mientras no se haya enviado nada.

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
- Cada participante queda marcado como **"enviado"** en la lista para saber
  a quién falta.
- El organizador puede volver a enviar a cualquiera cuando quiera.

**Página del participante**
- Al abrir su enlace ve una pantalla limpia:
  *"Ana, te toca regalar a… **LUIS** 🎁"*, con presupuesto, fecha y mensaje
  si se pusieron.
- Para que nadie lo vea de reojo, el nombre aparece al pulsar
  "Descubrir".

**Interfaz**
- En español, letra grande, pocos botones, pensada primero para el móvil.
- Se puede añadir a la pantalla de inicio como si fuera una app.

### 3.2 Fuera del alcance (por ahora)

- Cuentas de usuario y login.
- Envío automático (correo, SMS o WhatsApp sin que nadie pulse "enviar").
  Todos los canales automáticos que no requieren trámites piden algo de
  configuración, y el envío asistido cubre todos los canales gratis.
- Saber si el participante **ha abierto** su enlace (depende de §5).
- App nativa, listas de deseos, chat anónimo, varios idiomas.

## 4. Flujo de uso

```
Organizador (en su móvil)                     Participante
─────────────────────────                     ────────────
1. "Nuevo sorteo" → nombre
2. Añade participantes (nombre + móvil/correo)
   [x] Yo también participo
3. "Estos dos no pueden tocarse" (opcional)
4. "Sortear"
5. Pulsa "Enviar" junto a cada nombre
   → elige WhatsApp / Telegram / SMS / correo ──► recibe mensaje con enlace
6. La lista marca a quién ya se envió             abre enlace → "Descubrir"
                                                  → "Te toca regalar a LUIS 🎁"
```

## 5. Decisión técnica: dónde vive la app

> **Pendiente de decidir.** Hay tres opciones (ver §5.1); la de abajo es la
> versión sin servidor.

Como todo es gratis y asistido, **no hace falta servidor ni base de datos**:

- El sorteo se guarda en el propio móvil del organizador (almacenamiento del
  navegador).
- El resultado de cada participante va **dentro de su enlace personal**,
  codificado (no se lee a simple vista en el mensaje). La página del
  participante lo descodifica y lo muestra.
- La web son solo archivos estáticos, que se alojan gratis.

**Ventajas:** coste cero, nada que mantener, no guardamos datos personales de
nadie en ningún servidor, y es lo más fácil de publicar.

**Lo que se pierde frente a una versión con servidor:**
- No se puede saber si cada persona ha **abierto** su enlace (sí se sabe a
  quién se ha **enviado**).
- El sorteo vive en el móvil del organizador. Si borra los datos del
  navegador o cambia de móvil, ya no puede reenviar enlaces (los ya enviados
  siguen funcionando). Para cubrirlo, habrá un botón **"Copiar todos los
  enlaces"** para guardarlos donde quiera.
- La codificación evita que se vea el nombre por casualidad, pero no es un
  candado: alguien con conocimientos técnicos que tenga el enlace podría
  descifrarlo. Para un amigo invisible familiar es más que suficiente. (En
  cualquier diseño, quien tenga el enlace de otra persona puede abrirlo y ver
  su resultado.)

Si en el futuro se quisiera saber quién ha abierto su enlace, se puede
añadir un pequeño servidor gratuito sin cambiar la experiencia de uso.

### 5.1 Opciones de alojamiento

| Opción | Coste aprox. | Datos guardados | Ventajas | Inconvenientes |
|---|---|---|---|---|
| **A. Sin servidor** (GitHub Pages) | 0 € | En el móvil del organizador | Lo más simple; nada que mantener | No se sabe quién abrió su enlace; el historial para "no repetir" depende de no cambiar de móvil |
| **B. Servidor gratuito** (Cloudflare Workers + base de datos D1) | 0 € (límites gratuitos de sobra para este uso) | En la nube | Historial seguro para "no repetir", marca de "visto", gestionar el sorteo desde cualquier dispositivo | Algo más de código; datos personales en un servidor |
| **C. Hosting de IONOS** (plan con PHP + MySQL) | Desde ~1 €/mes de entrada; sube al renovar | En IONOS | Todo en el mismo proveedor que el dominio | De pago; obliga a PHP; más trabajo de mantenimiento |

Con las opciones A y B el dominio de IONOS se usa igual: solo se añade un
registro DNS apuntando al alojamiento gratuito.

### Tecnología

| Pieza | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript | Tipado, menos errores. |
| Interfaz | Svelte + Vite | Ligero y rápido en móviles. |
| Almacenamiento | `localStorage` del navegador | Sin servidor. |
| Envío | Menú de compartir del móvil (Web Share API), enlaces `wa.me`, `mailto:`, `sms:` | Gratis, todos los canales. |
| Tests | Vitest | Sobre todo para el algoritmo de sorteo. |
| Alojamiento | **GitHub Pages** | Gratis, el repositorio ya es público y se publica solo al subir cambios. |

## 6. Tu dominio de 1&1 (IONOS)

Lo normal es que un dominio de 1&1 incluya el **nombre** (p. ej.
`tudominio.es`), la gestión de sus **registros DNS** y, según el plan,
buzones de correo o un espacio web. Para esta app solo necesitamos los DNS.

**Propuesta:** publicar la app en un subdominio, por ejemplo
`amigo.tudominio.es`, alojado gratis en GitHub Pages:

1. Yo dejo la app publicada y configurada en GitHub Pages.
2. Tú entras en el panel de IONOS → Dominios → tu dominio → DNS y añades
   **un** registro tipo `CNAME`: nombre `amigo`, valor `salmosa1.github.io`.
   Te guiaré paso a paso con capturas o instrucciones exactas.
3. GitHub activa el candado HTTPS automáticamente.

No se toca nada de lo que ya tengas en el dominio (web, correo). Mientras
tanto, la app funcionará igualmente en `salmosa1.github.io/amigoinvisible`.

## 7. Requisitos no funcionales

- **Intuitiva:** cualquier persona debe poder crear y enviar un sorteo sin
  instrucciones. Pantallas con una sola acción principal.
- **Móvil primero:** utilizable con una mano en una pantalla de 360 px.
- **Fiabilidad del sorteo:** tests que comprueban que nunca hay
  autoasignaciones ni exclusiones incumplidas, y que se detectan los casos
  imposibles.
- **Coste:** cero euros.

## 8. Plan por fases

1. **Núcleo:** algoritmo de sorteo con exclusiones + tests.
2. **Web:** crear sorteo, participantes, exclusiones, sortear, página del
   participante.
3. **Envío:** botón "Enviar" con menú de compartir, WhatsApp y correo
   directos, marcas de "enviado", "Copiar todos los enlaces".
4. **Publicación:** GitHub Pages y subdominio en IONOS.

## 9. Preguntas abiertas

1. ¿Qué opción de alojamiento prefieres (§5.1)?
2. ¿Qué subdominio quieres usar? (p. ej. `amigo.tudominio.es`). Me basta con
   saberlo cuando lleguemos a la fase 4.
