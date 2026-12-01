/**
 * Connexion avec un compte ActivityPods (navigateur uniquement). La session est gardée dans le
 * localStorage par l'auth provider : toutes les îles et toutes les pages la partagent.
 */
import type { AuthProvider, Identity } from '@activitypods/refine-providers';

export const LISTE_POD_PROVIDERS = 'https://activitypods.org/data/pod-providers';

export type PodProvider = { 'apods:baseUrl': string; 'apods:area'?: string };

export type Identite = { webId: string; nom: string; avatar?: string };

const CLE_CONNECTE = 'reconnexion.connecte';
const CLE_IDENTITE = 'reconnexion.identite';
const CLE_REDIRECTION = 'reconnexion.redirection';

let instance: Promise<AuthProvider> | undefined;

export const clientId = () => new URL('/app.json', window.location.origin).href;

// Chargé à la demande : jsonld pèse lourd, inutile aux visiteurs qui ne se connectent pas
export function connexion(): Promise<AuthProvider> {
  instance ??= import('@activitypods/refine-providers/auth-provider').then(({ default: creerAuthProvider }) =>
    creerAuthProvider({
      clientId: clientId(),
      // Pas de redirection vers l'écran d'autorisation pendant la lecture du site : vérifié à la connexion.
      appStatusCheckInterval: false,
    }),
  );
  return instance;
}

/** Chemin local seulement (pas de redirection vers un autre site). */
export const cheminLocal = (valeur?: string | null) =>
  valeur && valeur.startsWith('/') && !valeur.startsWith('//') ? valeur : undefined;

export function lienConnexion(chemin: string) {
  return chemin === '/' ? '/login' : `/login?redirect=${encodeURIComponent(chemin)}`;
}

const local = () => localStorage;
const session = () => sessionStorage;

const lire = (cle: string, stockage: () => Storage) => {
  try {
    return stockage().getItem(cle);
  } catch {
    return null;
  }
};
const ecrire = (cle: string, valeur: string | null, stockage: () => Storage) => {
  try {
    if (valeur === null) stockage().removeItem(cle);
    else stockage().setItem(cle, valeur);
  } catch {}
};

export const garderRedirection = (chemin: string) => ecrire(CLE_REDIRECTION, chemin, local);

/** La page /configure a lancé la connexion ou l'autorisation : l'application n'est enregistrée que sur le porte-données. */
export const configurationEnCours = () => lire(CLE_REDIRECTION, local) === '/configure';

export function reprendreRedirection() {
  const chemin = cheminLocal(lire(CLE_REDIRECTION, local)) ?? '/';
  ecrire(CLE_REDIRECTION, null, local);
  return chemin;
}

export function connexionReussie() {
  ecrire(CLE_CONNECTE, '1', local);
  ecrire(CLE_IDENTITE, null, session);
}

/** Identité de la personne connectée, gardée pour la session du navigateur (une requête par page sinon). */
export async function identite(): Promise<Identite | undefined> {
  if (!lire(CLE_CONNECTE, local)) return undefined;
  const auth = await connexion();
  const { webId } = auth.getSession() ?? {};
  if (!webId) {
    ecrire(CLE_CONNECTE, null, local);
    return undefined;
  }
  try {
    const enCache = JSON.parse(lire(CLE_IDENTITE, session) ?? 'null') as Identite | null;
    if (enCache?.webId === webId) return enCache;
  } catch {}

  const resultat = (await auth.getIdentity?.()) as Identity | null | undefined;
  const nom =
    resultat?.name && resultat.name !== webId
      ? resultat.name
      : (resultat?.webIdData?.preferredUsername ?? new URL(webId).pathname.split('/').pop() ?? webId);
  const avatar = typeof resultat?.avatar === 'string' ? resultat.avatar : undefined;
  const id: Identite = { webId, nom, avatar };
  ecrire(CLE_IDENTITE, JSON.stringify(id), session);
  return id;
}

export async function deconnecter() {
  ecrire(CLE_CONNECTE, null, local);
  ecrire(CLE_IDENTITE, null, session);
  await (await connexion()).logout?.({});
}
