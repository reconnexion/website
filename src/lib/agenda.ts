/**
 * Événements publics du porte-données (as:Event), au format des fiches de l'agenda.
 * Lus directement chez l'hébergeur, depuis le navigateur (et par le serveur pour les flux iCalendar).
 */
import type { FicheEvenement } from './evenements';
import { ressourcesPubliques } from './porte-donnees';

const texte = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : Array.isArray(v) ? texte(v[0]) : (v as any)?.['@value'];

const lien = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : Array.isArray(v) ? lien(v[0]) : ((v as any)?.url ?? (v as any)?.id);

function versFiche(e: any): FicheEvenement | undefined {
  const titre = texte(e.name);
  const debut = texte(e.startTime);
  if (!titre || !debut) return;
  const lieu = e.location;
  return {
    titre,
    slug: String(e.id ?? '').split('/').pop() || undefined,
    description: texte(e.content),
    image: lien(e.image),
    debut,
    fin: texte(e.endTime),
    // as:Event ne dit ni le format ni si l'événement est ouvert à tous : pas de visio par défaut, « sur invitation »
    format: 'presentiel',
    adresse: typeof lieu === 'string' ? lieu : texte(lieu?.name),
  };
}

export async function evenementsPorteDonnees(storageWebId: string): Promise<FicheEvenement[]> {
  return (await ressourcesPubliques(storageWebId, 'as:Event')).map(versFiche).filter((f) => !!f);
}
