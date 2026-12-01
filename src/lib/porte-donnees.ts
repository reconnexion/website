/**
 * Lecture anonyme du porte-données du site : seulement ce qu'il rend public. Le conteneur d'un type
 * est trouvé dans l'index de types public du groupe (solid:publicTypeIndex).
 */
const AS = 'https://www.w3.org/ns/activitystreams#';

async function lireJson(url: string) {
  const reponse = await fetch(url, { headers: { Accept: 'application/ld+json' } });
  if (!reponse.ok) throw new Error(`Lecture de ${url} impossible (${reponse.status})`);
  return reponse.json();
}

const liste = (v: unknown): any[] => [v ?? []].flat();

// Forme compacte (as:Event) ou URI complète, selon le contexte de l'index
const memeClasse = (valeur: unknown, classe: string) =>
  liste(valeur).some((c) => c === classe || (classe.startsWith('as:') && c === AS + classe.slice(3)));

const conteneurs = new Map<string, string[]>();

async function conteneursPublics(storageWebId: string, classe: string): Promise<string[]> {
  const cle = `${storageWebId} ${classe}`;
  if (!conteneurs.has(cle)) {
    const index = (await lireJson(storageWebId))['solid:publicTypeIndex'];
    const enregistrements = index ? liste((await lireJson(index))['solid:hasTypeRegistration']) : [];
    const resolus = await Promise.all(enregistrements.map((e) => (typeof e === 'string' ? lireJson(e) : e)));
    conteneurs.set(
      cle,
      resolus.filter((e) => memeClasse(e['solid:forClass'], classe)).flatMap((e) => liste(e['solid:instanceContainer'])),
    );
  }
  return conteneurs.get(cle)!;
}

/** Ressources publiques du porte-données de cette classe (ex. « as:Event »). */
export async function ressourcesPubliques(storageWebId: string, classe: string): Promise<any[]> {
  const resultat = [];
  for (const conteneur of await conteneursPublics(storageWebId, classe)) {
    const contenus = liste((await lireJson(conteneur))['ldp:contains']);
    resultat.push(...(await Promise.all(contenus.map((r) => (typeof r === 'string' ? lireJson(r) : r)))));
  }
  return resultat;
}
