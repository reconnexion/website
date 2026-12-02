import type { APIRoute } from 'astro';
import { calendrierIcs } from '../lib/ics';
import { reglagesSite } from '../lib/contenu';
import { fichesFlux } from '../lib/flux-agenda';

// Flux iCalendar limité aux événements ouverts à tous (le flux complet est /agenda.ics).
export const prerender = false;

export const GET: APIRoute = async ({ site }) =>
  new Response(
    calendrierIcs(
      (await fichesFlux()).filter((f) => f.ouvert_a_tous),
      { nom: `Agenda ${reglagesSite().nom} (ouvert à tous)`, site: site!.href },
    ),
    { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } },
  );
