import type { RequestHandler } from './$types';
import { createSorteo } from '#lib/server/api.ts';
import { getStore, limited, purgeSometimes, readJson, respond } from '#lib/server/runtime.ts';

export const POST: RequestHandler = async ({ request }) => {
  const blocked = await limited(request, 'create');
  if (blocked) return blocked;
  const store = getStore();
  const res = respond(await createSorteo(store, await readJson(request), Date.now()));
  await purgeSometimes(store);
  return res;
};
