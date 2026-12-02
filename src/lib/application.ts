/**
 * Le site est une application ActivityPods : son client ID est <origine>/app.json, généré depuis
 * app-manifest.json. L'origine vient de la requête, comme celle du navigateur qui se connecte
 * (domaine de production, domaine de prévisualisation ou localhost).
 */
import { CLIENT_DOCUMENT, generateDocuments, serialize, type AppManifest } from '@activitypods/app-manifest';
import manifeste from '../../app-manifest.json';
import { clePublique } from './agent';
import { infosApplication, porteDonnees } from './configuration';
import { originePublique } from './origine';

const CONTEXTE_SECURITE = {
  sec: 'https://w3id.org/security#',
  publicKey: { '@id': 'sec:publicKey', '@type': '@id' },
  owner: { '@id': 'sec:owner', '@type': '@id' },
  publicKeyPem: 'sec:publicKeyPem',
};

export const clientId = (request: Request, url: URL) => `${originePublique(request, url)}/${CLIENT_DOCUMENT}`;

export async function documentApplication(chemin: string, request: Request, url: URL): Promise<Response> {
  const { name, description, thumbnail } = await infosApplication();
  const documents: Record<string, any> = generateDocuments(
    { ...(manifeste as AppManifest), ...(name && { name }), ...(description && { description }), ...(thumbnail && { thumbnail }) },
    `${originePublique(request, url)}/`,
    { storages: await porteDonnees() },
  );
  let document = documents[chemin];
  if (!document) return new Response(null, { status: 404 });

  if (chemin === CLIENT_DOCUMENT) {
    const id = clientId(request, url);
    document = {
      ...document,
      '@context': [...document['@context'], CONTEXTE_SECURITE],
      publicKey: { id: `${id}#main-key`, owner: id, publicKeyPem: await clePublique() },
    };
  }

  return new Response(serialize(document), {
    headers: {
      'Content-Type': 'application/json',
      // Lus aussi par le frontend du Pod provider (écran d'autorisation).
      'Access-Control-Allow-Origin': '*',
    },
  });
}
