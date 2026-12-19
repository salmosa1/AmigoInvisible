import type { RequestHandler } from './$types';
import { markSeen } from '#lib/server/api.ts';
import { getStore, limited, respond } from '#lib/server/runtime.ts';

export const POST: RequestHandler = async ({ params, request }) =>
  (await limited(request, 'write')) ?? respond(await markSeen(getStore(), params.id, Date.now()));
