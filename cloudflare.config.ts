import { bindings, defineConfig } from 'cf/config';

export default defineConfig(() => ({
  worker: {
    name: 'amigoinvisible',
    compatibilityDate: '2026-11-01',
    env: {
      DB: bindings.d1({ name: 'amigoinvisible' }),
    },
  },
}));
