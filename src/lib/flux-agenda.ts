/**
 * Événements des flux iCalendar (/agenda.ics) : un agenda abonné ne lance pas de JavaScript, le serveur
 * lit donc lui-même le porte-données (en anonyme, cache d'une minute). Collection du CMS sinon.
 */
import { evenementsPorteDonnees } from './agenda';
import { tousLesEvenements } from './contenu';
import { lireConfiguration } from './configuration';
import type { FicheEvenement } from './evenements';

const DUREE_CACHE = 60_000;

let cache: { expire: number; fiches: FicheEvenement[] } | undefined;

export async function fichesFlux(): Promise<FicheEvenement[]> {
  const config = await lireConfiguration();
  if (!config) return tousLesEvenements();
  if (cache && cache.expire > Date.now()) return cache.fiches;
  try {
    cache = { expire: Date.now() + DUREE_CACHE, fiches: await evenementsPorteDonnees(config.storageWebId) };
  } catch (e) {
    // Porte-données injoignable : dernière version connue
    console.error(e);
    if (!cache) return [];
    cache.expire = Date.now() + DUREE_CACHE;
  }
  return cache.fiches;
}
