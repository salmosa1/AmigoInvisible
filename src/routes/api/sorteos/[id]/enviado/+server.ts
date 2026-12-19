import type { RequestHandler } from './$types';
import { markSent } from '#lib/server/api.ts';
import { getStore, readJson, respond } from '#lib/server/runtime.ts';

export const POST: RequestHandler = async ({ params, request }) =>
  respond(
    await markSent(
      getStore(),
      params.id,
      request.headers.get('x-write-secret'),
      await readJson(request),
      Date.now(),
    ),
  );
