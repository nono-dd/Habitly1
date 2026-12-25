import { useRef, useState, type ReactNode } from 'react';
import { VaultProvider, useVault, useHasVault } from '../../hooks/useVault.tsx';
import { importPrivateBackup } from '../../hooks/usePrivateBackup.ts';
import { BackHeader, inputClass, primaryButton } from '../ui/kit.tsx';
import { ConfirmDialog } from '../ui/ConfirmDialog.tsx';

interface PrivateGateProps {
  onBack: () => void;
  children: ReactNode;
}

/**
 * Porte d'entrée de la section privée : monte le `VaultProvider` (la clé ne vit
 * jamais plus longtemps que ce sous-arbre — la démonter en revenant à Réglages
 * verrouille automatiquement). Trois états avant `children` : chargement, pas de
 * coffre encore créé, coffre verrouillé.
 */
export function PrivateGate({ onBack, children }: PrivateGateProps) {
  return (
    <VaultProvider>
      <PrivateGateInner onBack={onBack}>{children}</PrivateGateInner>
    </VaultProvider>
  );
}

function PrivateGateInner({ onBack, children }: PrivateGateProps) {
  const hasVault = useHasVault();
  const { unlocked } = useVault();

  if (unlocked) return <>{children}</>;

  return (
    <div>
      <BackHeader title="Notes" parent="Réglages" onBack={onBack} />

      <div className="mx-auto w-full max-w-[500px] px-5 pb-8 pt-2 md:pt-12">
        {hasVault === undefined ? (
          <p className="py-10 text-center text-base text-muted">Chargement…</p>
        ) : hasVault ? (
          <UnlockForm />
        ) : (
          <SetupForm />
        )}
      </div>
    </div>
  );
}

function SetupForm() {
  const { setup } = useVault();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const canSubmit = password.length >= 4 && password === confirm && !busy;

  async function handleSubmit() {
    if (!canSubmit) return;
    setBusy(true);
    await setup(password);
  }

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
      <div className="mt-3.5 flex flex-col gap-2.5">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mot de passe"
          autoFocus
          className={inputClass}
        />
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Confirmer le mot de passe"
          className={inputClass}
        />
      </div>
      {password.length > 0 && confirm.length > 0 && password !== confirm && (
        <p className="mt-2 text-sm text-danger">Les mots de passe ne correspondent pas.</p>
      )}
      <button
        onClick={() => void handleSubmit()}
        disabled={!canSubmit}
        className={`${primaryButton} mt-4 w-full`}
      >
        Créer
      </button>
      <ImportLink />
    </div>
  );
}

function UnlockForm() {
  const { unlock } = useVault();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit() {
    if (!password || busy) return;
    setBusy(true);
    setError(false);
    const ok = await unlock(password);
    setBusy(false);
    if (ok) setPassword('');
    else setError(true);
  }

  return (
    <div className="rounded-card bg-surface p-4">
      <h2 className="text-lg font-extrabold tracking-tight text-ink">Mot de passe</h2>
      <input
        type="password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          setError(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void handleSubmit();
        }}
        placeholder="Mot de passe"
        autoFocus
        className={`${inputClass} mt-3.5`}
      />
      {error && <p className="mt-2 text-sm text-danger">Mot de passe incorrect.</p>}
      <button
        onClick={() => void handleSubmit()}
        disabled={busy || !password}
        className={`${primaryButton} mt-4 w-full`}
      >
        Déverrouiller
      </button>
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

  /** Fichier choisi, en attente de confirmation : l'import écrase le coffre. */
  const [pending, setPending] = useState<File | null>(null);

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) setPending(file);
  }

  async function handleImport(file: File) {
    setPending(null);
    setError(null);
    try {
      await importPrivateBackup(file);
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
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      {pending && (
        <ConfirmDialog
          title="Remplacer cette section ?"
          message="Le contenu actuel sera remplacé par celui de la sauvegarde. C’est irréversible."
          confirmLabel="Remplacer"
          destructive
          onConfirm={() => void handleImport(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
