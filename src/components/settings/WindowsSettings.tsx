import { useEffect, useState } from 'react';
import { desktopAutostart, desktopNotify, setDesktopAutostart } from '../../lib/desktop.ts';
import { useAsyncAction } from '../../hooks/useAsyncAction.ts';
import { secondaryButton, Switch } from '../ui/kit.tsx';

/** Propre à l'app Windows : sans elle en marche, aucun rappel ne part. */
export function WindowsSettings() {
  /** `null` : pas encore lu. */
  const [autostart, setAutostart] = useState<boolean | null>(null);
  const action = useAsyncAction();
  const test = useAsyncAction();

  useEffect(() => {
    desktopAutostart().then(setAutostart, () => setAutostart(false));
  }, []);

  async function toggle(on: boolean) {
    await setDesktopAutostart(on);
    setAutostart(await desktopAutostart());
  }

  return (
    <section className="rounded-card bg-surface px-4 py-2 sm:px-5" aria-label="Hability sur Windows">
      <Switch
        label="Démarrer avec Windows"
        hint="Hability s’ouvre cachée, près de l’horloge, et tes rappels arrivent sans y penser."
        checked={autostart === true}
        onChange={(on) => void action.run(() => toggle(on))}
      />
      {action.error && <p role="alert" className="pb-3 text-sm text-danger">{action.error}</p>}
      <div className="border-t border-line py-4">
        <button
          onClick={() => void test.run(() => desktopNotify('Hability', 'Tes rappels arriveront comme ceci.'))}
          disabled={test.busy}
          className={secondaryButton}
        >
          Essayer une notification
        </button>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Rien ne s’affiche ? Dans Windows, ouvre Paramètres, Système, Notifications : active Hability et vérifie « Ne pas déranger ».
        </p>
        {test.error && <p role="alert" className="mt-2 text-sm text-danger">{test.error}</p>}
      </div>
    </section>
  );
}
