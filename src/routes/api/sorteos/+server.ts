import type { RequestHandler } from './$types';
import { createSorteo } from '#lib/server/api.ts';
import { getStore, readJson, respond } from '#lib/server/runtime.ts';

export const POST: RequestHandler = async ({ request }) =>
  respond(await createSorteo(getStore(), await readJson(request), Date.now()));
