import type { APIRoute } from 'astro';
import { documentApplication } from '../../lib/application';

export const prerender = false;

export const GET: APIRoute = ({ params, request, url }) => documentApplication(`access-needs/${params.document}`, request, url);
