import type { APIRoute } from 'astro';
import { statut } from '../../lib/configuration';

export const prerender = false;

export const GET: APIRoute = async () => Response.json(await statut());
