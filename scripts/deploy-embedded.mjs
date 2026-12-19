#!/usr/bin/env node
/**
 * Despliegue alternativo con `wrangler` que incrusta los archivos estáticos dentro del Worker.
 *
 * Sirve cuando el paso normal de subir archivos estáticos no está disponible (por ejemplo, desde
 * un entorno cuyo proxy sustituye la cabecera Authorization de esa subida). La configuración
 * (base de datos, límites) se lee de lo que genera `cloudflare.config.ts`, para no duplicarla.
 *
 * Uso:  D1_DATABASE_ID=<uuid> CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/deploy-embedded.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const out = join(root, '.cloudflare/output/v1/workers/default');
const dir = join(root, '.cloudflare/embedded');
const dbId = process.env.D1_DATABASE_ID;
if (!dbId) throw new Error('Falta D1_DATABASE_ID (el uuid de la base de datos D1).');

if (!process.env.SKIP_BUILD) execFileSync('npx', ['vite', 'build'], { cwd: root, stdio: 'inherit' });

// 1. Archivos estáticos → módulo JS con los datos en base64
const TYPES = {
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
  '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};
const files = {};
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (name !== '_headers') {
      const key = '/' + relative(join(out, 'assets'), p).split('\\').join('/');
      files[key] = { t: TYPES[extname(p)] ?? 'application/octet-stream', b: readFileSync(p).toString('base64') };
    }
  }
};
walk(join(out, 'assets'));
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, 'assets.js'), `export const files = ${JSON.stringify(files)};\n`);

// 2. Entrada del Worker: sirve los estáticos y el resto lo resuelve SvelteKit
writeFileSync(
  join(dir, 'entry.js'),
  `import { server } from '../output/v1/workers/default/bundle/server.js';
import { env } from 'cloudflare:workers';
import { files } from './assets.js';

const decoded = new Map();
const bytes = (k) => {
  let v = decoded.get(k);
  if (!v) decoded.set(k, (v = Uint8Array.from(atob(files[k].b), (c) => c.charCodeAt(0))));
  return v;
};

const initialized = server.init({
  env,
  read: async (file) => {
    const k = '/' + file;
    if (!files[k]) throw new Error('read(...) failed: ' + file);
    return new Response(bytes(k)).body;
  },
});

export default {
  async fetch(req) {
    await initialized;
    let path = new URL(req.url).pathname;
    try { path = decodeURIComponent(path); } catch {}
    if ((req.method === 'GET' || req.method === 'HEAD') && Object.hasOwn(files, path)) {
      const immutable = path.startsWith('/_app/immutable/');
      return new Response(req.method === 'HEAD' ? null : bytes(path), {
        headers: {
          'content-type': files[path].t,
          'cache-control': immutable ? 'public, immutable, max-age=31536000' : 'no-cache',
          'x-content-type-options': 'nosniff',
        },
      });
    }
    return server.respond(req, { getClientAddress: () => req.headers.get('cf-connecting-ip') });
  },
};
`,
);

// 3. Configuración de wrangler generada a partir de cloudflare.config.ts
const cfg = JSON.parse(readFileSync(join(out, 'worker.config.json'), 'utf8'));
const wrangler = {
  name: cfg.name,
  main: 'entry.js',
  compatibility_date: cfg.compatibilityDate,
  compatibility_flags: cfg.compatibilityFlags ?? [],
  workers_dev: true,
  preview_urls: false,
  d1_databases: [],
  ratelimits: [],
};
for (const [binding, b] of Object.entries(cfg.env)) {
  if (b.type === 'd1') wrangler.d1_databases.push({ binding, database_name: b.name, database_id: dbId });
  else if (b.type === 'rate-limit') {
    wrangler.ratelimits.push({ name: binding, namespace_id: b.namespace, simple: b.simple });
  } else if (b.type !== 'assets') throw new Error(`Binding no soportado por este script: ${binding} (${b.type})`);
}
writeFileSync(join(dir, 'wrangler.jsonc'), JSON.stringify(wrangler, null, 2));

execFileSync('npx', ['wrangler', 'deploy', '--config', join(dir, 'wrangler.jsonc')], { cwd: root, stdio: 'inherit' });
