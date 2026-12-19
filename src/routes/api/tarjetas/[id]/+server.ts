import type { RequestHandler } from './$types';
import { getTarjeta } from '#lib/server/api.ts';
import { getStore, limited, respond } from '#lib/server/runtime.ts';

export const GET: RequestHandler = async ({ params, request }) =>
  (await limited(request, 'read')) ?? respond(await getTarjeta(getStore(), params.id));
