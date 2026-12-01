import { useEffect, useState } from 'react';
import { Agenda, type AgendaProps } from '../blocs/Agenda';
import { evenementsPorteDonnees } from '../lib/agenda';
import type { FicheEvenement } from '../lib/evenements';

/** Agenda dont les événements sont lus par le navigateur, directement dans le porte-données. */
export function AgendaPorteDonnees({ storageWebId, ...props }: AgendaProps & { storageWebId: string }) {
  const [fiches, setFiches] = useState<FicheEvenement[]>();
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    evenementsPorteDonnees(storageWebId)
      .then(setFiches)
      .catch((e) => {
        console.error(e);
        setErreur(true);
      });
  }, [storageWebId]);

  if (!fiches)
    return (
      <div className="bloc">
        <p className="conteneur flex items-center gap-e2 text-gris italic">
          {erreur ? (
            'Impossible de charger l’agenda pour le moment.'
          ) : (
            <span className="loading loading-dots loading-sm" aria-hidden="true"></span>
          )}
        </p>
      </div>
    );

  return <Agenda {...props} fiches={fiches} />;
}
