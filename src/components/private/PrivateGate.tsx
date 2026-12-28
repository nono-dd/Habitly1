import { useRef, useState, type ReactNode } from 'react';
import { VaultProvider, useVault, useHasVault } from '../../hooks/useVault.tsx';
import { importPrivateBackup } from '../../hooks/usePrivateBackup.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { BackHeader, Field, FieldError, inputClass, primaryButton } from '../ui/kit.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';
import { Waiting } from '../ui/Waiting.tsx';

interface PrivateGateProps {
  onBack: () => void;
  parent?: string;
  children: ReactNode;
}

/**
 * Porte d'entrée de la section privée : monte le `VaultProvider` (la clé ne vit
 * jamais plus longtemps que ce sous-arbre — la démonter en revenant à Réglages
 * verrouille automatiquement). Trois états avant `children` : chargement, pas de
 * coffre encore créé, coffre verrouillé.
 */
export function PrivateGate({ onBack, children, parent = 'Menu personnel' }: PrivateGateProps) {
  return (
    <VaultProvider>
      <PrivateGateInner onBack={onBack} parent={parent}>{children}</PrivateGateInner>
    </VaultProvider>
  );
}

function PrivateGateInner({ onBack, children, parent = 'Menu personnel' }: PrivateGateProps) {
  const hasVault = useHasVault();
  const { unlocked } = useVault();

  if (unlocked) return <>{children}</>;

  return (
    <div>
      <BackHeader title="Espace privé" parent={parent} onBack={onBack} />

      <div className="mx-auto w-full max-w-[500px] px-5 pb-8 pt-2 md:pt-12">
        {hasVault === undefined ? (
          <Waiting />
        ) : hasVault ? (
          <UnlockForm />
        ) : (
          <SetupForm />
        )}
      </div>
    </div>
  );
}

/** Assez court pour un geste quotidien ; le chiffrement ne tient que par lui. */
const MIN_PASSWORD = 4;

function SetupForm() {
  const { setup } = useVault();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const form = useFormCheck({
    'coffre-mdp':
      password.length < MIN_PASSWORD && `Choisis un mot de passe d’au moins ${MIN_PASSWORD} caractères.`,
    'coffre-confirmation': !confirm
      ? 'Écris-le une seconde fois.'
      : password !== confirm && 'Les mots de passe ne correspondent pas.',
  });

  return (
    <div className="rounded-card bg-surface p-4">
      <h2 className="text-lg font-extrabold tracking-tight text-ink">Créer un mot de passe</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        Ce mot de passe chiffre vraiment le contenu de cette section — personne ne
        peut le lire sans lui, y compris en ouvrant directement le stockage du
        navigateur. Seuls des repères restent lisibles : les dates de saisie,
        l'heure et le rythme des rappels.
      </p>
      <p className="mt-2 text-sm font-medium leading-relaxed text-danger">
        Si tu l'oublies, ce contenu est perdu définitivement : il n'existe aucun
        moyen de le récupérer.
      </p>
      <form
        noValidate
        className="mt-5 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(() => setup(password));
        }}
      >
        <Field
          label="Mot de passe"
          hint={`${MIN_PASSWORD} caractères au moins`}
          htmlFor="coffre-mdp"
          error={form.error('coffre-mdp')}
        >
          <input
            {...form.field('coffre-mdp')}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            className={inputClass}
          />
        </Field>
        <Field
          label="Confirmer le mot de passe"
          htmlFor="coffre-confirmation"
          error={form.error('coffre-confirmation')}
        >
          <input
            {...form.field('coffre-confirmation')}
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputClass}
          />
        </Field>
        <button type="submit" className={`${primaryButton} w-full`}>
          Créer
        </button>
      </form>
      <ImportLink />
    </div>
  );
}

function UnlockForm() {
  const { unlock } = useVault();
  const [password, setPassword] = useState('');
  /** Dernier essai refusé : seul le coffre le sait, pas une règle de saisie. */
  const [refused, setRefused] = useState(false);
  const form = useFormCheck({ 'coffre-mdp': !password && 'Écris ton mot de passe.' });
  const error = refused ? 'Mot de passe incorrect.' : form.error('coffre-mdp');

  async function tryUnlock() {
    if (await unlock(password)) return;
    setRefused(true);
    // Le retaper est la suite la plus probable.
    const field = document.getElementById('coffre-mdp') as HTMLInputElement | null;
    field?.focus();
    field?.select();
  }

  return (
    <div className="rounded-card bg-surface p-4">
      <h2 className="text-lg font-extrabold tracking-tight text-ink">Déverrouiller tes notes</h2>
      <form
        noValidate
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(tryUnlock);
        }}
      >
        <Field label="Mot de passe" htmlFor="coffre-mdp" error={error}>
          <input
            {...form.field('coffre-mdp')}
            aria-invalid={error !== undefined}
            aria-describedby={error ? 'coffre-mdp-erreur' : undefined}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setRefused(false);
            }}
            autoFocus
            className={inputClass}
          />
        </Field>
        <button type="submit" className={`${primaryButton} w-full`}>
          Déverrouiller
        </button>
      </form>
      <ImportLink />
    </div>
  );
}

/**
 * Restaure une sauvegarde exportée (cf. `usePrivateBackup.ts`) : remplace le
 * coffre local. Le contenu reste chiffré avec le sel d'origine — après import,
 * `useHasVault()` (live query) détecte le nouveau coffre et affiche naturellement
 * le formulaire de déverrouillage, sans état explicite à gérer ici.
 */
function ImportLink() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [backupPassword, setBackupPassword] = useState('');

  /** Fichier choisi, en attente de confirmation : l'import écrase le coffre. */
  const [pending, setPending] = useState<File | null>(null);

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) { setBackupPassword(''); setError(null); setPending(file); }
  }

  async function handleImport(file: File) {
    setError(null);
    try {
      await importPrivateBackup(file, backupPassword);
      setPending(null);
      setBackupPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de l’import.');
    }
  }

  return (
    <div className="mt-3 text-center">
      <button onClick={() => fileInput.current?.click()} className="min-h-11 px-3 text-sm font-semibold text-muted hover:text-ink">
        Importer une sauvegarde
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json"
        onChange={(e) => handleFileSelected(e)}
        className="hidden"
      />
      {!pending && error && <FieldError>{error}</FieldError>}
      {pending && (
        <ConfirmDialog
          title="Remplacer cette section ?"
          message="Le contenu actuel sera remplacé. Exporte-le d'abord si tu veux le conserver. Le mot de passe de la sauvegarde permet de vérifier les données avant le remplacement."
          confirmLabel="Remplacer"
          destructive
          confirmDisabled={!backupPassword}
          onConfirm={() => handleImport(pending)}
          onCancel={() => { setPending(null); setBackupPassword(''); setError(null); }}
        >
          <div className="mt-4 text-left">
            <Field label="Mot de passe de la sauvegarde" htmlFor="backup-password">
              <input id="backup-password" type="password" autoComplete="current-password" className={inputClass}
                value={backupPassword} onChange={e => { setBackupPassword(e.target.value); setError(null); }} />
            </Field>
            {error && <FieldError>{error}</FieldError>}
          </div>
        </ConfirmDialog>
      )}
    </div>
  );
}
