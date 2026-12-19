import type { RequestHandler } from './$types';
import { getTarjeta } from '#lib/server/api.ts';
import { getStore, respond } from '#lib/server/runtime.ts';

export const GET: RequestHandler = async ({ params }) => respond(await getTarjeta(getStore(), params.id));
