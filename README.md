# Amigo Invisible

Aplicación web (pensada para móvil) para sortear el amigo invisible, con
exclusiones, cifrado de extremo a extremo y envío asistido de los resultados por
WhatsApp, Telegram, SMS o correo.

- Alcance del proyecto: [docs/ALCANCE.md](docs/ALCANCE.md)

## Estado

| Fase | Estado |
|---|---|
| 1. Núcleo: sorteo y cifrado | ✅ hecho |
| 2. Web | pendiente |
| 3. Envío y estados | pendiente |
| 4. Año siguiente | pendiente |
| 5. Publicación | pendiente |

## Desarrollo

```bash
npm install
npm test          # pruebas del sorteo y del cifrado
npm run typecheck
```

Código del núcleo, en `src/lib/core/`:

- `draw.ts`: sorteo con exclusiones y "no repetir" (siempre encuentra solución si existe).
- `crypto.ts`: cifrado AES-256-GCM, código de organizador y derivación de llaves.
- `random.ts`: aleatoriedad criptográfica sin sesgo.
