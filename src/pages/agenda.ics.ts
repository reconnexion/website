import type { APIRoute } from 'astro';
import { calendrierIcs } from '../lib/ics';
import { reglagesSite } from '../lib/contenu';
import { fichesFlux } from '../lib/flux-agenda';

// Flux iCalendar de l'agenda (abonnement depuis Google Agenda, Apple Calendrier…).
export const prerender = false;

export const GET: APIRoute = async ({ site }) =>
  new Response(calendrierIcs(await fichesFlux(), { nom: `Agenda ${reglagesSite().nom}`, site: site!.href }), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
