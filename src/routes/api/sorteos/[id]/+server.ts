import type { RequestHandler } from './$types';
import { deleteSorteo, getSorteo, updateSorteo } from '#lib/server/api.ts';
import { getStore, readJson, respond } from '#lib/server/runtime.ts';

const secret = (r: Request) => r.headers.get('x-write-secret');

export const GET: RequestHandler = async ({ params }) => respond(await getSorteo(getStore(), params.id));

export const PUT: RequestHandler = async ({ params, request }) =>
  respond(await updateSorteo(getStore(), params.id, secret(request), await readJson(request), Date.now()));

export const DELETE: RequestHandler = async ({ params, request }) =>
  respond(await deleteSorteo(getStore(), params.id, secret(request)));
