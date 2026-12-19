# Amigo Invisible — Documento de alcance

> Versión 1.6 · 19/12/2026 · Estado: **aprobado; fases 1 a 4 hechas, fase 5 en curso**
>
> Historial: 0.1 propuesta inicial · 0.2 todo gratis y envío asistido ·
> 0.3 exclusiones en uno o dos sentidos y "no repetir" · 1.0 alojamiento en
> Cloudflare (servidor gratuito) · **1.1 cifrado de extremo a extremo: el
> servidor no puede leer ningún dato personal** · **1.2 código de
> organizador para recuperar el sorteo sin guardar enlaces** · **1.3 ajustes
> técnicos tras la fase 2 (Workers en lugar de Pages, SvelteKit 3)** · **1.4
> envío con un toque (fase 3)** · **1.5 otro año / no repetir (fase 4)** · **1.6 límite de
> peticiones, borrado automático y corrección sobre el dominio (fase 5)**.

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
| **Organizador** | Crea el sorteo, apunta participantes y exclusiones, sortea y envía los enlaces. Por defecto también participa (se puede desactivar). Entra con su **código de organizador** (p. ej. `K7P2-9XQM-4HTR-W8NC`), desde cualquier móvil u ordenador; no hay usuario ni contraseña. |
| **Participante** | Recibe un mensaje con un enlace, lo abre y ve a quién le regala. Nada más. |

## 3. Funcionalidades

### 3.1 Dentro del alcance

**Crear el sorteo**
- Nombre del sorteo (p. ej. "Navidad familia 2026").
- Opcional: presupuesto, fecha del intercambio y un mensaje libre. Se muestran
  al participante junto a su resultado.
- Al crearlo, la app muestra el **código de organizador**: 16 caracteres en
  4 grupos, p. ej. `K7P2-9XQM-4HTR-W8NC`. Sin letras que se confundan
  (no hay O/0, I/1/L) y sin distinguir mayúsculas. Botones para copiarlo,
  enviárselo a uno mismo o hacerle captura, y aviso de que no hay que
  compartirlo.
- En el dispositivo donde se creó, la app lo recuerda y muestra el sorteo en
  la portada ("Mis sorteos"), así que normalmente no hace falta teclearlo.
- Desde otro dispositivo: portada → **"Ya tengo un sorteo"** → escribir el
  código → se abre el panel.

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
- Con solo 3 personas, una exclusión en los dos sentidos hace imposible el
  sorteo (la app lo explica y sugiere dejarla en un solo sentido o añadir
  gente).
- Si las exclusiones hacen imposible el sorteo, la app lo dice con un mensaje
  claro ("Con estas exclusiones no hay forma de repartir, quita alguna").

**Sorteo**
- Asignación aleatoria donde nadie se regala a sí mismo y se respetan las
  exclusiones.
- Se hace en el navegador del organizador con aleatoriedad criptográfica,
  para que el servidor nunca conozca nombres ni resultados (ver §6).
- Si existe una solución, la encuentra siempre.
- Botón "Volver a sortear" mientras no se haya enviado ningún enlace.
- Una vez enviado algún enlace, editar participantes o exclusiones exige
  volver a sortear, y la app avisa de que los enlaces ya enviados dejarán de
  servir.

**No repetir el sorteo anterior**
- En un sorteo ya hecho, botón **"Nuevo sorteo a partir de este"** (p. ej. el
  año siguiente). Pide el nombre (propone el mismo con el año +1, p. ej.
  "Navidad 2026" → "Navidad 2027") y crea un sorteo **nuevo**, con su propio
  código de organizador, que copia participantes, exclusiones, presupuesto y
  mensaje. La fecha y los enlaces no se copian. El sorteo anterior sigue
  guardado en "Mis sorteos".
- En el nuevo sorteo se puede añadir o quitar gente como siempre. Quien entra
  o sale no estorba: solo cuentan las parejas de personas que siguen.
- Casilla **"No repetir lo del sorteo anterior"**, activada por defecto: si Ana
  regaló a Luis, este año no le puede tocar Luis. Solo se mira el sorteo
  inmediatamente anterior.
- Si con esa restricción no hay forma de repartir, la app lo explica y ofrece
  un botón **"Permitir repeticiones"**.

**Envío asistido (gratis)**
- Tras sortear, se ve la lista de participantes y junto a cada uno un botón
  **"Enviar"**. Al pulsarlo se despliegan los canales:
  - **Elegir app…** (en el móvil): abre el menú de compartir del teléfono
    con el mensaje ya escrito, para elegir WhatsApp, Telegram, SMS, correo…
  - **WhatsApp**, **SMS** y **Correo**: si la persona tiene móvil o correo
    apuntado, abren directamente su chat o mensaje; si no, eliges tú el
    contacto al abrir la app.
  - **Telegram**: abre Telegram para elegir el chat (Telegram no permite
    escribir a un número de teléfono desde un enlace).
  - **Copiar mensaje**.
- El mensaje lleva el enlace personal, **no el nombre del amigo invisible**:
  > 🎁 ¡Hola Ana! Ya está el sorteo del amigo invisible "Navidad familia 2026".
  > Abre este enlace para ver a quién te toca: https://…
- Estado de cada participante en la lista: **pendiente → enviado → visto**,
  y un contador "Enviados: 2 de 4". "Enviado" se marca al elegir el canal
  (el navegador no puede saber si de verdad se llegó a enviar); "visto" se
  marca solo cuando la persona abre su enlace y pulsa "Descubrir".
- El botón pasa a decir **"Reenviar"** y se puede usar las veces que haga
  falta.

**Página del participante**
- Al abrir su enlace ve una pantalla limpia:
  *"Ana, te toca regalar a… **LUIS** 🎁"*, con presupuesto, fecha y mensaje
  si se pusieron.
- Para que nadie lo vea de reojo, el nombre aparece al pulsar "Descubrir".

**Privacidad** (el detalle de seguridad está en §6)
- Todo dato personal (nombres, móviles, correos, resultados) se guarda
  **cifrado**, y el servidor no tiene la llave para descifrarlo.
- El organizador **no ve** las asignaciones de los demás en su panel, solo
  los estados de envío.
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
   → apunta su código de organizador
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
| Framework | SvelteKit 3 (Svelte 5) | Web y servidor en un mismo proyecto; ligero y rápido en móviles. |
| Alojamiento | Cloudflare Workers (con los archivos de la web incluidos) | Gratis; se publica solo al subir cambios a GitHub. Cloudflare recomienda Workers para proyectos nuevos. |
| Base de datos | Cloudflare D1 (SQLite) | Gratis e integrada con lo anterior. Las tablas se crean solas la primera vez: no hay que ejecutar migraciones a mano. |
| Cifrado | Web Crypto API del navegador (AES-256-GCM, SHA-256) | Estándar, incluido en todos los navegadores, sin librerías externas. |
| Envío | Menú de compartir del móvil (Web Share API), enlaces `wa.me` y `mailto:` | Gratis, todos los canales. |
| Tests | Vitest | Sobre todo para el algoritmo de sorteo. |

### Modelo de datos

Lo que guarda el servidor (todo lo legible son identificadores aleatorios,
fechas y estados):

- **sorteo**: id derivado del código de organizador, `hash` de la llave de
  escritura,
  **datos cifrados** (nombre del sorteo, presupuesto, fecha, mensaje,
  participantes con móvil/correo, exclusiones, asignaciones, enlace al sorteo
  anterior), creado, última_actividad.
- **tarjeta**: id aleatorio, sorteo_id, **resultado cifrado** (nombre del
  participante, a quién regala, presupuesto, fecha, mensaje), enviado_en,
  visto_en.

Además, cada sorteo lleva un número de **versión** que sube con cada cambio:
si dos dispositivos editan a la vez, el segundo recibe un aviso en lugar de
pisar los cambios del primero.

"No repetir" funciona dentro del navegador del organizador: al crear un
sorteo a partir de otro, descifra el anterior, copia participantes y
exclusiones, y añade las asignaciones anteriores como exclusiones de un solo
sentido.

## 6. Seguridad

Ningún sistema es invulnerable, ni con IA ni sin ella. El planteamiento es
que **aunque alguien entre en el servidor o se lleve la base de datos
entera, no pueda leer nada**: ni nombres, ni móviles, ni correos, ni
resultados.

### 6.1 Cifrado de extremo a extremo

- Las llaves de cifrado viajan **dentro de los enlaces**, en la parte que va
  detrás de `#`. Los navegadores nunca envían esa parte al servidor, así que
  el servidor guarda los datos sin poder abrirlos.
  - Enlace de participante: `https://…/p/<id>#<llave>` → abre solo su
    resultado.
- Cifrado AES-256-GCM con llaves aleatorias de 256 bits generadas en el
  navegador: no se pueden adivinar ni probar por fuerza bruta.
- **Código de organizador:** el sorteo completo se cifra con una llave que
  se calcula a partir del código (PBKDF2-SHA256 con 600.000 iteraciones). Del
  mismo código salen también el identificador del sorteo y la llave de
  escritura, así que el código basta para encontrarlo y abrirlo, y el servidor
  nunca lo recibe.
  - El código tiene unos 80 bits de azar (16 caracteres de un alfabeto de 31,
    generados por el navegador, no elegidos por el usuario). Aunque alguien
    robara la base de datos, probar todos los códigos posibles con ese cálculo
    lento llevaría millones de años incluso con muchísimas máquinas.
  - Por eso **no** se permite elegir una contraseña propia: las contraseñas
    humanas se adivinan rápido si se roban los datos cifrados.
  - El servidor limita los intentos de búsqueda de sorteos por código.
- Para modificar un sorteo, el navegador demuestra que tiene la llave sin
  enviarla (envía un derivado; el servidor solo guarda su hash).
- Cada participante tiene su propia llave: con un enlace de participante
  solo se puede ver ese resultado, nunca el de los demás ni sus contactos.

### 6.2 Medidas adicionales

- **Mínimo de datos:** móvil y correo son opcionales; solo sirven para abrir
  el chat directo al enviar.
- **HTTPS obligatorio** y cabeceras de seguridad estrictas (política de
  contenido que impide cargar código de terceros, sin iframes, sin
  referer). Así se cierran las vías típicas para robar llaves desde la
  página.
- **Sin dependencias en la página** más allá del propio framework, sin
  analítica ni scripts de terceros.
- **Límite de peticiones** contra abusos y spam en Cloudflare.
- **Borrado automático** a los 18 meses sin uso y botón "Borrar sorteo".
- **Validación** estricta de todo lo que llega al servidor (tamaños y
  formatos), aunque sean datos cifrados.
- **Código público y revisable:** la seguridad no depende de esconder el
  código, sino de las llaves.
- **Tests** del cifrado: comprobar que el servidor no recibe ningún dato en
  claro.

### 6.3 Lo que sigue dependiendo de las personas

- **Quien tenga un enlace, puede ver lo que abre.** Si alguien reenvía su
  enlace, quien lo reciba verá su resultado. Si se filtra el código de
  organizador, se filtra el sorteo.
- **Si el organizador pierde su código y el dispositivo donde lo creó, el
  sorteo no se puede recuperar**, ni siquiera nosotros: es el precio de que el
  servidor no tenga las llaves. Mitigación: la app lo recuerda en el
  dispositivo, anima a apuntarlo o hacerle captura, y lo muestra de nuevo en
  el panel cuando se quiera. Los enlaces ya enviados a los participantes
  siguen funcionando aunque se pierda el código.
- **El navegador del organizador hace el sorteo**, así que un organizador
  con conocimientos técnicos podría ver el resultado completo. El panel no lo
  muestra; para un amigo invisible entre conocidos es razonable.
- **Las cuentas de GitHub y Cloudflare** son la llave maestra del código
  publicado: deben tener **verificación en dos pasos** activada. Si alguien
  las robara, podría publicar una versión maliciosa de la web.

## 7. Dominio de 1&1 (IONOS) y publicación

> **Corrección (v1.6):** en versiones anteriores decía que bastaba un registro
> `CNAME` en IONOS apuntando a la dirección gratuita de Cloudflare. **No es
> así para un Worker**: Cloudflare solo sirve un dominio propio si el DNS de
> ese dominio está gestionado por Cloudflare. Las opciones reales son:
>
> - **A. Pasar el DNS del dominio a Cloudflare** (gratis). El dominio sigue
>   registrado y pagado en IONOS; solo se cambian los *servidores de nombres*
>   en el panel de IONOS. Cloudflare importa los registros existentes (web,
>   correo…) y hay que revisar que estén todos antes de cambiar. Permite
>   `amigoinvisible.morsaapps.com`, con candado HTTPS automático.
> - **B. Usar la dirección gratuita** `amigoinvisible.<cuenta>.workers.dev`,
>   sin tocar nada del dominio. Se puede pasar a A más adelante.

La publicación se hace con `npx cf deploy` (construye la web, crea la base de
datos D1 y los límites de peticiones, y sube todo). Ya está validada en seco
(`--dry-run`). Detalle paso a paso en [PUBLICAR.md](PUBLICAR.md).

## 8. Requisitos no funcionales

- **Intuitiva:** cualquier persona debe poder crear y enviar un sorteo sin
  instrucciones. Pantallas con una sola acción principal.
- **Móvil primero:** utilizable con una mano en una pantalla de 360 px.
- **Fiabilidad del sorteo:** tests que comprueban que nunca hay
  autoasignaciones ni exclusiones incumplidas, y que se detectan los casos
  imposibles.
- **Seguridad:** el servidor nunca recibe datos personales en claro (§6).
- **Coste:** cero euros.

## 9. Plan por fases

1. **Núcleo (hecho):** algoritmo de sorteo con exclusiones y "no repetir", y módulo
   de cifrado, con tests.
2. **Web (hecho):** crear sorteo, participantes, exclusiones, sortear, página
   del participante, base de datos (en local), enlaces personales para copiar
   y estado «visto».
3. **Envío y estados (hecho):** botón "Enviar" con WhatsApp, Telegram, SMS,
   correo y menú de compartir; estados pendiente / enviado / visto.
4. **Año siguiente (hecho):** "Nuevo sorteo a partir de este" con "No repetir".
5. **Publicación:** Cloudflare (cuenta, base de datos, despliegue), cabeceras
   de seguridad, límite de peticiones, verificación en dos pasos en GitHub y
   Cloudflare, y subdominio en IONOS.

## 10. Pendiente

- Confirmar el código de organizador (§6.1), sabiendo que perder el código
  y el dispositivo donde se creó significa perder el sorteo.

- Subdominio que quieres usar (p. ej. `amigo.tudominio.es`). Solo hace falta
  en la fase 5.
