import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { VaultProvider, useVault, useHasVault } from '../../hooks/useVault.tsx';
import { importPrivateBackup } from '../../hooks/usePrivateBackup.ts';
import { useFormCheck } from '../../hooks/useFormCheck.ts';
import { BackHeader, Field, FieldError, inputClass, linkButton, pageWidth, primaryButton } from '../ui/kit.tsx';
import { Icon } from '../ui/Icon.tsx';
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
export function PrivateGate({ onBack, children, parent = 'Aujourd’hui' }: PrivateGateProps) {
  return (
    <VaultProvider>
      <PrivateGateInner onBack={onBack} parent={parent}>{children}</PrivateGateInner>
    </VaultProvider>
  );
}

function PrivateGateInner({ onBack, children, parent = 'Aujourd’hui' }: PrivateGateProps) {
  const hasVault = useHasVault();
  const { unlocked } = useVault();

  if (unlocked) return <>{children}</>;

  return (
    <div>
      <BackHeader title="Espace privé" parent={parent} onBack={onBack} look="nuit" />

      <div className={`${pageWidth} pb-8 pt-5 md:pt-8`}>
        <div className="max-w-[500px]">
        <span className="mb-5 flex size-16 items-center justify-center rounded-[18px] bg-brand-night text-brand-white">
          <Icon name="lock" size={26} />
        </span>
        {hasVault === undefined ? (
          <Waiting />
        ) : hasVault ? (
          <UnlockForm />
        ) : (
          <SetupForm />
        )}
        </div>
      </div>
    </div>
  );
}

/** Pour un nouveau secret seulement : un espace déjà créé s'ouvre avec le sien (PRIV-C02). */
const MIN_SECRET = 15;

/** Un secret, qu'on peut relire avant de l'envoyer. */
function SecretField({ label, hint, error, value, onChange, input, autoComplete }: {
  label: string;
  hint?: string;
  error: string | undefined;
  value: string;
  onChange: (value: string) => void;
  input: ComponentProps<'input'> & { id: string };
  autoComplete: 'new-password' | 'current-password';
}) {
  const [shown, setShown] = useState(false);
  return (
    <Field label={label} {...(hint ? { hint } : {})} htmlFor={input.id} error={error}>
      <div className="relative">
        <input
          {...input}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputClass} pr-28`}
        />
        <button
          type="button"
          aria-label={`${shown ? 'Masquer' : 'Afficher'} : ${label}`}
          onClick={() => setShown(!shown)}
          className={`${linkButton} absolute inset-y-0 right-1 my-auto px-3`}
        >
          {shown ? 'Masquer' : 'Afficher'}
        </button>
      </div>
    </Field>
  );
}

function SetupForm() {
  const { setup } = useVault();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const form = useFormCheck({
    'coffre-mdp': password.length < MIN_SECRET && `Choisis un secret d’au moins ${MIN_SECRET} caractères.`,
    'coffre-confirmation': !confirm
      ? 'Écris-le une seconde fois.'
      : password !== confirm && 'Les deux secrets sont différents.',
  });

  return (
    <>
      <p className="text-base text-ink">Ce que tu y mets n’apparaît nulle part ailleurs dans Hability.</p>
      <p className="text-base text-ink">Si tu oublies ton secret, personne ne pourra ouvrir cet espace à ta place.</p>
      <p className="mt-2 text-sm text-muted">
        Tout y est chiffré sur cet appareil. Seuls restent lisibles les dates de saisie, l’heure et le rythme des rappels.
      </p>
      <form
        noValidate
        className="mt-5 flex flex-col items-start gap-5 [&>div]:w-full"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(() => setup(password));
        }}
      >
        <SecretField label="Nouveau secret" hint={`${MIN_SECRET} caractères minimum`} error={form.error('coffre-mdp')} value={password} onChange={setPassword} input={form.field('coffre-mdp')} autoComplete="new-password" />
        <SecretField label="Le même secret, encore une fois" error={form.error('coffre-confirmation')} value={confirm} onChange={setConfirm} input={form.field('coffre-confirmation')} autoComplete="new-password" />
        <button type="submit" className={primaryButton}>Créer mon espace</button>
      </form>
      <ImportLink />
    </>
  );
}

function UnlockForm() {
  const { unlock } = useVault();
  const [password, setPassword] = useState('');
  /** Dernier essai refusé : seul le coffre le sait, pas une règle de saisie. */
  const [refused, setRefused] = useState(false);
  const form = useFormCheck({ 'coffre-mdp': !password && 'Écris ton secret.' });
  const error = refused ? 'Ce secret n’est pas le bon. Vérifie-le, puis réessaie.' : form.error('coffre-mdp');

  async function tryUnlock() {
    if (await unlock(password)) return;
    setRefused(true);
    // Le retaper est la suite la plus probable.
    const field = document.getElementById('coffre-mdp') as HTMLInputElement | null;
    field?.focus();
    field?.select();
  }

  return (
    <>
      <form
        noValidate
        className="flex flex-col items-start gap-5 [&>div]:w-full"
        onSubmit={(e) => {
          e.preventDefault();
          void form.submit(tryUnlock);
        }}
      >
        <SecretField
          label="Ton secret"
          error={error}
          value={password}
          onChange={(next) => {
            setPassword(next);
            setRefused(false);
          }}
          input={{
            id: 'coffre-mdp',
            autoFocus: true,
            'aria-invalid': error !== undefined,
            'aria-describedby': error ? 'coffre-mdp-erreur' : undefined,
          }}
          autoComplete="current-password"
        />
        <button type="submit" className={primaryButton}>Ouvrir</button>
      </form>
      <ImportLink />
    </>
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
    <div className="mt-4">
      <button onClick={() => fileInput.current?.click()} className={linkButton}>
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
          title="Remplacer ton espace privé ?"
          message="Le contenu actuel sera remplacé. Exporte-le d'abord si tu veux le conserver. Le secret de la sauvegarde permet de vérifier les données avant le remplacement."
          confirmLabel="Remplacer"
          destructive
          confirmDisabled={!backupPassword}
          onConfirm={() => handleImport(pending)}
          onCancel={() => { setPending(null); setBackupPassword(''); setError(null); }}
        >
          <div className="mt-4 text-left">
            <Field label="Secret de la sauvegarde" htmlFor="backup-password">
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
