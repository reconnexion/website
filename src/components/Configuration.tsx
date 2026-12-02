import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { AuthProvider, AuthSession } from '@activitypods/refine-providers';
import { clientId, connexion, deconnecter, garderRedirection } from '../lib/connexion';
import manifeste from '../../app-manifest.json';

const HEBERGEUR_PAR_DEFAUT = import.meta.env.DEV ? 'http://localhost:3000' : 'https://mypod.store';
const DESCRIPTION_PAR_DEFAUT = manifeste.description.fr;

// Porte-données choisi chez l'hébergeur, jusqu'à ce que l'application y soit enregistrée
const CLE_PORTE_DONNEES = 'reconnexion.configuration.porteDonnees';

type InfosApplication = { name?: string; description?: string; thumbnail?: string };

const lire = () => {
  try {
    return localStorage.getItem(CLE_PORTE_DONNEES) ?? undefined;
  } catch {
    return undefined;
  }
};
const ecrire = (valeur?: string) => {
  try {
    if (valeur) localStorage.setItem(CLE_PORTE_DONNEES, valeur);
    else localStorage.removeItem(CLE_PORTE_DONNEES);
  } catch {}
};

async function appelApi<T>(chemin: string, corps?: object): Promise<T> {
  const reponse = await fetch(chemin, corps && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
  const json = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw new Error(json.message ?? `Erreur ${reponse.status}`);
  return json;
}

async function pageAutorisation(session: AuthSession) {
  const { resolveAuthAgent } = await import('@activitypods/refine-providers/utils');
  const { authAgent } = await resolveAuthAgent(session.webId, session.token);
  return authAgent['interop:hasAuthorizationRedirectEndpoint'] as string;
}

// La page de choix est sur le même frontend que l'écran d'autorisation ; sans groupe géré, elle mène à la création
async function choisirPorteDonnees(session: AuthSession) {
  const url = new URL('/groups/select', await pageAutorisation(session));
  url.searchParams.set('redirect', `${window.location.origin}/configure`);
  url.searchParams.set('id', 'reconnexion');
  url.searchParams.set('name', 'Reconnexion');
  url.searchParams.set('type', 'foaf:Organization');
  window.location.href = url.toString();
}

async function autoriser(session: AuthSession, storageWebId: string) {
  const url = new URL(await pageAutorisation(session));
  url.searchParams.set('client_id', clientId());
  url.searchParams.set('podOwner', storageWebId);
  garderRedirection('/configure');
  window.location.href = url.toString();
}

const Etape = ({ titre, children }: { titre: string; children: ReactNode }) => (
  <div className="flex flex-col items-start gap-e3">
    <h2 className="text-l">{titre}</h2>
    {children}
  </div>
);

/** Choix du porte-données du site, une seule fois : la personne qui va au bout en est owner. */
export function PageConfiguration() {
  const [auth, setAuth] = useState<AuthProvider>();
  const [hebergeur, setHebergeur] = useState(HEBERGEUR_PAR_DEFAUT);
  const [enCours, setEnCours] = useState(true);
  const [erreur, setErreur] = useState<string>();
  const [porteDonnees, setPorteDonnees] = useState(lire);
  const [infos, setInfos] = useState<InfosApplication>();
  const traite = useRef(false);
  const session = auth?.getSession();

  const lancer = async (action: () => Promise<unknown>) => {
    setEnCours(true);
    setErreur(undefined);
    try {
      await action();
    } catch (e) {
      setErreur((e as Error).message);
      setEnCours(false);
    }
  };

  useEffect(() => {
    if (traite.current) return;
    traite.current = true;
    lancer(async () => {
      if ((await appelApi<{ configured: boolean }>('/api/status')).configured) {
        window.location.replace('/');
        return;
      }
      const auth = await connexion();
      setAuth(auth);
      const params = new URLSearchParams(window.location.search);
      const groupe = params.get('group');

      if (groupe) {
        // Retour de la page de choix ou de création du groupe
        ecrire(groupe);
        setPorteDonnees(groupe);
        window.history.replaceState(null, '', '/configure');
      } else if (params.has('registered') && porteDonnees && auth.getSession()) {
        // Retour de l'écran d'autorisation
        await appelApi('/api/configure', { storageWebId: porteDonnees });
        ecrire();
        // L'enregistrement sur le pod personnel précède le porte-données : il doit être mis à jour
        garderRedirection('/');
        if (await auth.registerApp()) window.location.replace('/');
        return;
      }
      setEnCours(false);
    });
  }, []);

  useEffect(() => {
    if (!session || !porteDonnees || infos) return;
    appelApi<InfosApplication>('/api/configure/storage', { storageWebId: porteDonnees })
      .then(setInfos)
      .catch((e) => setErreur(e.message));
  }, [session, porteDonnees, infos]);

  const seConnecter = (isSignup: boolean) =>
    lancer(async () => {
      garderRedirection('/configure');
      const resultat = await auth!.login({ issuer: hebergeur, isSignup });
      if (!resultat.success) throw resultat.error ?? new Error('Connexion impossible');
    });

  const valider = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const donnees = new FormData(e.currentTarget);
    const description = String(donnees.get('description') ?? '').trim();
    lancer(async () => {
      await appelApi('/api/configure/storage', {
        storageWebId: porteDonnees,
        name: donnees.get('name'),
        // Le manifeste a les traductions de la description par défaut
        description: description && description !== DESCRIPTION_PAR_DEFAUT ? description : null,
      });
      await autoriser(session!, porteDonnees!);
    });
  };

  const recommencer = () => {
    ecrire();
    window.location.href = '/configure';
  };

  return (
    <div className="flex max-w-texte flex-col gap-e4">
      <ul className="steps">
        {['Hébergeur', 'Porte-données', 'Autorisation'].map((etape, i) => (
          <li key={etape} className={`step ${i <= (!session ? 0 : porteDonnees ? 2 : 1) ? 'step-primary' : ''}`}>
            {etape}
          </li>
        ))}
      </ul>

      {erreur && (
        <div className="flex flex-col items-start gap-e3">
          <p className="text-rouge">{erreur}</p>
          <button type="button" className="btn btn-sm" onClick={recommencer}>
            Recommencer
          </button>
        </div>
      )}

      {enCours ? (
        <p className="flex items-center gap-e2 text-gris italic">
          <span className="loading loading-dots loading-sm" aria-hidden="true"></span>
        </p>
      ) : !session ? (
        <Etape titre="Hébergeur">
          <p>
            Les données du site seront stockées dans un porte-données collectif, chez un hébergeur. Connectez-vous avec
            votre compte, ou créez-en un.
          </p>
          <input className="input w-full" value={hebergeur} onChange={(e) => setHebergeur(e.target.value)} aria-label="Adresse de l'hébergeur" />
          <div className="flex flex-wrap gap-e3">
            <button type="button" className="btn btn-primary" onClick={() => seConnecter(false)}>
              Se connecter
            </button>
            <button type="button" className="btn" onClick={() => seConnecter(true)}>
              Créer un compte
            </button>
          </div>
        </Etape>
      ) : !porteDonnees ? (
        <Etape titre="Porte-données">
          <p>
            Connecté·e en tant que <code className="break-all">{session.webId}</code>. Choisissez un porte-données collectif
            que vous gérez déjà, ou créez-en un dont vous serez propriétaire.
          </p>
          <div className="flex flex-wrap gap-e3">
            <button type="button" className="btn btn-primary" onClick={() => lancer(() => choisirPorteDonnees(session))}>
              Choisir le porte-données
            </button>
            <button type="button" className="btn" onClick={() => deconnecter().then(() => window.location.reload())}>
              Changer de compte
            </button>
          </div>
        </Etape>
      ) : (
        infos && (
          <Etape titre="Autorisation">
            <p>
              Donnez un nom au site, puis autorisez-le à accéder au porte-données{' '}
              <code className="break-all">{porteDonnees}</code>.
            </p>
            <form className="flex w-full flex-col gap-e3" onSubmit={valider}>
              <label className="flex flex-col gap-e1">
                <span className="font-semibold">Nom</span>
                <input name="name" className="input w-full" defaultValue={infos.name} required />
              </label>
              <label className="flex flex-col gap-e1">
                <span className="font-semibold">Description</span>
                <textarea name="description" className="textarea w-full" defaultValue={infos.description ?? DESCRIPTION_PAR_DEFAUT} />
              </label>
              <div className="flex flex-col gap-e1">
                <span className="font-semibold">Icône</span>
                {infos.thumbnail ? (
                  <img src={infos.thumbnail} alt="" className="size-16 rounded-carte object-cover" />
                ) : (
                  <span className="text-gris">Aucune</span>
                )}
                <span className="text-s text-gris">Celle du porte-données, modifiable dans son profil public chez l'hébergeur.</span>
              </div>
              <div className="flex flex-wrap gap-e3">
                <button type="submit" className="btn btn-primary">
                  Autoriser le site
                </button>
                <button type="button" className="btn" onClick={recommencer}>
                  Recommencer
                </button>
              </div>
            </form>
          </Etape>
        )
      )}
    </div>
  );
}
