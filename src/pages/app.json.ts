import type { APIRoute } from 'astro';
import { CLIENT_DOCUMENT } from '@activitypods/app-manifest';
import { documentApplication } from '../lib/application';

export const prerender = false;

export const GET: APIRoute = ({ request, url }) => documentApplication(CLIENT_DOCUMENT, request, url);
