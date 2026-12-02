import type { APIRoute } from 'astro';
import { clientId } from '../../lib/application';
import { configurer, reponseErreur } from '../../lib/configuration';

export const prerender = false;

export const POST: APIRoute = async ({ request, url }) => {
  try {
    return Response.json(await configurer(await request.json(), clientId(request, url)));
  } catch (e) {
    return reponseErreur(e);
  }
};
