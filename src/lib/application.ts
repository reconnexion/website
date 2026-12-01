/**
 * Le site est une application ActivityPods : son client ID est <origine>/app.json, généré depuis
 * app-manifest.json. L'origine vient de la requête, comme celle du navigateur qui se connecte
 * (domaine de production, domaine de prévisualisation ou localhost).
 */
import { generateDocuments, serialize, type AppManifest } from '@activitypods/app-manifest';
import manifeste from '../../app-manifest.json';
import { originePublique } from './origine';

export function documentApplication(chemin: string, request: Request, url: URL): Response {
  const documents = generateDocuments(manifeste as AppManifest, `${originePublique(request, url)}/`);
  const document = documents[chemin];
  if (!document) return new Response(null, { status: 404 });
  return new Response(serialize(document), {
    headers: {
      'Content-Type': 'application/json',
      // Lus aussi par le frontend du Pod provider (écran d'autorisation).
      'Access-Control-Allow-Origin': '*',
    },
  });
}
