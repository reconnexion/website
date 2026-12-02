import type { APIRoute } from 'astro';
import { preparer, reponseErreur } from '../../../lib/configuration';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  try {
    return Response.json(await preparer(await request.json()));
  } catch (e) {
    return reponseErreur(e);
  }
};
