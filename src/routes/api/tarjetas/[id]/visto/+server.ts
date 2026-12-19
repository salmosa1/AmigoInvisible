import type { RequestHandler } from './$types';
import { markSeen } from '#lib/server/api.ts';
import { getStore, respond } from '#lib/server/runtime.ts';

export const POST: RequestHandler = async ({ params }) =>
  respond(await markSeen(getStore(), params.id, Date.now()));
