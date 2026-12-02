/**
 * Porte-données du site : choisi une fois par un owner (/configure), gardé dans data/config.json.
 * Aucune donnée métier côté serveur, seulement cette configuration.
 */
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DOSSIER_DONNEES, requeteSignee } from './agent';

/** Nom, description et icône du site, qui remplacent ceux du manifeste dans /app.json. */
export type InfosApplication = { name?: string; description?: string; thumbnail?: string };

export type Configuration = InfosApplication & {
  podProviderUrl: string;
  storageWebId: string;
  storageUri: string;
  /** Client ID enregistré sur le porte-données : l'agent signe avec lui. */
  clientId: string;
  configuredAt: string;
};

// Porte-données choisi, en attendant que l'application y soit enregistrée
type EnAttente = InfosApplication & { storageWebId: string; storageUri: string };

const FICHIER_CONFIGURATION = path.join(DOSSIER_DONNEES, 'config.json');
const FICHIER_EN_ATTENTE = path.join(DOSSIER_DONNEES, 'pending-storage.json');

const TYPES_GROUPE = ['foaf:Group', 'foaf:Organization', 'Group', 'Organization'];
const REGISTERED_AGENT = 'http://www.w3.org/ns/solid/interop#registeredAgent';

export class ErreurApi extends Error {
  constructor(
    message: string,
    public status: number,
    public type: string,
  ) {
    super(message);
  }
}

export function reponseErreur(e: unknown) {
  const connue = e instanceof ErreurApi;
  if (!connue) console.error(e);
  return Response.json(
    { message: connue ? e.message : 'Internal error', type: connue ? e.type : 'INTERNAL_ERROR' },
    { status: connue ? e.status : 500 },
  );
}

async function lireJson<T>(fichier: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(fichier, 'utf8'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`Lecture impossible : ${fichier}`, e);
  }
}

const ecrireJson = (fichier: string, contenu: object) => writeFile(fichier, JSON.stringify(contenu, null, 2));

export const lireConfiguration = () => lireJson<Configuration>(FICHIER_CONFIGURATION);

export async function statut() {
  const config = await lireConfiguration();
  return {
    configured: !!config,
    storageWebId: config?.storageWebId,
    name: config?.name,
    description: config?.description,
    thumbnail: config?.thumbnail,
  };
}

export async function infosApplication(): Promise<InfosApplication> {
  const { name, description, thumbnail } = (await lireConfiguration()) ?? (await lireJson<EnAttente>(FICHIER_EN_ATTENTE)) ?? {};
  return { name, description, thumbnail };
}

/** Porte-données visés par les besoins d'accès du manifeste, par clé. */
export async function porteDonnees(): Promise<Record<string, string>> {
  const storageUri = (await lireConfiguration())?.storageUri ?? (await lireJson<EnAttente>(FICHIER_EN_ATTENTE))?.storageUri;
  return storageUri ? { organization: storageUri } : {};
}

const nomActeur = (acteur: any): string | undefined =>
  [acteur['foaf:name'], acteur.name, acteur['as:name'], acteur.preferredUsername].flat().find((n) => typeof n === 'string');

const iconeActeur = (acteur: any): string | undefined =>
  [acteur.icon, acteur['as:icon'], acteur.image, acteur['as:image']]
    .flat()
    .map((image) => (typeof image === 'string' ? image : (image?.url ?? image?.['as:url'])))
    .find((url) => typeof url === 'string' && URL.canParse(url));

const texte = (valeur: unknown) => (typeof valeur === 'string' && valeur.trim()) || undefined;

// Pas signée : le Pod provider lirait le client ID pour vérifier la signature, qui dépend de ce groupe
async function lireGroupe(storageWebId: unknown) {
  if (typeof storageWebId !== 'string' || !URL.canParse(storageWebId)) throw new ErreurApi('Invalid storage', 400, 'BAD_REQUEST');
  const reponse = await fetch(storageWebId, { headers: { Accept: 'application/ld+json' } });
  const groupe = reponse.ok ? await reponse.json() : undefined;
  if (![groupe?.type ?? groupe?.['@type']].flat().some((type) => TYPES_GROUPE.includes(type)))
    throw new ErreurApi('The storage must be a group', 400, 'BAD_REQUEST');
  if (!groupe['pim:storage']) throw new ErreurApi('The group has no storage', 400, 'BAD_REQUEST');
  return groupe;
}

/** L'agent d'autorisation du groupe renvoie un lien vers l'enregistrement de l'application, s'il existe. */
async function enregistrement(groupe: any, clientId: string): Promise<string | undefined> {
  const agent = groupe['interop:hasAuthorizationAgent'];
  if (!agent) return;
  const reponse = await requeteSignee(agent, clientId, { headers: { Accept: 'application/ld+json' } });
  for (const lien of (reponse.headers.get('link') ?? '').split(/,\s*(?=<)/)) {
    const [, cible, params] = lien.match(/^<([^>]+)>(.*)$/) ?? [];
    if (cible === clientId && params?.includes(`rel="${REGISTERED_AGENT}"`)) return params.match(/anchor="([^"]+)"/)?.[1];
  }
}

/** Porte-données choisi : nom par défaut = celui du groupe, description absente = celle du manifeste. */
export async function preparer(params: Record<string, unknown>): Promise<InfosApplication> {
  if (await lireConfiguration()) throw new ErreurApi('The application is already configured', 403, 'FORBIDDEN');
  const groupe = await lireGroupe(params.storageWebId);

  const precedent = await lireJson<EnAttente>(FICHIER_EN_ATTENTE);
  const memeGroupe = precedent?.storageWebId === params.storageWebId ? precedent : undefined;
  const enAttente: EnAttente = {
    storageWebId: params.storageWebId as string,
    storageUri: groupe['pim:storage'],
    name: texte(params.name) ?? memeGroupe?.name ?? nomActeur(groupe),
    // null : retour à la description du manifeste
    description: 'description' in params ? texte(params.description) : memeGroupe?.description,
    thumbnail: iconeActeur(groupe),
  };
  await ecrireJson(FICHIER_EN_ATTENTE, enAttente);
  const { name, description, thumbnail } = enAttente;
  return { name, description, thumbnail };
}

/** Le serveur ne croit pas le navigateur : il vérifie que le groupe a bien enregistré l'application. */
export async function configurer(params: Record<string, unknown>, clientId: string) {
  if (await lireConfiguration()) throw new ErreurApi('The application is already configured', 403, 'FORBIDDEN');
  const groupe = await lireGroupe(params.storageWebId);
  if (!(await enregistrement(groupe, clientId)))
    throw new ErreurApi('The application is not registered on this storage', 403, 'FORBIDDEN');

  const storageWebId = params.storageWebId as string;
  const enAttente = await lireJson<EnAttente>(FICHIER_EN_ATTENTE);
  const memeGroupe = enAttente?.storageWebId === storageWebId ? enAttente : undefined;
  const config: Configuration = {
    podProviderUrl: new URL(storageWebId).origin,
    storageWebId,
    storageUri: groupe['pim:storage'],
    clientId,
    name: memeGroupe?.name,
    description: memeGroupe?.description,
    thumbnail: memeGroupe?.thumbnail,
    configuredAt: new Date().toISOString(),
  };
  await ecrireJson(FICHIER_CONFIGURATION, config);
  await rm(FICHIER_EN_ATTENTE, { force: true });
  return statut();
}
