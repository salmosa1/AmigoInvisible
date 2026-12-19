import { bindings, defineConfig } from 'cf/config';

export default defineConfig(() => ({
  worker: {
    name: 'amigoinvisible',
    compatibilityDate: '2026-11-01',
    env: {
      DB: bindings.d1({ name: 'amigoinvisible' }),
      // Límites por ubicación y por IP: protegen la cuota gratuita de la base de datos.
      LIMIT_CREATE: bindings.rateLimit({ namespace: '1001', simple: { limit: 10, period: 60 } }),
      LIMIT_WRITE: bindings.rateLimit({ namespace: '1002', simple: { limit: 60, period: 60 } }),
      LIMIT_READ: bindings.rateLimit({ namespace: '1003', simple: { limit: 150, period: 60 } }),
    },
  },
}));
