import { useEffect, useRef, useState } from 'react';
import { LogIn, LogOut, Server } from 'lucide-react';
import {
  LISTE_POD_PROVIDERS,
  cheminLocal,
  configurationEnCours,
  connexion,
  deconnecter,
  garderRedirection,
  connexionReussie,
  identite,
  lienConnexion,
  reprendreRedirection,
  type Identite,
  type PodProvider,
} from '../lib/connexion';

// En développement, le Pod provider local en plus de la liste publique
const HEBERGEURS_DEV: PodProvider[] = import.meta.env.DEV ? [{ 'apods:baseUrl': 'http://localhost:3000/', 'apods:area': 'Local' }] : [];

const classeLienMenu =
  'inline-flex cursor-pointer items-center gap-e2 px-e3 py-e2 max-sm:px-e1 lg:max-xl:px-e1 font-titre text-s font-medium hover:bg-fond focus-visible:bg-fond';

/** Lien « Se connecter » du menu. Rendu aussi côté serveur, en attendant que l'île sache si une session existe. */
export function LienConnexion({ chemin }: { chemin: string }) {
  return (
    <a href={lienConnexion(chemin)} className={classeLienMenu} title="Se connecter">
      <LogIn size={16} aria-hidden="true" />
      <span className="max-sm:sr-only lg:max-xl:sr-only">Se connecter</span>
    </a>
  );
}

function Avatar({ identite }: { identite: Identite }) {
  return identite.avatar ? (
    <img src={identite.avatar} alt="" className="size-7 rounded-full object-cover" />
  ) : (
    <span className="grid size-7 place-items-center rounded-full bg-primary text-xs text-primary-content" aria-hidden="true">
      {identite.nom.charAt(0).toUpperCase()}
    </span>
  );
}

export function BoutonConnexion() {
  const [personne, setPersonne] = useState<Identite>();

  useEffect(() => {
    identite()
      .then(setPersonne)
      .catch(() => {});
  }, []);

  if (!personne) return <LienConnexion chemin={window.location.pathname + window.location.search} />;

  return (
    <details className="dropdown dropdown-end">
      <summary className={`${classeLienMenu} list-none`} title={personne.nom}>
        <Avatar identite={personne} />
        <span className="sr-only">{personne.nom}</span>
      </summary>
      <div className="dropdown-content z-30 mt-e2 flex w-72 flex-col gap-e3 rounded-box border border-base-300 bg-base-100 p-e4 text-s">
        <p>
          Connecté·e en tant que <b>{personne.nom}</b>
          <br />
          <span className="break-all text-xs text-gris">{personne.webId}</span>
        </p>
        <button type="button" className="btn btn-sm" onClick={() => deconnecter().then(() => window.location.reload())}>
          <LogOut size={16} aria-hidden="true" />
          Se déconnecter
        </button>
      </div>
    </details>
  );
}

/**
 * Page /login, selon les paramètres :
 * - aucun : choix du Pod provider (connexion ou création de compte) ;
 * - `code` : retour du Pod provider, échange du code puis enregistrement de l'application ;
 * - `register_app` : retour de l'écran d'autorisation ;
 * - `iss` : connexion directe chez cet hébergeur.
 */
export function PageConnexion() {
  const [erreur, setErreur] = useState<string>();
  const [providers, setProviders] = useState<PodProvider[]>();
  const [creation, setCreation] = useState(false);
  const traite = useRef(false);
  const params = new URLSearchParams(window.location.search);
  const enCours = params.has('code') || params.has('register_app') || params.has('iss');

  useEffect(() => {
    if (traite.current) return;
    traite.current = true;

    if (!params.has('code') && !params.has('register_app')) {
      garderRedirection(cheminLocal(params.get('redirect')) ?? '/');
      // Lien direct vers un hébergeur (ex. depuis le tableau de bord du Pod provider, ou en développement)
      const iss = params.get('iss');
      if (iss) {
        connexion()
          .then((auth) => auth.login({ issuer: iss, isSignup: params.has('signup') }))
          .then((resultat) => resultat.success || setErreur(resultat.error?.message));
        return;
      }
      connexion();
      fetch(LISTE_POD_PROVIDERS, { headers: { Accept: 'application/ld+json' } })
        .then((reponse) => {
          if (!reponse.ok) throw new Error(reponse.statusText);
          return reponse.json();
        })
        .then((json) => setProviders([...HEBERGEURS_DEV, ...[json['ldp:contains'] ?? []].flat()]))
        .catch(() => (HEBERGEURS_DEV.length ? setProviders(HEBERGEURS_DEV) : setErreur('Impossible de charger la liste des hébergeurs.')));
      return;
    }

    (async () => {
      const auth = await connexion();
      if (params.has('code')) await auth.handleCallback();
      if (configurationEnCours()) {
        if (params.has('code')) connexionReussie();
        window.location.replace(params.has('code') ? '/configure' : '/configure?registered');
        return;
      }
      // Redirige vers l'écran d'autorisation si l'application n'est pas (ou plus) enregistrée
      if (await auth.registerApp()) {
        connexionReussie();
        window.location.replace(reprendreRedirection());
      }
    })().catch((e: Error) => setErreur(e.message));
  }, []);

  if (erreur)
    return (
      <div className="flex flex-col items-start gap-e3">
        <p className="text-rouge">{erreur}</p>
        <a href="/login" className="btn btn-sm">
          Recommencer
        </a>
      </div>
    );

  if (enCours || !providers)
    return (
      <p className="flex items-center gap-e2 text-gris italic">
        <span className="loading loading-dots loading-sm" aria-hidden="true"></span>
        {enCours ? 'Connexion en cours…' : 'Chargement des hébergeurs…'}
      </p>
    );

  const entrer = (provider: PodProvider) =>
    connexion()
      .then((auth) => auth.login({ issuer: provider['apods:baseUrl'], isSignup: creation }))
      .then((resultat) => resultat.success || setErreur(resultat.error?.message));

  return (
    <div className="flex max-w-texte flex-col gap-e4">
      <div className="join" role="radiogroup" aria-label="J'ai déjà un compte ou je le crée">
        <input
          type="radio"
          name="creation"
          className="btn join-item btn-sm"
          aria-label="J'ai un compte"
          checked={!creation}
          onChange={() => setCreation(false)}
        />
        <input
          type="radio"
          name="creation"
          className="btn join-item btn-sm"
          aria-label="Créer un compte"
          checked={creation}
          onChange={() => setCreation(true)}
        />
      </div>
      <p>
        {creation
          ? 'Choisissez l’hébergeur qui gardera vos données. Vous pourrez ensuite vous connecter à toutes les applications du Réseau Social Universel avec ce compte.'
          : 'Choisissez l’hébergeur de votre compte.'}
      </p>
      <ul className="list rounded-box border border-base-300">
        {providers.map((provider) => (
          <li key={provider['apods:baseUrl']}>
            <button
              type="button"
              className="list-row w-full cursor-pointer items-center text-left hover:bg-base-200"
              onClick={() => entrer(provider)}
            >
              <Server size={20} aria-hidden="true" className="text-vert-fonce" />
              <span>
                <b className="block">{new URL(provider['apods:baseUrl']).host}</b>
                {provider['apods:area'] && <span className="text-s text-gris">{provider['apods:area']}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
