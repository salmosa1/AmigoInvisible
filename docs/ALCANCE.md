# Amigo Invisible — Documento de alcance

> Versión 0.1 · 19/12/2026 · Estado: **borrador para revisar**

## 1. Objetivo

Una aplicación web, usable cómodamente desde el móvil, para organizar el sorteo
de un amigo invisible:

1. El organizador crea un sorteo con la lista de participantes.
2. Define exclusiones (parejas que no pueden tocarse).
3. La app hace el sorteo respetando las exclusiones.
4. Cada participante recibe **solo su resultado** por el canal elegido
   (correo, WhatsApp, Telegram o SMS).

Nadie, ni siquiera el organizador, debería ver el resultado completo salvo que
lo pida expresamente.

## 2. Usuarios

| Rol | Qué hace |
|---|---|
| **Organizador** | Crea el sorteo, añade participantes y exclusiones, lanza el sorteo y los envíos, reenvía si alguien no lo recibió. No necesita cuenta: gestiona el sorteo con un enlace de administración secreto. |
| **Participante** | Recibe un mensaje con un enlace personal y ve a quién le regala. No necesita registrarse ni instalar nada. |

## 3. Funcionalidades

### 3.1 Dentro del alcance (MVP)

**Sorteo**
- Crear un sorteo: nombre (p. ej. "Navidad familia 2026"), y opcionalmente
  presupuesto, fecha del intercambio y un mensaje libre.
- Al crearlo, el organizador obtiene un enlace de administración secreto
  (y opcionalmente se lo enviamos por correo para no perderlo).

**Participantes**
- Añadir, editar y eliminar participantes. Mínimo 3.
- Por cada participante: nombre (obligatorio) y **un** dato de contacto:
  correo **o** móvil, más el canal por el que quiere recibirlo.
- Validación básica del correo y del móvil (formato internacional, +34 por
  defecto).

**Exclusiones**
- Marcar parejas que no pueden darse: "A no puede regalar a B".
- Opción rápida de exclusión **mutua** (A↛B y B↛A), típica para parejas.
- Opciones generales del sorteo:
  - Evitar intercambios recíprocos (si A→B, que B no→A). Activada por defecto.
- Antes de sortear, la app comprueba si existe alguna solución posible; si las
  exclusiones lo hacen imposible, lo avisa en lugar de fallar.

**Algoritmo**
- Asignación aleatoria donde nadie se regala a sí mismo y se respetan todas
  las exclusiones.
- Aleatoriedad criptográfica (no `Math.random`).
- Si hay solución, la encuentra siempre (búsqueda con vuelta atrás sobre un
  orden aleatorio; con grupos de amigos de decenas de personas es instantáneo).

**Notificaciones**
- Cada participante recibe un mensaje con un **enlace personal y único**
  donde ve su resultado. El mensaje no contiene el nombre directamente: así el
  resultado no queda en vistas previas de notificaciones ni en registros de
  terceros, y todos los canales funcionan igual.
- Canales (ver §5 para detalles y limitaciones):
  - Correo electrónico — envío automático.
  - Telegram — envío automático mediante bot.
  - SMS — envío automático mediante proveedor de pago.
  - WhatsApp — ver §5.
- Panel del organizador con el estado de cada envío (pendiente / enviado /
  error / **visto**), sin mostrar el resultado.
- Reenviar a un participante concreto, o corregir su contacto y reenviar.

**Privacidad**
- El organizador no ve las asignaciones. Opción de "revelar resultado
  completo" con advertencia, por si hace falta resolver un problema.
- Los sorteos y sus datos personales se borran automáticamente pasado un
  tiempo (p. ej. 60 días después de la fecha del intercambio).

**Interfaz**
- Web responsive pensada primero para móvil.
- En español.
- Instalable en la pantalla de inicio (PWA básica), sin tiendas de apps.

### 3.2 Fuera del alcance (por ahora)

- Cuentas de usuario y login.
- App nativa para Android / iOS.
- Listas de deseos, chat anónimo entre amigo y destinatario.
- Repetir sorteo evitando las asignaciones del año anterior (buen candidato
  para una segunda versión).
- Varios idiomas.
- Pagos o gestión del presupuesto.

## 4. Flujo de uso

```
Organizador                                  Participante
───────────                                  ────────────
1. Crea sorteo  ──► recibe enlace admin
2. Añade participantes + contacto + canal
3. Añade exclusiones
4. Pulsa "Sortear"
   └─ la app valida que hay solución
5. Pulsa "Enviar"  ─────────────────────────► recibe mensaje con enlace
6. Ve el estado de los envíos                 abre el enlace ──► "Te toca regalar a: Lucía"
7. Reenvía a quien falte                      (queda marcado como "visto")
```

## 5. Canales de notificación: viabilidad

Este es el punto con más letra pequeña. Resumen:

| Canal | Cómo | Coste | Limitaciones |
|---|---|---|---|
| **Correo** | Servicio de envío (Resend, Brevo o SMTP propio). | Gratis en volúmenes pequeños. | Puede caer en spam si no se configura un dominio propio. |
| **Telegram** | Bot de Telegram. | Gratis. | Un bot **no puede escribir a un número de teléfono**: el participante tiene que abrir el bot una vez (enlace `t.me/<bot>?start=<código>`) para que podamos enviarle mensajes. |
| **SMS** | Proveedor tipo Twilio / Vonage. | De pago, ~0,05–0,10 € por SMS en España. | Requiere cuenta y saldo en el proveedor. |
| **WhatsApp** | Ver abajo. | — | — |

**WhatsApp** tiene dos opciones:

- **A. Envío automático (WhatsApp Business Cloud API de Meta).** Requiere
  cuenta de empresa en Meta verificada, un número dedicado, plantillas de
  mensaje aprobadas y pago por conversación. Mucho trámite para una app
  pequeña.
- **B. Envío asistido (propuesta para el MVP).** La app genera, por cada
  participante, un botón "Enviar por WhatsApp" que abre WhatsApp en el móvil
  del organizador con el mensaje ya escrito (enlace `wa.me`) para ese
  contacto. El organizador solo pulsa "enviar". Como el mensaje lleva el
  enlace personal y **no el nombre**, el organizador sigue sin saber el
  resultado. Gratis y sin trámites.

La misma opción "asistida" sirve también como alternativa para SMS (enlace
`sms:`) si no se quiere pagar un proveedor.

**Propuesta MVP:** correo y Telegram automáticos, WhatsApp y SMS asistidos.
SMS automático como opción configurable si se da de alta un proveedor.

## 6. Propuesta técnica

| Pieza | Elección | Motivo |
|---|---|---|
| Lenguaje | TypeScript | Un solo lenguaje en cliente y servidor. |
| Framework | SvelteKit (o Next.js) | Web y API en un mismo proyecto, ligero, bueno para móvil. |
| Base de datos | SQLite (Turso/libSQL en producción) | Suficiente para el volumen; sin servidor que mantener. |
| Estilos | CSS sencillo / Tailwind | Responsive sin complicaciones. |
| Correo | Resend (API) | Capa gratuita generosa y API sencilla. |
| Telegram | Bot API directa | Gratis, sin librerías pesadas. |
| SMS | Twilio (opcional) | El más documentado. |
| Despliegue | Vercel, Netlify o Fly.io (capa gratuita) | Coste cero para uso familiar. |
| Tests | Vitest | Sobre todo para el algoritmo de sorteo. |

Los secretos (claves de correo, token del bot, credenciales SMS) se guardan en
variables de entorno, nunca en el repositorio.

### Modelo de datos (borrador)

- **Sorteo**: id, nombre, presupuesto, fecha, mensaje, token_admin,
  evitar_reciprocos, estado (borrador / sorteado / enviado), creado, caduca.
- **Participante**: id, sorteo_id, nombre, correo, móvil, canal,
  token_personal, telegram_chat_id, visto_en.
- **Exclusión**: sorteo_id, de_participante, a_participante.
- **Asignación**: sorteo_id, regala, recibe.
- **Envío**: participante_id, canal, estado, error, fecha.

## 7. Requisitos no funcionales

- **Móvil primero**: utilizable con una mano en una pantalla de 360 px.
- **Privacidad**: datos mínimos, tokens largos y aleatorios en los enlaces,
  borrado automático, nada de analítica de terceros.
- **Fiabilidad del sorteo**: el algoritmo tiene tests que comprueban que
  nunca hay autoasignaciones ni exclusiones violadas, y que detecta los casos
  imposibles.
- **Coste**: cero euros para uso normal (salvo SMS automático).

## 8. Plan por fases

1. **Fase 1 – Núcleo**: algoritmo de sorteo con exclusiones + tests.
2. **Fase 2 – Web**: crear sorteo, participantes, exclusiones, sortear, ver
   resultado por enlace personal. (Ya usable compartiendo enlaces a mano.)
3. **Fase 3 – Notificaciones**: correo, WhatsApp/SMS asistidos, Telegram.
4. **Fase 4 – Despliegue** y pulido (PWA, borrado automático, SMS automático).

## 9. Preguntas abiertas

1. ¿Te vale el **WhatsApp asistido** (el organizador pulsa enviar en su móvil
   sin ver el resultado), o necesitas envío 100 % automático aunque suponga
   trámites y coste con Meta?
2. ¿Quieres **SMS automático** de pago, o te basta con el asistido?
3. ¿El organizador también **participa** en el sorteo? (El diseño actual lo
   permite sin que vea nada).
4. ¿Prefieres que el mensaje lleve **el nombre directamente** en lugar de un
   enlace? Es más cómodo, pero el resultado queda escrito en el chat/correo y
   en el panel no sabríamos quién lo ha visto.
5. ¿Tienes un **dominio** propio para la web y para enviar correos, o usamos
   el subdominio gratuito del proveedor de despliegue?
6. ¿Te interesa la opción de **evitar repetir** asignaciones del año
   anterior ya en el MVP?
