/**
 * L'agent du site : il agit en son nom auprès du porte-données, avec une clé publiée dans le
 * client ID (/app.json). Côté serveur uniquement.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash, createPublicKey, createSign, generateKeyPairSync } from 'node:crypto';
import path from 'node:path';

export const DOSSIER_DONNEES = path.resolve(process.env.DATA_DIR || 'data');

let cles: Promise<{ privee: string; publique: string }> | undefined;

function chargerCles() {
  cles ??= (async () => {
    await mkdir(DOSSIER_DONNEES, { recursive: true });
    const fichier = path.join(DOSSIER_DONNEES, 'agent-key.pem');
    if (!existsSync(fichier)) {
      const { privateKey } = generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      await writeFile(fichier, privateKey, { mode: 0o600 });
    }
    const privee = await readFile(fichier, 'utf8');
    return { privee, publique: createPublicKey(privee).export({ type: 'spki', format: 'pem' }) as string };
  })();
  return cles;
}

export const clePublique = async () => (await chargerCles()).publique;

export type OptionsRequete = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  /** WebID de la personne au nom de qui l'agent agit (elle doit avoir enregistré l'application). */
  auNomDe?: string;
};

/** Requête signée (HTTP signature draft-cavage, comme la vérifie SemApps). */
export async function requeteSignee(url: string, clientId: string, { method = 'GET', headers = {}, body, auNomDe }: OptionsRequete = {}) {
  const { privee } = await chargerCles();
  const { host, pathname, search } = new URL(url);
  const signes: Record<string, string> = { host, date: new Date().toUTCString() };
  if (body) signes.digest = `SHA-256=${createHash('sha256').update(body).digest('base64')}`;
  // Doit être signé, sinon le Pod provider refuse
  if (auNomDe) signes['on-behalf-of'] = auNomDe;

  const chaine = [
    `(request-target): ${method.toLowerCase()} ${pathname}${search}`,
    ...Object.entries(signes).map(([nom, valeur]) => `${nom}: ${valeur}`),
  ].join('\n');
  const signature = createSign('sha256').update(chaine).sign(privee, 'base64');

  const { host: _, ...autres } = signes;
  return fetch(url, {
    method,
    body,
    headers: {
      ...headers,
      ...autres,
      signature: `keyId="${clientId}#main-key",algorithm="rsa-sha256",headers="(request-target) ${Object.keys(signes).join(' ')}",signature="${signature}"`,
    },
  });
}
